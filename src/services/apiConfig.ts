/**
 * ADAPTADOR OFICIAL DE DADOS E SINCRONIZAÇÃO (API REST PHP v1 + MYSQL)
 * Portal Oficial da Administração Municipal de Cacuaco Digital
 */

import { uploadImagemOtimizada } from '../utils/imageOptimizer';
import { extrairChavesBuscaProtocolo } from '../utils/protocolSearch';
import { obterTokenSessao } from '../utils/session';
import {
  getPhpApiBaseUrl,
  phpRequest,
  phpUploadDocument,
  getDocumentoDownloadUrl,
  PhpApiError
} from './phpApiClient';
import {
  PhpCatalogs,
  normalizeUserFromPhp,
  resolveInstitutionCatalogIds,
  buildInstitutionCreatePayload,
  buildInstitutionEditPayload,
  mapInstitutionFromPhp,
  buildComunicadoPhpPayload,
  mapComunicadoFromPhp,
  mapNewsFromPhp as mapPhpNewsRow,
  buildNewsPhpPayload,
  buildEventPhpPayload,
  mapEventFromPhp,
  buildProtocolCreatePayload,
  buildProtocolEditPayload,
  buildProtocolForwardPayload,
  buildCarrosselSlidePhpPayload,
  buildGaleriaItemPhpPayload,
  buildFaqPhpPayload
} from './phpContracts';

export { getDocumentoDownloadUrl, PhpApiError };

export interface ReencaminhamentoTransacionalInput {
  protocoloId?: string | number;
  protocoloCodigo?: string;
  numero_protocolo?: string;
  destinoId?: string | number;
  destinoNome?: string;
  direcaoDestinoId?: string | number;
  observacao?: string;
  nota?: string;
  prioridade?: string;
  urgencia?: string;
  visivel_cidadao?: boolean;
  [key: string]: any;
}

export interface CadastramentoComercialItem {
  id: string;
  razaoSocial: string;
  nomeFantasia: string;
  nif: string;
  ramoAtividade: string;
  tipoEstabelecimento: string;
  distrito: string;
  bairro: string;
  rua: string;
  responsavelNome: string;
  telefone: string;
  email: string;
  estado: string;
  alvaraNumero: string;
  observacoes: string;
  dataSubmissao: string;
}

export interface ComunicadoApiItem {
  id?: string;
  assunto: string;
  mensagem?: string;
  canal?: string;
  tipoComunicado?: string;
  tipo_comunicado?: string;
  urgencia?: string;
  prioridade?: string;
  status?: string;
  remetenteId?: string;
  remetenteNome?: string;
  direcaoOrigemId?: string;
  direcaoDestinoId?: string;
  direcaoDestinoNome?: string;
  destinatarioTipo?: string;
  destinatarioUtilizadorId?: string | number;
  destinatarioInstituicaoId?: string | number;
  destinatarioDirecaoId?: string | number;
  destinatarioNome?: string;
  protocoloOriginal?: string;
  protocoloId?: string | number;
  dataEnvio?: string;
  lido?: boolean;
  meuDestinatarioId?: number | null;
  [key: string]: any;
}

export const USE_PHP_BACKEND = true;

export function getApiBaseUrl(): string {
  return getPhpApiBaseUrl();
}

export const API_BASE_URL: string = getApiBaseUrl();

export async function fetchPhpApi<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const res = await phpRequest<T>(endpoint, {
    method: options.method || 'GET',
    body: options.body,
    headers: options.headers
  });
  return res.data;
}

// =========================================================================
// MAPEAMENTO BIDIRECIONAL DE ESTADOS (REACT <-> MYSQL v2)
// =========================================================================
const PROTOCOL_STATUS_TO_PHP: Record<string, string> = {
  'recebido': 'recebido',
  'pendente': 'recebido',
  'em análise': 'em_analise',
  'em analise': 'em_analise',
  'em_analise': 'em_analise',
  'encaminhado': 'encaminhado',
  'encaminhado para direção': 'encaminhado',
  'encaminhado secretaria geral': 'encaminhado_secretaria_geral',
  'encaminhado_secretaria_geral': 'encaminhado_secretaria_geral',
  'validado pela direção': 'validado_direcao',
  'validado_direcao': 'validado_direcao',
  'aprovado aguarda assinatura': 'aprovado_aguarda_assinatura',
  'aprovado_aguarda_assinatura': 'aprovado_aguarda_assinatura',
  'convocado para assinatura': 'convocado_assinatura',
  'convocado_assinatura': 'convocado_assinatura',
  'em atendimento': 'em_atendimento',
  'em_atendimento': 'em_atendimento',
  'respondido': 'respondido',
  'concluído': 'concluido',
  'concluido': 'concluido',
  'rejeitado': 'rejeitado',
  'arquivado': 'arquivado'
};

const PROTOCOL_STATUS_FROM_PHP: Record<string, string> = {
  'recebido': 'Recebido',
  'em_analise': 'Em análise',
  'encaminhado': 'Encaminhado',
  'encaminhado_secretaria_geral': 'Encaminhado Secretaria Geral',
  'validado_direcao': 'Validado pela Direção',
  'aprovado_aguarda_assinatura': 'Aprovado - Aguarda Assinatura',
  'convocado_assinatura': 'Convocado para Assinatura',
  'em_atendimento': 'Em Atendimento',
  'respondido': 'Respondido',
  'concluido': 'Concluído',
  'rejeitado': 'Rejeitado',
  'arquivado': 'Arquivado'
};

