/**
 * ============================================================================
 * SERVIÇO CENTRALIZADO DE DADOS MUNICIPAIS (API REST PHP + ESTADO EM MEMÓRIA)
 * Portal Institucional da Administração Municipal de Cacuaco
 * ============================================================================
 */

import { useState, useEffect, useCallback } from 'react';
import {
  InstituicaoMunicipal,
  HealthFacility,
  StatisticItem,
  CategoriaInstituicao,
  UserAccountItem
} from '../types';
import {
  Escola,
  CitizenProtocol,
  ExtendedNewsItem,
  normalizeEscola,
  normalizeHealthFacility,
  getStoredStatisticsConfig,
  sincronizarConfiguracoesPortalPhp
} from '../data/municipalStore';
import { obterTokenSessao } from '../utils/session';
import { phpRequest } from './phpApiClient';
import {
  mapInstitutionFromPhp,
  mapNewsFromPhp,
  mapPhpEstatisticasToCards,
  setCachedPhpEstatisticas,
  getCachedPhpEstatisticas
} from './phpContracts';
import {
  apiListarInstituicoes,
  apiCriarInstituicao,
  apiEditarInstituicao,
  apiEliminarInstituicao,
  apiListarProtocolos,
  apiConsultarProtocolo,
  apiCriarProtocolo,
  apiEditarProtocolo,
  apiEliminarProtocolo,
  apiListarNoticias,
  apiCriarNoticia,
  apiEditarNoticia,
  apiEliminarNoticia,
  apiListarUtilizadores,
  apiCriarUtilizador,
  apiEditarUtilizador,
  apiEliminarUtilizador,
  apiGetEstatisticas
} from './apiConfig';

interface CentralState {
  instituicoes: InstituicaoMunicipal[];
  escolas: Escola[];
  healthFacilities: HealthFacility[];
  protocolos: CitizenProtocol[];
  noticias: ExtendedNewsItem[];
  usuarios: UserAccountItem[];
  initialized: boolean;
}

const state: CentralState = {
  instituicoes: [],
  escolas: [],
  healthFacilities: [],
  protocolos: [],
  noticias: [],
  usuarios: [],
  initialized: false
};

const subscribers = new Set<() => void>();
const notifySubscribers = () => {
  subscribers.forEach(cb => {
    try {
      cb();
    } catch (err) {
      console.warn('Erro ao notificar subscritor:', err);
    }
  });
};

export function initializeRealtimeDataSync(): () => void {
  if (state.initialized) {
    return () => {};
  }
  state.initialized = true;

  const syncFromPhp = async () => {
    try {
      const [instRes, newsRes, statsRes] = await Promise.allSettled([
        phpRequest<any[]>('instituicoes/listar.php', { skipAuth: true, query: { limit: 200 } }),
        phpRequest<any[]>('noticias/listar.php', { skipAuth: true, query: { limit: 100 } }),
        apiGetEstatisticas(),
        sincronizarConfiguracoesPortalPhp()
      ]);

      if (instRes.status === 'fulfilled' && Array.isArray(instRes.value?.data)) {
        const docs = instRes.value.data.map(mapInstitutionFromPhp) as InstituicaoMunicipal[];
        state.instituicoes = docs;
        state.escolas = docs
          .filter(i => i.categoria === 'escola' || (i.area_setorial || '').toLowerCase().includes('educa'))
          .map(normalizeEscola);
        state.healthFacilities = docs
          .filter(i => ['hospital', 'centro_saude', 'posto_saude'].includes(i.categoria) || (i.area_setorial || '').toLowerCase().includes('saúd'))
          .map(normalizeHealthFacility);
        window.dispatchEvent(new Event('municipal_instituicoes_changed'));
        window.dispatchEvent(new Event('municipal_schools_changed'));
        window.dispatchEvent(new Event('municipal_health_changed'));
      }

      if (newsRes.status === 'fulfilled' && Array.isArray(newsRes.value?.data)) {
        state.noticias = newsRes.value.data.map(mapNewsFromPhp) as ExtendedNewsItem[];
        window.dispatchEvent(new Event('municipal_news_changed'));
      }

      if (statsRes.status === 'fulfilled' && statsRes.value?.sucesso && statsRes.value?.estatisticas) {
        setCachedPhpEstatisticas(statsRes.value.estatisticas);
      }
      window.dispatchEvent(new Event('municipal_statistics_changed'));
      notifySubscribers();
    } catch (err) {
      console.warn('Falha ao sincronizar estado inicial via API PHP:', err);
    }
  };

  void syncFromPhp();

  return () => {
    state.initialized = false;
  };
}