const mapProtocolFromPhp = (p: any) => ({
  id: String(p.id),
  protocolo: p.numero_protocolo || p.protocolo || String(p.id),
  cidadaoNome: p.requerente_nome || p.cidadaoNome || 'Munícipe',
  cidadaoEmail: p.requerente_email || p.cidadaoEmail || '',
  cidadaoTelefone: p.requerente_telefone || p.cidadaoTelefone || '',
  bi: p.requerente_bi_nif || p.bi || '',
  distrito: p.distrito_nome || p.distrito || 'Sede',
  bairro: p.bairro_nome || p.bairro || 'Vila Sede',
  tipoPedido: p.tipo_servico || p.tipoPedido || 'Geral',
  categoria: p.categoria_assunto || p.categoria || 'Geral',
  prioridade: p.prioridade || 'normal',
  assunto: p.assunto || '',
  mensagem: p.descricao || p.mensagem || '',
  setorResponsavel: p.direcao_nome || p.setorResponsavel || 'Atendimento Geral',
  direcaoDestinoId: p.direcao_atual_id ? String(p.direcao_atual_id) : undefined,
  status: PROTOCOL_STATUS_FROM_PHP[p.estado] || p.estado || 'Recebido',
  respostaOficial: p.resposta_final || p.respostaOficial,
  dataResposta: p.data_resposta || p.dataResposta,
  dataSubmissao: p.data_submissao || p.criado_em || '',
  historicoTramitacao: Array.isArray(p.historico)
    ? p.historico.map((h: any) => ({
        data: h.criado_em || h.data || '',
        acao: h.acao || '',
        observacao: h.nota || h.observacao || '',
        estadoAnterior: h.estado_anterior,
        estadoNovo: h.estado_novo
      }))
    : (p.historicoTramitacao || [])
});

let cachedPhpCatalogs: PhpCatalogs | null = null;
let cachedPhpCatalogsPromise: Promise<PhpCatalogs> | null = null;

export async function getPhpCatalogos(forceRefresh = false): Promise<PhpCatalogs> {
  if (!forceRefresh && cachedPhpCatalogs) {
    return cachedPhpCatalogs;
  }
  if (!forceRefresh && cachedPhpCatalogsPromise) {
    return cachedPhpCatalogsPromise;
  }
  cachedPhpCatalogsPromise = phpRequest<PhpCatalogs>('direcoes/listar.php', { skipAuth: true })
    .then((res) => {
      const data = res.data || { direcoes: [], categorias: [], distritos: [], bairros: [] };
      const catalogs: PhpCatalogs = {
        direcoes: Array.isArray(data.direcoes) ? data.direcoes : [],
        categorias: Array.isArray(data.categorias) ? data.categorias : [],
        distritos: Array.isArray(data.distritos) ? data.distritos : [],
        bairros: Array.isArray(data.bairros) ? data.bairros : []
      };
      cachedPhpCatalogs = catalogs;
      return catalogs;
    })
    .finally(() => {
      cachedPhpCatalogsPromise = null;
    });
  return cachedPhpCatalogsPromise;
}

const mapUserFromPhp = (u: any) => normalizeUserFromPhp(u);
const mapNewsFromPhp = (n: any) => mapPhpNewsRow(n);
const mapInstituicaoFromPhp = (i: any) => mapInstitutionFromPhp(i);

/**
 * 1. Autenticação Administrativa e Gestão de Utilizadores
 */
export async function apiLoginAdmin(
  email: string,
  senha: string
): Promise<{ token?: string; user?: any; sucesso: boolean; message?: string }> {
  try {
    const res = await phpRequest<{ token: string; expiraEm?: string; user?: any; utilizador?: any; permissoes?: any }>(
      'auth/login.php',
      {
        method: 'POST',
        skipAuth: true,
        ignoreUnauthorizedEvent: true,
        body: { email: email.trim().toLowerCase(), senha }
      }
    );
    const rawUser = res.data?.user || res.data?.utilizador || (res.data && 'id' in res.data ? res.data : null);
    const token = res.data?.token;
    if (!token || !rawUser) {
      return { sucesso: false, message: res.message || 'Credenciais inválidas.' };
    }
    return {
      sucesso: true,
      token,
      message: res.message,
      user: normalizeUserFromPhp(rawUser, res.data?.permissoes ?? rawUser?.permissoes)
    };
  } catch (err: any) {
    return { sucesso: false, message: err?.message || 'Não foi possível autenticar no servidor PHP.' };
  }
}

export async function apiObterSessaoAtual(): Promise<{ sucesso: boolean; user?: any }> {
  try {
    const res = await phpRequest<{ user?: any; permissoes?: any }>('auth/me.php', {
      method: 'GET',
      ignoreUnauthorizedEvent: true
    });
    const rawUser = res.data?.user || res.data;
    if (!rawUser || !rawUser.id) {
      return { sucesso: false };
    }
    return {
      sucesso: true,
      user: normalizeUserFromPhp(rawUser, res.data?.permissoes ?? rawUser?.permissoes)
    };
  } catch {
    return { sucesso: false };
  }
}

export async function apiLogoutAdmin(): Promise<void> {
  try {
    await phpRequest('auth/logout.php', { method: 'POST', ignoreUnauthorizedEvent: true });
  } catch {
    // O chamador limpa a sessão local independentemente do estado do token
  }
}

export async function apiAlterarSenha(
  senhaAtual: string,
  novaSenha: string
): Promise<{ sucesso: boolean; message?: string }> {
  try {
    const res = await phpRequest('auth/alterar_senha.php', {
      method: 'POST',
      body: { senha_atual: senhaAtual, nova_senha: novaSenha }
    });
    return { sucesso: true, message: res.message };
  } catch (err: any) {
    return { sucesso: false, message: err?.message };
  }
}

export async function apiAtualizarMeuPerfil(dados: {
  nome_completo?: string;
  cargo?: string;
  telefone?: string;
  foto_doc_id?: number | null;
}): Promise<{ sucesso: boolean; user?: any; message?: string }> {
  try {
    const res = await phpRequest<{ user?: any; permissoes?: any }>('auth/perfil.php', {
      method: 'POST',
      body: dados
    });
    const rawUser = res.data?.user || res.data;
    return {
      sucesso: true,
      message: res.message,
      user: rawUser ? normalizeUserFromPhp(rawUser, res.data?.permissoes ?? rawUser?.permissoes) : undefined
    };
  } catch (err: any) {
    return { sucesso: false, message: err?.message };
  }
}

export async function apiListarUtilizadores(): Promise<any[]> {
  try {
    const res = await phpRequest<any[]>('auth/listar.php', { query: { limit: 200 } });
    return Array.isArray(res.data) ? res.data.map(mapUserFromPhp) : [];
  } catch {
    return [];
  }
}