if (typeof window !== 'undefined' && !(window as any).__municipalPhpSyncStarted) {
  (window as any).__municipalPhpSyncStarted = true;
  initializeRealtimeDataSync();
}

export const apiData = {
  async getSchools(): Promise<Escola[]> {
    const list = await apiListarInstituicoes();
    const schools = list.filter(
      i => i.categoria === 'escola' || (i.area_setorial && i.area_setorial.toLowerCase().includes('educa'))
    );
    state.escolas = schools.map(normalizeEscola);
    return state.escolas;
  },

  async saveSchool(school: Partial<Escola> & { id?: string; nome: string }): Promise<Escola> {
    const normalized = normalizeEscola(school);
    const instPayload: any = {
      id: school.id,
      categoria: 'escola',
      nome: normalized.nome,
      sigla: normalized.nome.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 8),
      tipo_gestao: normalized.tipo_gestao,
      nivel_ensino_ou_especialidade: normalized.nivel_ensino,
      area_setorial: 'Educação',
      localizacao: normalized.localizacao,
      distrito: normalized.localizacao.distrito,
      bairro: normalized.localizacao.bairro,
      rua: normalized.localizacao.rua,
      responsavel_nome: normalized.coordenadores?.[0]?.nome || '',
      responsavel_cargo: normalized.coordenadores?.[0]?.cargo || 'Director Geral',
      coordenadores: normalized.coordenadores,
      cursos_ou_servicos: normalized.cursos,
      infraestruturas: normalized.infraestruturas,
      estatisticas: {
        utentes_alunos_qtd: normalized.estatisticas.alunos_qtd,
        funcionarios_qtd: normalized.estatisticas.funcionarios_qtd,
        salas_ou_leitos_qtd: normalized.estatisticas.salas_qtd
      },
      detalhes_educacao: {
        total_alunos: normalized.estatisticas.alunos_qtd,
        total_professores: normalized.estatisticas.funcionarios_qtd,
        total_salas: normalized.estatisticas.salas_qtd
      },
      foto_fachada_doc_id: (school as any).foto_fachada_doc_id,
      foto_director_doc_id: (school as any).foto_director_doc_id,
      contactos: normalized.contactos,
      telefone: normalized.contactos.telefone,
      email: normalized.contactos.email,
      horario_atendimento: normalized.contactos.horario_atendimento,
      foto_url: normalized.foto_url,
      imagens: normalized.imagens,
      status_operacional: normalized.status,
      approval_status: (school as any).approval_status || 'Publicado'
    };

    const isExistingNumeric = Boolean(school.id && /^\d+$/.test(String(school.id)));
    if (isExistingNumeric) {
      const res = await apiEditarInstituicao(instPayload);
      if (!res.success) {
        throw new Error(res.message || 'Erro ao atualizar escola no servidor PHP.');
      }
      normalized.id = String(school.id);
    } else {
      const res = await apiCriarInstituicao(instPayload);
      if (!res.sucesso) {
        throw new Error(res.message || 'Erro ao criar escola no servidor PHP.');
      }
      if (res.id) {
        normalized.id = String(res.id);
      }
    }

    state.escolas = [normalized, ...state.escolas.filter(e => e.id !== normalized.id)];
    window.dispatchEvent(new Event('municipal_schools_changed'));
    window.dispatchEvent(new Event('municipal_statistics_changed'));
    notifySubscribers();
    return normalized;
  },

  async deleteSchool(id: string): Promise<void> {
    const res = await apiEliminarInstituicao(id);
    if (!res.success) {
      throw new Error(res.message || 'Erro ao eliminar escola no servidor PHP.');
    }
    state.escolas = state.escolas.filter(e => e.id !== id);
    window.dispatchEvent(new Event('municipal_schools_changed'));
    window.dispatchEvent(new Event('municipal_statistics_changed'));
    notifySubscribers();
  },

  async getHealthFacilities(): Promise<HealthFacility[]> {
    const list = await apiListarInstituicoes();
    const health = list.filter(
      i =>
        i.categoria === 'hospital' ||
        i.categoria === 'centro_saude' ||
        i.categoria === 'posto_saude' ||
        (i.area_setorial && i.area_setorial.toLowerCase().includes('saúd'))
    );
    state.healthFacilities = health.map(normalizeHealthFacility);
    return state.healthFacilities;
  },

  async saveHealthFacility(facility: Partial<HealthFacility> & { id?: string; name: string }): Promise<HealthFacility> {
    const normalized = normalizeHealthFacility(facility);
    const instPayload: any = {
      id: facility.id,
      categoria: normalized.category?.toLowerCase().includes('posto')
        ? 'posto_saude'
        : normalized.category?.toLowerCase().includes('centro')
          ? 'centro_saude'
          : 'hospital',
      nome: normalized.name,
      tipo_gestao: normalized.type as any,
      nivel_ensino_ou_especialidade: normalized.category,
      area_setorial: 'Saúde',
      localizacao: {
        distrito: normalized.location.district,
        bairro: normalized.location.neighborhood,
        rua: normalized.location.street
      },
      distrito: normalized.location.district,
      bairro: normalized.location.neighborhood,
      rua: normalized.location.street,
      responsavel_nome: normalized.directorNome || 'Diretor Clínico',
      responsavel_cargo: normalized.directorCargo || 'Diretor Clínico',
      cursos_ou_servicos: normalized.services,
      infraestruturas: normalized.infrastructures,
      estatisticas: {
        utentes_alunos_qtd: normalized.statistics.dailyConsultations,
        salas_ou_leitos_qtd: normalized.statistics.bedsCount,
        funcionarios_qtd: normalized.statistics.nursesCount + normalized.statistics.doctorsCount
      },
      detalhes_saude: {
        total_camas: normalized.statistics.bedsCount,
        capacidade_diaria: normalized.statistics.dailyConsultations,
        total_medicos: normalized.statistics.doctorsCount,
        total_enfermeiros: normalized.statistics.nursesCount
      },
      foto_fachada_doc_id: (facility as any).foto_fachada_doc_id,
      foto_director_doc_id: (facility as any).foto_director_doc_id,
      contactos: {
        telefone: normalized.contacts.phone,
        email: normalized.contacts.email,
        horario_atendimento: normalized.contacts.hours
      },
      telefone: normalized.contacts.phone,
      email: normalized.contacts.email,
      horario_atendimento: normalized.contacts.hours,
      foto_url: normalized.foto_url,
      imagens: normalized.imagens,
      status_operacional: 'Ativa',
      approval_status: (facility as any).approval_status || 'Publicado'
    };

    const isExistingNumeric = Boolean(facility.id && /^\d+$/.test(String(facility.id)));
    if (isExistingNumeric) {
      const res = await apiEditarInstituicao(instPayload);
      if (!res.success) {
        throw new Error(res.message || 'Erro ao atualizar unidade de saúde no servidor PHP.');
      }
      normalized.id = String(facility.id);
    } else {
      const res = await apiCriarInstituicao(instPayload);
      if (!res.sucesso) {
        throw new Error(res.message || 'Erro ao criar unidade de saúde no servidor PHP.');
      }
      if (res.id) {
        normalized.id = String(res.id);
      }
    }

    state.healthFacilities = [normalized, ...state.healthFacilities.filter(h => h.id !== normalized.id)];
    window.dispatchEvent(new Event('municipal_health_changed'));
    window.dispatchEvent(new Event('municipal_statistics_changed'));
    notifySubscribers();
    return normalized;
  },

  async deleteHealthFacility(id: string): Promise<void> {
    const res = await apiEliminarInstituicao(id);
    if (!res.success) {
      throw new Error(res.message || 'Erro ao eliminar unidade de saúde no servidor PHP.');
    }
    state.healthFacilities = state.healthFacilities.filter(h => h.id !== id);
    window.dispatchEvent(new Event('municipal_health_changed'));
    window.dispatchEvent(new Event('municipal_statistics_changed'));
    notifySubscribers();
  },

  async getInstituicoes(categoria?: string): Promise<InstituicaoMunicipal[]> {
    const list = await apiListarInstituicoes(categoria && categoria !== 'todas' ? categoria : '');
    if (!categoria || categoria === 'todas') {
      state.instituicoes = list;
    }
    return list;
  },

  async saveInstituicao(
    inst: Partial<InstituicaoMunicipal> & { id?: string; nome: string; categoria: CategoriaInstituicao }
  ): Promise<InstituicaoMunicipal> {
    const rawAny = inst as any;
    const payload: any = {
      ...inst,
      nome: inst.nome,
      categoria: inst.categoria,
      tipo_gestao: inst.tipo_gestao || 'publica',
      distrito: inst.localizacao?.distrito || rawAny.distrito || 'Sede',
      bairro: inst.localizacao?.bairro || rawAny.bairro || 'Vila Sede',
      rua: inst.localizacao?.rua || rawAny.rua || '',
      localizacao: {
        distrito: inst.localizacao?.distrito || rawAny.distrito || 'Sede',
        bairro: inst.localizacao?.bairro || rawAny.bairro || 'Vila Sede',
        rua: inst.localizacao?.rua || rawAny.rua || ''
      },
      status_operacional: inst.status_operacional || 'Ativa',
      approval_status: inst.approval_status || 'Publicado'
    };

    const isExistingNumeric = Boolean(inst.id && /^\d+$/.test(String(inst.id)));
    if (isExistingNumeric) {
      const res = await apiEditarInstituicao(payload);
      if (!res.success) {
        throw new Error(res.message || 'Erro ao atualizar instituição no servidor PHP.');
      }
      payload.id = String(inst.id);
    } else {
      const res = await apiCriarInstituicao(payload);
      if (!res.sucesso) {
        throw new Error(res.message || 'Erro ao criar instituição no servidor PHP.');
      }
      if (res.id) {
        payload.id = String(res.id);
      }
    }

    state.instituicoes = [payload as InstituicaoMunicipal, ...state.instituicoes.filter(i => i.id !== payload.id)];
    window.dispatchEvent(new Event('municipal_instituicoes_changed'));
    window.dispatchEvent(new Event('municipal_statistics_changed'));
    notifySubscribers();
    return payload as InstituicaoMunicipal;
  },

  async deleteInstituicao(id: string): Promise<void> {
    const res = await apiEliminarInstituicao(id);
    if (!res.success) {
      throw new Error(res.message || 'Erro ao eliminar instituição no servidor PHP.');
    }
    state.instituicoes = state.instituicoes.filter(i => i.id !== id);
    window.dispatchEvent(new Event('municipal_instituicoes_changed'));
    window.dispatchEvent(new Event('municipal_statistics_changed'));
    notifySubscribers();
  },

  async getProtocols(): Promise<CitizenProtocol[]> {
    const list = await apiListarProtocolos();
    state.protocolos = list as CitizenProtocol[];
    return state.protocolos;
  },

  async consultProtocol(numeroOuBiOuTel: string): Promise<CitizenProtocol | null> {
    return (await apiConsultarProtocolo(numeroOuBiOuTel)) as CitizenProtocol | null;
  },

  async createProtocol(data: Omit<CitizenProtocol, 'id' | 'dataSubmissao'> & { id?: string }): Promise<CitizenProtocol> {
    const res = await apiCriarProtocolo({
      cidadao_nome: data.cidadaoNome,
      cidadao_email: data.cidadaoEmail,
      cidadao_telefone: data.cidadaoTelefone,
      bi: data.bi,
      distrito: data.distrito,
      bairro: data.bairro,
      tipo_pedido: data.tipoPedido,
      categoria: data.categoria,
      prioridade: data.prioridade,
      assunto: data.assunto,
      descricao: data.mensagem,
      canalOrigem: data.canalOrigem,
      conselhoAlvo: data.conselhoAlvo,
      direcaoDestinoId: data.direcaoDestinoId,
      setorResponsavel: data.setorResponsavel
    });
    if (!res.sucesso) {
      throw new Error(res.message || 'Erro ao criar protocolo no servidor PHP.');
    }
    const created: CitizenProtocol = {
      ...data,
      id: String(res.id || res.numeroProtocolo || ''),
      protocolo: res.numeroProtocolo || data.protocolo || String(res.id || ''),
      dataSubmissao: new Date().toLocaleString('pt-PT'),
      status: data.status || 'Recebido',
      setorResponsavel: data.setorResponsavel || 'Atendimento Geral ao Munícipe',
      historicoTramitacao: data.historicoTramitacao || []
    };
    state.protocolos = [created, ...state.protocolos];
    notifySubscribers();
    return created;
  },

  async updateProtocol(id: string, updates: Partial<CitizenProtocol>): Promise<void> {
    const res = await apiEditarProtocolo({
      id,
      status: updates.status,
      respostaOficial: updates.respostaOficial,
      direcaoDestinoId: updates.direcaoDestinoId,
      setorResponsavel: updates.setorResponsavel
    });
    if (!res.success) {
      throw new Error(res.message || 'Erro ao atualizar protocolo no servidor PHP.');
    }
    state.protocolos = state.protocolos.map(p => (p.id === id ? { ...p, ...updates } : p));
    notifySubscribers();
  },

  async deleteProtocol(id: string): Promise<void> {
    const res = await apiEliminarProtocolo(id);
    if (!res.success) {
      throw new Error(res.message || 'Erro ao eliminar protocolo no servidor PHP.');
    }
    state.protocolos = state.protocolos.filter(p => p.id !== id);
    notifySubscribers();
  },

  async getNews(): Promise<ExtendedNewsItem[]> {
    const { itens } = await apiListarNoticias(1, 100);
    state.noticias = itens as ExtendedNewsItem[];
    return state.noticias;
  },

  async saveNews(newsItem: Partial<ExtendedNewsItem> & { title: string }): Promise<string> {
    const isExistingNumeric = Boolean(newsItem.id && /^\d+$/.test(String(newsItem.id)));
    if (isExistingNumeric) {
      const res = await apiEditarNoticia(newsItem);
      if (!res.success) {
        throw new Error(res.message || 'Erro ao atualizar notícia no servidor PHP.');
      }
      return String(newsItem.id);
    }
    const res = await apiCriarNoticia(newsItem);
    if (!res.sucesso) {
      throw new Error(res.message || 'Erro ao criar notícia no servidor PHP.');
    }
    return String(res.id ?? '');
  },

  async deleteNews(id: string): Promise<void> {
    const res = await apiEliminarNoticia(id);
    if (!res.success) {
      throw new Error(res.message || 'Erro ao eliminar notícia no servidor PHP.');
    }
    state.noticias = state.noticias.filter(n => n.id !== id);
    notifySubscribers();
  },

  async getUsers(): Promise<UserAccountItem[]> {
    if (!obterTokenSessao()) {
      return [];
    }
    const users = await apiListarUtilizadores();
    state.usuarios = users as UserAccountItem[];
    return state.usuarios;
  },

  async saveUser(user: Partial<UserAccountItem> & { nome: string; email: string }): Promise<UserAccountItem> {
    const isExistingNumeric = Boolean(user.id && /^\d+$/.test(String(user.id)));
    if (isExistingNumeric) {
      const res = await apiEditarUtilizador(user);
      if (!res.success) {
        throw new Error(res.message || 'Erro ao atualizar utilizador no servidor PHP.');
      }
      const updated = { ...user, id: user.id! } as UserAccountItem;
      state.usuarios = state.usuarios.map(u => (String(u.id) === String(user.id) ? { ...u, ...updated } : u));
      notifySubscribers();
      return updated;
    }
    const res = await apiCriarUtilizador(user);
    if (!res.sucesso) {
      throw new Error(res.message || 'Erro ao criar utilizador no servidor PHP.');
    }
    const created = { ...user, id: res.id || user.id || '' } as UserAccountItem;
    state.usuarios = [created, ...state.usuarios];
    notifySubscribers();
    return created;
  },

  async updateUser(id: string | number, updates: Partial<UserAccountItem>): Promise<void> {
    const res = await apiEditarUtilizador({ ...updates, id });
    if (!res.success) {
      throw new Error(res.message || 'Erro ao atualizar utilizador no servidor PHP.');
    }
    state.usuarios = state.usuarios.map(u => (String(u.id) === String(id) ? { ...u, ...updates } : u));
    notifySubscribers();
  },

  async deleteUser(idOrEmail: string | number): Promise<void> {
    const res = await apiEliminarUtilizador(idOrEmail);
    if (!res.success) {
      throw new Error(res.message || 'Erro ao eliminar utilizador no servidor PHP.');
    }
    const raw = String(idOrEmail).toLowerCase().trim();
    state.usuarios = state.usuarios.filter(u => String(u.id) !== raw && u.email.toLowerCase().trim() !== raw);
    notifySubscribers();
  },

  getLiveStatistics(): StatisticItem[] {
    const phpStats = getCachedPhpEstatisticas();
    return mapPhpEstatisticasToCards(phpStats, getStoredStatisticsConfig()) as StatisticItem[];
  }
};

export function useSchools() {
  const [escolas, setEscolas] = useState<Escola[]>(() => state.escolas);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiData.getSchools();
      setEscolas(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (state.escolas.length === 0) {
      void refresh();
    }
    const handleUpdate = () => {
      setEscolas(state.escolas);
    };
    subscribers.add(handleUpdate);
    window.addEventListener('municipal_schools_changed', handleUpdate);
    return () => {
      subscribers.delete(handleUpdate);
      window.removeEventListener('municipal_schools_changed', handleUpdate);
    };
  }, [refresh]);

  return {
    escolas,
    loading,
    refresh,
    saveSchool: apiData.saveSchool,
    deleteSchool: apiData.deleteSchool
  };
}

export function useHealthFacilities() {
  const [facilities, setFacilities] = useState<HealthFacility[]>(() => state.healthFacilities);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiData.getHealthFacilities();
      setFacilities(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (state.healthFacilities.length === 0) {
      void refresh();
    }
    const handleUpdate = () => {
      setFacilities(state.healthFacilities);
    };
    subscribers.add(handleUpdate);
    window.addEventListener('municipal_health_changed', handleUpdate);
    return () => {
      subscribers.delete(handleUpdate);
      window.removeEventListener('municipal_health_changed', handleUpdate);
    };
  }, [refresh]);

  return {
    facilities,
    loading,
    refresh,
    saveHealthFacility: apiData.saveHealthFacility,
    deleteHealthFacility: apiData.deleteHealthFacility
  };
}