export async function apiCriarUtilizador(dados: any): Promise<{ sucesso: boolean; id?: any; message?: string }> {
  try {
    const rawInstId =
      dados.instituicaoId ??
      dados.instituicao_id ??
      (Array.isArray(dados.instituicoesIds) && dados.instituicoesIds.length > 0 ? dados.instituicoesIds[0] : undefined) ??
      dados.instituicaoDesignada;
    const parsedInstId = rawInstId !== undefined && rawInstId !== null && rawInstId !== '' && Number.isFinite(Number(rawInstId)) && Number(rawInstId) > 0
      ? Number(rawInstId)
      : null;
    const parsedDirId = dados.direcaoId !== undefined && dados.direcaoId !== null && dados.direcaoId !== '' && Number.isFinite(Number(dados.direcaoId)) && Number(dados.direcaoId) > 0
      ? Number(dados.direcaoId)
      : null;

    const res = await phpRequest<{ id: number }>('auth/criar.php', {
      method: 'POST',
      body: {
        nome_completo: dados.nome || dados.nome_completo,
        email: dados.email,
        senha: dados.senha,
        cargo: dados.cargo,
        telefone: dados.telefone || undefined,
        foto_doc_id: dados.foto_doc_id !== undefined ? (dados.foto_doc_id ? Number(dados.foto_doc_id) : null) : undefined,
        perfil_codigo: (() => {
          const raw = String(dados.nivel || dados.perfil_codigo || 'gestor_direcao').trim().toLowerCase();
          return raw === 'admin_auxiliar' || raw === 'admin_adjunto' ? 'admin_tecnico' : raw;
        })(),
        ambito: dados.ambitoTipo || dados.ambito || undefined,
        direcao_id: parsedDirId,
        instituicao_id: parsedInstId
      }
    });
    window.dispatchEvent(new Event('municipal_users_changed'));
    return { sucesso: true, id: res.data?.id, message: res.message };
  } catch (err: any) {
    return { sucesso: false, message: err?.message };
  }
}