export function useInstituicoes(categoria?: string) {
  const [instituicoes, setInstituicoes] = useState<InstituicaoMunicipal[]>(() => {
    const base = state.instituicoes;
    return categoria && categoria !== 'todas' ? base.filter(i => i.categoria === categoria) : base;
  });
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiData.getInstituicoes(categoria);
      setInstituicoes(data);
    } finally {
      setLoading(false);
    }
  }, [categoria]);

  useEffect(() => {
    if (state.instituicoes.length === 0) {
      void refresh();
    }
    const handleUpdate = () => {
      const base = state.instituicoes;
      setInstituicoes(categoria && categoria !== 'todas' ? base.filter(i => i.categoria === categoria) : base);
    };
    subscribers.add(handleUpdate);
    window.addEventListener('municipal_instituicoes_changed', handleUpdate);
    return () => {
      subscribers.delete(handleUpdate);
      window.removeEventListener('municipal_instituicoes_changed', handleUpdate);
    };
  }, [categoria, refresh]);

  return {
    instituicoes,
    loading,
    refresh,
    saveInstituicao: apiData.saveInstituicao,
    deleteInstituicao: apiData.deleteInstituicao
  };
}

export function useMunicipalStats() {
  const [statistics, setStatistics] = useState<StatisticItem[]>(() => apiData.getLiveStatistics());

  useEffect(() => {
    const handleUpdate = () => {
      setStatistics(apiData.getLiveStatistics());
    };
    subscribers.add(handleUpdate);
    window.addEventListener('municipal_statistics_changed', handleUpdate);
    window.addEventListener('municipal_schools_changed', handleUpdate);
    window.addEventListener('municipal_health_changed', handleUpdate);
    window.addEventListener('municipal_instituicoes_changed', handleUpdate);
    window.addEventListener('municipal_protocolos_changed', handleUpdate);
    return () => {
      subscribers.delete(handleUpdate);
      window.removeEventListener('municipal_statistics_changed', handleUpdate);
      window.removeEventListener('municipal_schools_changed', handleUpdate);
      window.removeEventListener('municipal_health_changed', handleUpdate);
      window.removeEventListener('municipal_instituicoes_changed', handleUpdate);
      window.removeEventListener('municipal_protocolos_changed', handleUpdate);
    };
  }, []);

  return { statistics };
}

export function useUsers() {
  const [users, setUsers] = useState<UserAccountItem[]>(() => state.usuarios);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!obterTokenSessao()) {
      setUsers([]);
      return;
    }
    setLoading(true);
    try {
      const data = await apiData.getUsers();
      setUsers(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleUpdate = () => {
      setUsers(state.usuarios);
    };
    subscribers.add(handleUpdate);
    window.addEventListener('municipal_users_changed', handleUpdate);
    return () => {
      subscribers.delete(handleUpdate);
      window.removeEventListener('municipal_users_changed', handleUpdate);
    };
  }, []);

  return {
    users,
    loading,
    refresh,
    saveUser: apiData.saveUser,
    updateUser: apiData.updateUser,
    deleteUser: apiData.deleteUser
  };
}

export default apiData;