export async function apiEditarUtilizador(dados: any): Promise<{ success: boolean; message?: string }> {
  try {
    const rawInstId =
      dados.instituicaoId !== undefined
        ? dados.instituicaoId
        : dados.instituicao_id !== undefined
          ? dados.instituicao_id
          : Array.isArray(dados.instituicoesIds)
            ? (dados.instituicoesIds[0] ?? null)
            : dados.instituicaoDesignada !== undefined
              ? dados.instituicaoDesignada
              : undefined;
    const parsedInstId =
      rawInstId === undefined
        ? undefined
        : rawInstId !== null && rawInstId !== '' && Number.isFinite(Number(rawInstId)) && Number(rawInstId) > 0
          ? Number(rawInstId)
          : null;
    const parsedDirId =
      dados.direcaoId === undefined
        ? undefined
        : dados.direcaoId !== null && dados.direcaoId !== '' && Number.isFinite(Number(dados.direcaoId)) && Number(dados.direcaoId) > 0
          ? Number(dados.direcaoId)
          : null;
    await phpRequest('auth/editar.php', {
      method: 'POST',
      body: {
        id: Number(dados.id),
        nome_completo: dados.nome || dados.nome_completo,
        cargo: dados.cargo,
        telefone: dados.telefone,
        foto_doc_id: dados.foto_doc_id !== undefined ? (dados.foto_doc_id ? Number(dados.foto_doc_id) : null) : undefined,
        perfil_codigo: (() => {
          const raw = dados.nivel || dados.perfil_codigo;
          if (!raw) return undefined;
          const norm = String(raw).trim().toLowerCase();
          return norm === 'admin_auxiliar' || norm === 'admin_adjunto' ? 'admin_tecnico' : norm;
        })(),
        ambito: dados.ambitoTipo || dados.ambito,
        direcao_id: parsedDirId,
        departamento_id: dados.departamentoId !== undefined ? (dados.departamentoId ? Number(dados.departamentoId) : null) : undefined,
        instituicao_id: parsedInstId,
        ...((dados.estado !== undefined || dados.status !== undefined)
          ? {
              estado:
                dados.estado ||
                (dados.status === 'Suspensa' || dados.status === 'Bloqueada'
                  ? 'suspenso'
                  : dados.status === 'Inativa' || dados.status === 'Desativada'
                    ? 'inativo'
                    : dados.status === 'Pendente'
                      ? 'pendente'
                      : 'ativo')
            }
          : {})
      }
    });
    window.dispatchEvent(new Event('municipal_users_changed'));
    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

export async function apiEliminarUtilizador(id: any): Promise<{ success: boolean; message?: string }> {
  try {
    await phpRequest('auth/eliminar.php', { method: 'POST', body: { id: Number(id) } });
    window.dispatchEvent(new Event('municipal_users_changed'));
    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

/**
 * 2. Notícias Municipais e Uploads
 */
export async function apiListarNoticias(pagina = 1, limite = 20, categoria = ''): Promise<{ itens: any[]; paginacao?: any }> {
  try {
    const res = await phpRequest<any[]>('noticias/listar.php', {
      skipAuth: true,
      query: { page: pagina, limit: limite, categoria: categoria || undefined }
    });
    const itens = Array.isArray(res.data) ? res.data.map(mapNewsFromPhp) : [];
    return {
      itens,
      paginacao: { total: res.meta?.total ?? itens.length, pagina: res.meta?.page ?? pagina, limite: res.meta?.limit ?? limite }
    };
  } catch {
    return { itens: [] };
  }
}

export async function apiCriarNoticia(noticia: any): Promise<{ sucesso: boolean; id?: any; message?: string }> {
  try {
    const res = await phpRequest<{ id: number }>('noticias/criar.php', {
      method: 'POST',
      body: buildNewsPhpPayload(noticia)
    });
    window.dispatchEvent(new Event('municipal_news_changed'));
    return { sucesso: true, id: res.data?.id, message: res.message };
  } catch (err: any) {
    return { sucesso: false, message: err?.message };
  }
}

export async function apiEditarNoticia(noticia: any): Promise<{ success: boolean; message?: string }> {
  try {
    await phpRequest('noticias/editar.php', {
      method: 'POST',
      body: buildNewsPhpPayload(noticia)
    });
    window.dispatchEvent(new Event('municipal_news_changed'));
    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

export async function apiEliminarNoticia(id: string | number): Promise<{ success: boolean; message?: string }> {
  try {
    await phpRequest('noticias/eliminar.php', { method: 'POST', body: { id: Number(id) } });
    window.dispatchEvent(new Event('municipal_news_changed'));
    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

export async function apiUploadDocumento(
  file: File,
  meta: {
    visibilidade?: 'publico' | 'interno' | 'restrito';
    categoria_doc?: string;
    entidade_tipo?: string;
    entidade_id?: number | string;
    papel_anexo?: string;
  } = {}
): Promise<{ sucesso: boolean; id?: number; uuid?: string; url: string; checksum?: string; message?: string }> {
  try {
    const res = await phpUploadDocument(file, meta);
    const url = res.data?.download_url || (res.data?.uuid_publico ? getDocumentoDownloadUrl(res.data.uuid_publico) : '');
    return {
      sucesso: true,
      id: res.data?.id,
      uuid: res.data?.uuid_publico,
      url,
      checksum: res.data?.checksum_sha256,
      message: res.message
    };
  } catch (err: any) {
    return { sucesso: false, url: '', message: err?.message };
  }
}

export async function apiUploadImagem(
  file: File,
  preset: string = 'noticia'
): Promise<{ sucesso: boolean; caminho: string; url: string; docId?: number; uuid?: string }> {
  const res = await uploadImagemOtimizada(file, preset);
  return {
    sucesso: true,
    caminho: res.caminho,
    url: res.url,
    docId: res.docId,
    uuid: res.uuid
  };
}

/**
 * 3. Protocolos dos Munícipes
 */
export async function apiCriarProtocolo(dados: {
  numeroProtocolo?: string;
  protocolo?: string;
  cidadao_nome: string;
  cidadao_email?: string;
  cidadao_telefone?: string;
  bi?: string;
  distrito?: string;
  bairro?: string;
  tipo_pedido?: string;
  categoria?: string;
  prioridade?: string;
  assunto: string;
  descricao: string;
  dadosCriacaoEntidade?: any;
  anexos?: any[];
  documentoAnexo?: any;
  fichaOficialPdf?: any;
  fotoUrl?: string;
  canalOrigem?: string;
  conselhoAlvo?: string;
  nomeConselhoAlvo?: string;
  organizacaoRepresentada?: string;
  setorResponsavel?: string;
  direcaoDestinoId?: string;
  visivelAtendenteGeral?: boolean;
  status?: string;
}): Promise<{ sucesso: boolean; id?: any; numeroProtocolo?: string; message?: string }> {
  try {
    const catalogs = await getPhpCatalogos().catch(() => ({ direcoes: [], categorias: [], distritos: [], bairros: [] }));
    const res = await phpRequest<{ id: number; numero_protocolo: string }>('protocolos/criar.php', {
      method: 'POST',
      skipAuth: true,
      body: buildProtocolCreatePayload(dados, catalogs)
    });
    window.dispatchEvent(new Event('municipal_protocolos_changed'));
    window.dispatchEvent(new Event('municipal_statistics_changed'));
    return {
      sucesso: true,
      id: res.data?.id,
      numeroProtocolo: res.data?.numero_protocolo,
      message: res.message
    };
  } catch (err: any) {
    return { sucesso: false, message: err?.message };
  }
}

export async function apiListarProtocolos(filtros: { estado?: string; search?: string } = {}): Promise<any[]> {
  const estadoPhp = filtros.estado ? (PROTOCOL_STATUS_TO_PHP[filtros.estado.toLowerCase()] || filtros.estado) : undefined;
  const res = await phpRequest<any[]>('protocolos/listar.php', {
    query: { estado: estadoPhp, search: filtros.search, limit: 200 }
  });
  return Array.isArray(res.data) ? res.data.map(mapProtocolFromPhp) : [];
}

export async function apiConsultarProtocolo(
  numeroOuBiOuTel: string,
  verificacaoPublica?: { bi?: string; telefone?: string }
): Promise<any> {
  try {
    const keys = extrairChavesBuscaProtocolo(numeroOuBiOuTel);
    const hasToken = Boolean(obterTokenSessao());
    const biParam = verificacaoPublica?.bi?.trim() || undefined;
    const telParam = verificacaoPublica?.telefone?.trim() || undefined;
    const res = await phpRequest<any>('protocolos/detalhe.php', {
      skipAuth: !hasToken,
      ignoreUnauthorizedEvent: true,
      query: {
        numero: keys.extractedCode || numeroOuBiOuTel.trim(),
        bi: biParam,
        telefone: telParam
      }
    });
    return res.data ? mapProtocolFromPhp(res.data) : null;
  } catch (err: any) {
    if (err?.status === 404) return null;
    throw err;
  }
}

export async function apiEditarProtocolo(dados: {
  id?: string | number;
  numero_protocolo?: string;
  protocolo?: string;
  estado?: string;
  status?: string;
  resposta_admin?: string;
  respostaOficial?: string;
  respondidoPor?: string;
  dataResposta?: string;
  setorResponsavel?: string;
  direcaoDestinoId?: string;
  visivelAtendenteGeral?: boolean;
  analisadoPor?: string;
  analisadoEm?: string;
  encaminhadoPor?: string;
  dataEncaminhamento?: string;
  encaminhadoPorAtendente?: boolean;
  dadosConvocatoria?: any;
  documentoPdf?: any;
  historicoTramitacao?: any[];
}): Promise<{ success: boolean; message?: string }> {
  try {
    const catalogs = await getPhpCatalogos().catch(() => ({ direcoes: [], categorias: [], distritos: [], bairros: [] }));
    const body = buildProtocolEditPayload(dados, PROTOCOL_STATUS_TO_PHP, catalogs);
    await phpRequest('protocolos/editar.php', {
      method: 'POST',
      body
    });
    window.dispatchEvent(new Event('municipal_protocolos_changed'));
    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

export async function apiEliminarProtocolo(idOuProtocolo: string | number): Promise<{ success: boolean; message?: string }> {
  try {
    await phpRequest('protocolos/eliminar.php', { method: 'POST', body: { id: Number(idOuProtocolo) } });
    window.dispatchEvent(new Event('municipal_protocolos_changed'));
    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

export async function apiAtualizarEstadoProtocolo(dados: {
  id: string | number;
  estado: string;
  parecerTecnico?: string;
  tecnicoResponsavel?: string;
}): Promise<any> {
  return apiEditarProtocolo({
    id: dados.id,
    estado: dados.estado,
    resposta_admin: dados.parecerTecnico,
    respondidoPor: dados.tecnicoResponsavel
  });
}

export async function apiReencaminharProtocoloTransacional(
  input: ReencaminhamentoTransacionalInput
): Promise<{ success: boolean; dispatchId?: string; error?: string }> {
  try {
    const catalogs = await getPhpCatalogos().catch(() => ({ direcoes: [], categorias: [], distritos: [], bairros: [] }));
    const payload = buildProtocolForwardPayload(input, catalogs);
    if (!payload.direcao_destino_id) {
      return {
        success: false,
        error: 'Direção de destino não mapeada para identificador numérico no catálogo MySQL.'
      };
    }
    const res = await phpRequest<{ id?: number; comunicado_id?: number }>('protocolos/reencaminhar.php', {
      method: 'POST',
      body: payload
    });
    window.dispatchEvent(new Event('municipal_protocolos_changed'));
    window.dispatchEvent(new Event('municipal_statistics_changed'));
    return {
      success: true,
      dispatchId: String(res.data?.comunicado_id ?? res.data?.id ?? '')
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Erro ao reencaminhar protocolo no servidor PHP.' };
  }
}

/**
 * 4. Instituições (Escolas, Hospitais, Mercados, Cantinas, Armazéns)
 */
export async function apiListarInstituicoes(categoria = ''): Promise<any[]> {
  try {
    const res = await phpRequest<any[]>('instituicoes/listar.php', {
      skipAuth: true,
      query: { limit: 200, categoria: categoria || undefined }
    });
    const mapped = Array.isArray(res.data) ? res.data.map(mapInstituicaoFromPhp) : [];
    return categoria ? mapped.filter(i => i.categoria === categoria) : mapped;
  } catch {
    return [];
  }
}

export async function apiCriarInstituicao(dados: any): Promise<any> {
  try {
    const catalogs = await getPhpCatalogos();
    const resolved = resolveInstitutionCatalogIds(dados, catalogs);
    if (!resolved.ok || !resolved.ids) {
      return {
        sucesso: false,
        success: false,
        message: resolved.errorMessage || 'Dados de categoria, direção ou distrito inválidos.'
      };
    }
    const payloadPhp = buildInstitutionCreatePayload(dados, resolved.ids);
    const res = await phpRequest<{ id: number; estado_aprovacao?: string }>('instituicoes/criar.php', {
      method: 'POST',
      body: payloadPhp
    });
    window.dispatchEvent(new Event('municipal_instituicoes_changed'));
    return {
      sucesso: true,
      success: true,
      id: res.data?.id ? String(res.data.id) : undefined,
      estado_aprovacao: res.data?.estado_aprovacao,
      message: res.message
    };
  } catch (err: any) {
    return { sucesso: false, success: false, message: err?.message };
  }
}

export async function apiEditarInstituicao(dados: any): Promise<{ success: boolean; message?: string }> {
  try {
    const catalogs = await getPhpCatalogos().catch(() => undefined);
    const payloadPhp = buildInstitutionEditPayload(dados, catalogs);
    const res = await phpRequest('instituicoes/editar.php', { method: 'POST', body: payloadPhp });
    window.dispatchEvent(new Event('municipal_instituicoes_changed'));
    return { success: true, message: res.message };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

export async function apiEliminarInstituicao(id: string | number): Promise<{ success: boolean; message?: string }> {
  try {
    await phpRequest('instituicoes/eliminar.php', { method: 'POST', body: { id: Number(id) } });
    window.dispatchEvent(new Event('municipal_instituicoes_changed'));
    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

export async function apiAtribuirCoordenador(instituicaoId: number, utilizadorId: number): Promise<{ success: boolean; message?: string }> {
  try {
    const res = await phpRequest('instituicoes/atribuir_coordenador.php', {
      method: 'POST',
      body: { instituicao_id: instituicaoId, utilizador_id: utilizadorId }
    });
    return { success: true, message: res.message };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

/**
 * 5. Cadastramento Comercial
 */
export async function apiListarCadastramentos(): Promise<CadastramentoComercialItem[]> {
  try {
    const res = await phpRequest<any[]>('cadastramentos/listar.php', { query: { limit: 200 } });
    return Array.isArray(res.data)
      ? res.data.map((c: any) => ({
          id: String(c.id),
          razaoSocial: c.razao_social || c.nome_comercial || '',
          nomeFantasia: c.nome_comercial || '',
          nif: c.nif || '',
          ramoAtividade: c.ramo_atividade || '',
          tipoEstabelecimento: c.tipo_estabelecimento || 'loja',
          distrito: c.distrito_nome || '',
          bairro: c.bairro_nome || '',
          rua: c.endereco || '',
          responsavelNome: c.proprietario_nome || '',
          telefone: c.telefone || '',
          email: c.email || '',
          estado: c.estado_validacao || 'recebido',
          alvaraNumero: c.numero_alvara || '',
          observacoes: c.observacoes || '',
          dataSubmissao: c.data_registo || c.criado_em || ''
        }))
      : [];
  } catch {
    return [];
  }
}

export async function apiSalvarCadastramento(dados: any): Promise<{ sucesso: boolean; id?: string; message?: string }> {
  try {
    const isEdit = Boolean(dados.id !== undefined && dados.id !== null && /^\d+$/.test(String(dados.id).trim()) && Number(dados.id) > 0);
    const endpoint = isEdit ? 'cadastramentos/editar.php' : 'cadastramentos/criar.php';
    const res = await phpRequest<{ id: number }>(endpoint, {
      method: 'POST',
      skipAuth: !isEdit,
      body: {
        ...(isEdit ? { id: Number(dados.id) } : {}),
        razao_social: dados.razaoSocial || dados.razao_social || null,
        nome_comercial: dados.nomeFantasia || dados.nomeComercial || dados.razaoSocial || '',
        tipo_estabelecimento: dados.tipoEstabelecimento || dados.tipo || 'loja',
        ramo_atividade: dados.ramoAtividade || dados.ramo_atividade || 'Comércio Geral',
        proprietario_nome: dados.responsavelNome || dados.responsavel || null,
        nif: dados.nif || null,
        telefone: dados.telefone || null,
        email: dados.email || null,
        endereco: dados.rua || dados.endereco || null,
        numero_alvara: dados.alvaraNumero || null,
        observacoes: dados.observacoes || null,
        alvara_status: dados.alvara_status,
        estado_validacao: dados.estado_validacao
      }
    });
    window.dispatchEvent(new Event('municipal_cadastramentos_changed'));
    return { sucesso: true, id: String(res.data?.id ?? dados.id ?? ''), message: res.message };
  } catch (err: any) {
    return { sucesso: false, message: err?.message };
  }
}

export async function apiEliminarCadastramento(id: string): Promise<{ success: boolean; message?: string }> {
  try {
    await phpRequest('cadastramentos/eliminar.php', { method: 'POST', body: { id: Number(id) } });
    window.dispatchEvent(new Event('municipal_cadastramentos_changed'));
    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

/**
 * 6. Comunicação Interna & SMS Entre Direção e Painel Admin
 */
export async function apiListarComunicados(): Promise<ComunicadoApiItem[]> {
  try {
    const res = await phpRequest<any[]>('comunicados/listar.php', { query: { limit: 100 } });
    return Array.isArray(res.data) ? (res.data.map(mapComunicadoFromPhp) as ComunicadoApiItem[]) : [];
  } catch {
    return [];
  }
}

export async function apiSalvarComunicado(com: ComunicadoApiItem): Promise<{ sucesso: boolean; id?: string; message?: string }> {
  try {
    const catalogs = await getPhpCatalogos().catch(() => ({ direcoes: [] }));
    const built = buildComunicadoPhpPayload(com, catalogs);
    if (!built.ok || !built.payload) {
      return { sucesso: false, message: built.errorMessage || 'Estrutura de comunicado inválida.' };
    }
    const res = await phpRequest<{ id: number }>('comunicados/criar.php', { method: 'POST', body: built.payload });
    window.dispatchEvent(new Event('cacuaco_comunicados_changed'));
    return { sucesso: true, id: String(res.data?.id ?? ''), message: res.message };
  } catch (err: any) {
    return { sucesso: false, message: err?.message };
  }
}

export async function apiMarcarComunicadoLido(
  destinatarioId: number,
  estadoLeitura: 'lido' | 'arquivado' = 'lido'
): Promise<{ success: boolean }> {
  try {
    await phpRequest('comunicados/marcar_lido.php', {
      method: 'POST',
      body: { destinatario_id: destinatarioId, estado_leitura: estadoLeitura }
    });
    return { success: true };
  } catch {
    return { success: false };
  }
}

export async function apiEliminarComunicado(id: string): Promise<{ success: boolean; message?: string }> {
  try {
    await phpRequest('comunicados/eliminar.php', { method: 'POST', body: { id: Number(id) } });
    window.dispatchEvent(new Event('cacuaco_comunicados_changed'));
    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

/**
 * 7. Eventos Municipais
 */
export async function apiListarEventos(): Promise<any[]> {
  try {
    const res = await phpRequest<any[]>('eventos/listar.php', { skipAuth: true, query: { limit: 100 } });
    return Array.isArray(res.data) ? res.data.map(mapEventFromPhp) : [];
  } catch {
    return [];
  }
}

export async function apiCriarEvento(dados: any): Promise<{ success: boolean; id?: string; message?: string }> {
  try {
    const res = await phpRequest<{ id: number }>('eventos/criar.php', {
      method: 'POST',
      body: buildEventPhpPayload(dados)
    });
    window.dispatchEvent(new Event('municipal_events_changed'));
    return { success: true, id: String(res.data?.id ?? ''), message: res.message };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

export async function apiEditarEvento(dados: any): Promise<{ success: boolean; message?: string }> {
  try {
    const res = await phpRequest('eventos/editar.php', {
      method: 'POST',
      body: buildEventPhpPayload(dados)
    });
    window.dispatchEvent(new Event('municipal_events_changed'));
    return { success: true, message: res.message };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

export async function apiEliminarEvento(id: string | number): Promise<{ success: boolean; message?: string }> {
  try {
    await phpRequest('eventos/eliminar.php', { method: 'POST', body: { id: Number(id) } });
    window.dispatchEvent(new Event('municipal_events_changed'));
    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message };
  }
}

/**
 * 8. Configurações Dinâmicas
 */
export interface ConfiguracoesSite {
  telefone_geral: string;
  email_contacto: string;
  horario_semana: string;
  horario_fim_de_semana: string;
  endereco_sede: string;
  sede_endereco_resumido: string;
  sede_google_maps_link: string;
  sede_nota_adicional: string;
  descricao_portal: string;
  link_facebook: string;
  link_instagram: string;
  link_youtube: string;
  links_rapidos_json?: string;
}

export const CONFIGURACOES_SITE_PADRAO: ConfiguracoesSite = {
  telefone_geral: '+244 923 456 781 (Geral)',
  email_contacto: 'contacto@administracaocacuaco.gov.ao',
  horario_semana: 'Segunda a Sexta: 08h00 às 15h00',
  horario_fim_de_semana: 'Sábados e Domingos: Fechado',
  endereco_sede: 'Rua Direita de Cacuaco, Edifício Sede da Administração Municipal, Cacuaco, Luanda',
  sede_endereco_resumido: 'Cacuaco Sede, Luanda',
  sede_google_maps_link: 'https://maps.google.com/?q=Administracao+Municipal+de+Cacuaco,+Luanda',
  sede_nota_adicional: 'Cacuaco - Município Real e Histórico',
  descricao_portal: 'O portal oficial que aproxima os cidadãos dos serviços da Administração Municipal de Cacuaco. Informação transparente, rápida e ao serviço de todos.',
  link_facebook: 'https://facebook.com/administracaocacuaco',
  link_instagram: 'https://instagram.com',
  link_youtube: 'https://youtube.com/@cacuaco_tv',
  links_rapidos_json: JSON.stringify([
    { label: 'Página Inicial', url: '/' },
    { label: 'Sobre o Município', url: '/sobre' },
    { label: 'Órgãos de Direção', url: '/administracao?tab=direcao' },
    { label: 'Direções Municipais', url: '/administracao?tab=desconcentrados' },
    { label: 'Contactos & Atendimento', url: '/contactos' },
    { label: 'CMPC - Proteção Civil', url: '/contactos?tab=cmpc', destaque: true }
  ])
};

export async function apiListarTodasConfiguracoesPortalPhp(grupo = 'portal'): Promise<Record<string, string>> {
  try {
    const res = await phpRequest<Array<{ grupo: string; chave: string; valor: string | null }>>('configuracoes/listar.php', {
      skipAuth: true,
      query: { grupo }
    });
    const map: Record<string, string> = {};
    if (Array.isArray(res.data)) {
      for (const row of res.data) {
        if (row.chave && row.valor !== null && row.valor !== undefined) {
          map[row.chave] = row.valor;
        }
      }
    }
    return map;
  } catch {
    return {};
  }
}

export async function apiSalvarConfiguracaoPortalChavePhp(
  chave: string,
  valor: string,
  tipoValor: 'texto' | 'texto_longo' | 'numero' | 'booleano' | 'url' | 'email' = 'texto_longo',
  publica = true,
  grupo = 'portal'
): Promise<{ sucesso: boolean; message?: string }> {
  try {
    await phpRequest('configuracoes/salvar.php', {
      method: 'POST',
      body: {
        grupo,
        chave,
        valor,
        tipo_valor: tipoValor,
        publica
      }
    });
    return { sucesso: true };
  } catch (err: any) {
    return { sucesso: false, message: err?.message };
  }
}

export async function apiListarConfiguracoes(): Promise<ConfiguracoesSite> {
  try {
    const res = await phpRequest<Array<{ grupo: string; chave: string; valor: string | null }>>('configuracoes/listar.php', {
      skipAuth: true,
      query: { grupo: 'portal' }
    });
    if (Array.isArray(res.data) && res.data.length > 0) {
      const merged: Record<string, any> = { ...CONFIGURACOES_SITE_PADRAO };
      for (const row of res.data) {
        if (row.chave in merged && row.valor !== null) {
          merged[row.chave] = row.valor;
        }
      }
      return merged as ConfiguracoesSite;
    }
  } catch {}
  return CONFIGURACOES_SITE_PADRAO;
}

export async function apiSalvarConfiguracoes(configuracoes: Partial<ConfiguracoesSite>): Promise<{ sucesso: boolean; message?: string }> {
  try {
    const entries = Object.entries(configuracoes).filter(([, v]) => v !== undefined);
    await Promise.all(
      entries.map(([chave, valor]) => {
        const valStr = valor ?? '';
        const tipo = chave.endsWith('_json') || String(valStr).length > 240 ? 'texto_longo' : 'texto';
        return phpRequest('configuracoes/salvar.php', {
          method: 'POST',
          body: { grupo: 'portal', chave, valor: valStr, tipo_valor: tipo, publica: true }
        });
      })
    );
    return { sucesso: true, message: 'Configurações guardadas no MySQL.' };
  } catch (err: any) {
    return { sucesso: false, message: err?.message };
  }
}

/**
 * 9. Estatísticas
 */
export async function apiGetEstatisticas(): Promise<any> {
  try {
    const res = await phpRequest<any>('estatisticas.php', { ignoreUnauthorizedEvent: true });
    return { sucesso: true, estatisticas: res.data };
  } catch {
    return null;
  }
}

/**
 * 10. Endpoints PHP/MySQL v2 (Carrossel, Catálogos, Agendamentos, Transportes, Galeria, FAQs, Membros, Notificações, Auditoria, Documentos, Setoriais)
 */
export async function apiListarDirecoesCatalogos() {
  return phpRequest<any>('direcoes/listar.php', { skipAuth: true });
}
export async function apiListarCarrosselPhp(apenasAtivos = false) {
  return phpRequest<any[]>('carrossel/listar.php', {
    skipAuth: true,
    query: { ativo: apenasAtivos ? 1 : undefined }
  });
}
export async function apiSalvarSlideCarrosselPhp(slide: any) {
  return phpRequest<{ id: number }>('carrossel/salvar.php', {
    method: 'POST',
    body: buildCarrosselSlidePhpPayload(slide)
  });
}
export async function apiEliminarSlideCarrosselPhp(id: number | string) {
  return phpRequest('carrossel/eliminar.php', { method: 'POST', body: { id: Number(id) } });
}
export async function apiListarAgendamentosPhp(estado?: string) {
  return phpRequest<any[]>('agendamentos/listar.php', { query: { estado } });
}
export async function apiCriarAgendamentoPhp(dados: any) {
  return phpRequest<{ id: number; codigo_agendamento: string }>('agendamentos/criar.php', { method: 'POST', skipAuth: true, body: dados });
}
export async function apiListarTransportesPhp(estado?: string) {
  return phpRequest<any[]>('transportes/listar.php', { query: { estado } });
}
export async function apiCriarTransportePhp(dados: any) {
  return phpRequest<{ id: number; numero_pedido: string }>('transportes/criar.php', { method: 'POST', body: dados });
}
export async function apiListarGaleriaPhp(categoria?: string) {
  return phpRequest<any[]>('galeria/listar.php', { skipAuth: true, query: { categoria } });
}
export async function apiCriarGaleriaPhp(item: any) {
  return phpRequest<{ id: number; estado?: string }>('galeria/criar.php', {
    method: 'POST',
    body: buildGaleriaItemPhpPayload(item)
  });
}
export async function apiEditarGaleriaPhp(item: any) {
  return phpRequest('galeria/editar.php', {
    method: 'POST',
    body: buildGaleriaItemPhpPayload(item)
  });
}
export async function apiEliminarGaleriaPhp(id: number | string) {
  return phpRequest('galeria/eliminar.php', { method: 'POST', body: { id: Number(id) } });
}
export async function apiListarFaqsPhp(categoria?: string) {
  return phpRequest<any[]>('faqs/listar.php', { skipAuth: true, query: { categoria } });
}
export async function apiSalvarFaqPhp(faq: any) {
  return phpRequest<{ id: number }>('faqs/salvar.php', {
    method: 'POST',
    body: buildFaqPhpPayload(faq)
  });
}
export async function apiEliminarFaqPhp(id: number | string) {
  return phpRequest('faqs/eliminar.php', { method: 'POST', body: { id: Number(id) } });
}
export async function apiListarMembrosPhp(apenasAtivos = true) {
  return phpRequest<any[]>('membros/listar.php', {
    skipAuth: true,
    query: { ativo: apenasAtivos ? 1 : undefined }
  });
}
export async function apiSalvarMembroPhp(membro: any) {
  return phpRequest<{ id: number }>('membros/salvar.php', {
    method: 'POST',
    body: membro
  });
}
export async function apiListarNotificacoesPhp(naoLidas = false) {
  return phpRequest<any[]>('notificacoes/listar.php', { query: { nao_lidas: naoLidas ? 1 : undefined } });
}
export async function apiMarcarNotificacaoLidaPhp(id?: number, marcarTodas = false) {
  return phpRequest('notificacoes/marcar_lida.php', { method: 'POST', body: marcarTodas ? { marcar_todas: true } : { id } });
}
export async function apiListarAuditoriaPhp(filtros: Record<string, any> = {}) {
  return phpRequest<any[]>('auditoria/listar.php', { query: filtros });
}
export async function apiListarDocumentosPhp(filtros: Record<string, any> = {}) {
  return phpRequest<any[]>('documentos/listar.php', { query: filtros });
}
export async function apiEliminarDocumentoPhp(idOuUuid: number | string) {
  const isNum = typeof idOuUuid === 'number' || /^\d+$/.test(String(idOuUuid).trim());
  return phpRequest('documentos/eliminar.php', {
    method: 'POST',
    body: isNum ? { id: Number(idOuUuid) } : { uuid: String(idOuUuid).trim() }
  });
}
export async function apiEditarTransportePhp(dados: any) {
  return phpRequest<{ id: number }>('transportes/editar.php', { method: 'POST', body: dados });
}
export async function apiEliminarTransportePhp(id: number | string) {
  return phpRequest('transportes/eliminar.php', { method: 'POST', body: { id: Number(id) } });
}
export async function apiEditarAgendamentoPhp(dados: any) {
  return phpRequest<{ id: number }>('agendamentos/editar.php', { method: 'POST', body: dados });
}
export async function apiEliminarAgendamentoPhp(id: number | string) {
  return phpRequest('agendamentos/eliminar.php', { method: 'POST', body: { id: Number(id) } });
}
export async function apiEliminarMembroPhp(id: number | string) {
  return phpRequest('membros/eliminar.php', { method: 'POST', body: { id: Number(id) } });
}
export async function apiListarProgramasPhp(filtros: Record<string, any> = {}) {
  return phpRequest<any[]>('programas/listar.php', { skipAuth: true, query: filtros });
}
export async function apiSalvarProgramaPhp(dados: any) {
  return phpRequest<{ id: number }>('programas/salvar.php', { method: 'POST', body: dados });
}
export async function apiEliminarProgramaPhp(id: number | string) {
  return phpRequest('programas/eliminar.php', { method: 'POST', body: { id: Number(id) } });
}
export async function apiListarOperacoesPhp(filtros: Record<string, any> = {}) {
  return phpRequest<any[]>('operacoes/listar.php', { skipAuth: true, query: filtros });
}
export async function apiSalvarOperacaoPhp(dados: any) {
  return phpRequest<{ id: number }>('operacoes/salvar.php', { method: 'POST', body: dados });
}
export async function apiEliminarOperacaoPhp(id: number | string) {
  return phpRequest('operacoes/eliminar.php', { method: 'POST', body: { id: Number(id) } });
}
export async function apiListarAvisosPhp(direcaoId?: number) {
  return phpRequest<any[]>('avisos/listar.php', { skipAuth: true, query: { direcao_id: direcaoId } });
}
export async function apiSalvarAvisoPhp(dados: any) {
  return phpRequest<{ id: number }>('avisos/salvar.php', { method: 'POST', body: dados });
}
export async function apiEliminarAvisoPhp(id: number | string) {
  return phpRequest('avisos/eliminar.php', { method: 'POST', body: { id: Number(id) } });
}
export async function apiListarConselhosPhp(filtros: Record<string, any> = {}) {
  return phpRequest<{ conselhos: any[]; ocorrencias: any[] }>('conselhos/listar.php', { query: filtros });
}
export async function apiSalvarOcorrenciaConselhoPhp(dados: any) {
  return phpRequest<{ id: number }>('conselhos/salvar.php', { method: 'POST', body: dados });
}
export async function apiEliminarOcorrenciaConselhoPhp(id: number | string) {
  return phpRequest('conselhos/eliminar.php', { method: 'POST', body: { id: Number(id) } });
}
export async function apiListarIndicadoresPhp(filtros: Record<string, any> = {}) {
  return phpRequest<any[]>('indicadores/listar.php', { skipAuth: true, query: filtros });
}
export async function apiSalvarIndicadorPhp(dados: any) {
  return phpRequest('indicadores/salvar.php', { method: 'POST', body: dados });
}
export async function apiListarLinksServicosPhp(grupo?: string) {
  return phpRequest<any[]>('links_servicos/listar.php', { skipAuth: true, query: { grupo } });
}
export async function apiSalvarLinkServicoPhp(dados: any) {
  return phpRequest('links_servicos/salvar.php', { method: 'POST', body: dados });
}
export async function apiListarAprovacoesPhp(filtros: { estado?: string; entidade_tipo?: string; limit?: number } = {}) {
  return phpRequest<any[]>('aprovacoes/listar.php', { query: filtros });
}
export async function apiDecidirAprovacaoPhp(dados: {
  id: number;
  decisao: 'aprovado' | 'devolvido' | 'rejeitado';
  nota_revisao?: string;
}) {
  return phpRequest<{ id: number; estado: string; entidade_tipo: string; entidade_id: number; revisado_em: string }>(
    'aprovacoes/decidir.php',
    { method: 'POST', body: dados }
  );
}
