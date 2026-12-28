import type {
  AmbitoTipo,
  ApprovalStatus,
  CategoriaInstituicao,
  NivelAcesso,
  PermissaoAcao,
  UserAccountItem,
  UserAccountStatus
} from '../types';

export interface PhpDirecaoItem {
  id: number | string;
  codigo?: string | null;
  slug?: string | null;
  nome: string;
  descricao?: string | null;
  ordem?: number | null;
}

export interface PhpCategoriaInstituicaoItem {
  id: number | string;
  codigo: string;
  nome: string;
  direcao_padrao_id?: number | string | null;
}

export interface PhpDistritoItem {
  id: number | string;
  codigo?: string | null;
  nome: string;
}

export interface PhpBairroItem {
  id: number | string;
  distrito_id: number | string;
  codigo?: string | null;
  nome: string;
}

export interface PhpCatalogs {
  direcoes: PhpDirecaoItem[];
  categorias: PhpCategoriaInstituicaoItem[];
  distritos: PhpDistritoItem[];
  bairros: PhpBairroItem[];
}

export interface ResolvedInstitutionCatalogIds {
  ok: boolean;
  ids?: {
    categoria_id: number;
    direcao_id: number;
    distrito_id: number;
    bairro_id: number | null;
  };
  missingFields: string[];
  errorMessage?: string;
}

const VALID_ACOES: PermissaoAcao[] = [
  'visualizar',
  'criar',
  'editar',
  'eliminar',
  'aprovar',
  'administrar'
];

export function normalizeTextToken(value?: string | number | null): string {
  if (value === undefined || value === null) return '';
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
}

function toPositiveInt(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 ? value : null;
  }
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) return null;
  const parsed = Number(str);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function normalizePhpPermissions(rawPermissoes: any): {
  permissoes: PermissaoAcao[];
  modulosAutorizados: string[];
  permissoesMatriz: Record<string, Record<string, boolean>>;
} {
  if (Array.isArray(rawPermissoes)) {
    const clean = Array.from(
      new Set(rawPermissoes.filter((p): p is PermissaoAcao => VALID_ACOES.includes(p as PermissaoAcao)))
    );
    return {
      permissoes: clean.length > 0 ? clean : ['visualizar'],
      modulosAutorizados: ['todas'],
      permissoesMatriz: {}
    };
  }

  if (rawPermissoes && typeof rawPermissoes === 'object') {
    const acoesSet = new Set<PermissaoAcao>();
    const modulos: string[] = [];
    const matriz: Record<string, Record<string, boolean>> = {};

    for (const [modulo, flags] of Object.entries(rawPermissoes)) {
      if (!flags || typeof flags !== 'object') continue;
      const moduleFlags: Record<string, boolean> = {};
      let moduleHasAny = false;

      for (const [acao, enabled] of Object.entries(flags as Record<string, unknown>)) {
        const isEnabled = Boolean(enabled);
        moduleFlags[acao] = isEnabled;
        if (isEnabled) {
          moduleHasAny = true;
          if (VALID_ACOES.includes(acao as PermissaoAcao)) {
            acoesSet.add(acao as PermissaoAcao);
          } else if (acao === 'despachar') {
            acoesSet.add('editar');
          }
        }
      }

      matriz[modulo] = moduleFlags;
      if (moduleHasAny) {
        modulos.push(modulo);
      }
    }

    if (acoesSet.size === 0) {
      acoesSet.add('visualizar');
    }

    return {
      permissoes: Array.from(acoesSet),
      modulosAutorizados: modulos.length > 0 ? modulos : ['todas'],
      permissoesMatriz: matriz
    };
  }

  return {
    permissoes: ['visualizar'],
    modulosAutorizados: ['todas'],
    permissoesMatriz: {}
  };
}

export function mapUserStatusFromPhp(rawStatus?: string | null): UserAccountStatus {
  const token = normalizeTextToken(rawStatus);
  switch (token) {
    case 'ativo':
    case 'ativa':
      return 'Ativa';
    case 'pendente':
      return 'Pendente';
    case 'suspenso':
    case 'suspensa':
    case 'bloqueada':
      return 'Bloqueada';
    case 'inativo':
    case 'inativa':
    case 'desativada':
      return 'Desativada';
    default:
      return 'Ativa';
  }
}

export function normalizeUserFromPhp(
  u: any,
  rawPermissoes?: any
): UserAccountItem & {
  nivel_acesso: NivelAcesso;
  perfilNome?: string;
  departamentoId?: string;
  coordenadorInstituicaoAtivaId?: string;
  mustChangePassword: boolean;
  permissoesMatriz: Record<string, Record<string, boolean>>;
} {
  const perfil = (u?.perfil_codigo || u?.perfil || u?.nivel_acesso || u?.nivel || 'gestor_direcao') as NivelAcesso;
  const ambitoRaw = (u?.ambito || u?.ambitoTipo || 'municipio') as AmbitoTipo;
  const rawDirecaoId = u?.direcao_id ?? u?.direcaoId ?? null;
  const rawDeptId = u?.departamento_id ?? u?.departamentoId ?? null;
  const rawInstAtiva =
    u?.coordenador_instituicao_ativa_id ??
    u?.coordenadorInstituicaoAtivaId ??
    u?.instituicao_id ??
    u?.instituicaoId ??
    null;

  const parsedPerms = normalizePhpPermissions(rawPermissoes ?? u?.permissoes);
  const instituicaoStr = rawInstAtiva !== null && rawInstAtiva !== undefined && rawInstAtiva !== ''
    ? String(rawInstAtiva)
    : (typeof u?.instituicaoDesignada === 'string' && u.instituicaoDesignada ? u.instituicaoDesignada : undefined);

  const instituicoesIds = instituicaoStr
    ? [instituicaoStr]
    : Array.isArray(u?.instituicoesIds)
      ? u.instituicoesIds.map((item: unknown) => String(item))
      : undefined;

  return {
    id: u?.id,
    nome: u?.nome_completo || u?.nome || '',
    email: (u?.email || '').toString().trim().toLowerCase(),
    cargo: u?.cargo || '',
    nivel: perfil,
    nivel_acesso: perfil,
    perfilNome: u?.perfil_nome || u?.perfilNome,
    ambitoTipo: ambitoRaw,
    direcaoId: rawDirecaoId !== null && rawDirecaoId !== undefined && rawDirecaoId !== '' ? String(rawDirecaoId) : undefined,
    departamentoId: rawDeptId !== null && rawDeptId !== undefined && rawDeptId !== '' ? String(rawDeptId) : undefined,
    direcaoNome: u?.direcao_nome || u?.direcaoNome,
    areaSetorial: u?.areaSetorial || u?.direcao_nome || u?.direcaoNome,
    instituicaoDesignada: instituicaoStr,
    coordenadorInstituicaoAtivaId: instituicaoStr,
    instituicoesIds,
    permissoes: parsedPerms.permissoes,
    modulosAutorizados: parsedPerms.modulosAutorizados,
    permissoesMatriz: parsedPerms.permissoesMatriz,
    status: mapUserStatusFromPhp(u?.estado || u?.status),
    ultimoAcesso: u?.ultimo_acesso_em || u?.ultimoAcesso || undefined,
    mustChangePassword: Boolean(u?.must_change_password ?? u?.mustChangePassword)
  };
}

const DIRECTION_CODE_ALIASES: Record<string, string[]> = {
  educacao: ['educacao', 'dme', 'dmed', 'ensino'],
  saude: ['saude', 'dms'],
  transportes: ['transportes', 'dmttm', 'dmttmu', 'trafego', 'mobilidade'],
  promocao: ['promocao', 'economia', 'comercio', 'dmpdei', 'desenvolvimento_economico'],
  fiscalizacao: ['fiscalizacao', 'dmf', 'dmfsc'],
  agricultura: ['agricultura', 'pesca', 'pescas', 'dmapp'],
  social: ['social', 'acao_social', 'accao_social', 'dmasctjd', 'dmascjd'],
  cultura: ['cultura', 'dmasctjd'],
  ambiente: ['ambiente', 'saneamento', 'dmagrs'],
  energia: ['energia', 'aguas', 'dmea'],
  infraestruturas: ['infraestruturas', 'obras', 'urbanismo', 'dmiuh', 'dmitahseu'],
  comunicacao: ['comunicacao', 'gcs', 'imprensa']
};

const CATEGORY_TO_DIRECTION_HINT: Record<string, string> = {
  escola: 'educacao',
  hospital: 'saude',
  centro_saude: 'saude',
  posto_saude: 'saude',
  clinica: 'saude',
  cantina: 'promocao',
  mercado: 'promocao',
  armazem: 'promocao',
  loja: 'promocao',
  transporte: 'transportes',
  fiscalizacao: 'fiscalizacao',
  cooperativa: 'agricultura',
  pesca: 'agricultura',
  social: 'social',
  cultura: 'cultura',
  igreja: 'cultura',
  infraestruturas: 'infraestruturas',
  ende: 'energia',
  energia: 'energia'
};

function expandDirectionCandidates(rawValue?: string | number | null): string[] {
  const token = normalizeTextToken(rawValue);
  if (!token) return [];
  const candidates = new Set<string>([token]);
  for (const [canonical, aliases] of Object.entries(DIRECTION_CODE_ALIASES)) {
    if (canonical === token || aliases.includes(token)) {
      candidates.add(canonical);
      aliases.forEach(a => candidates.add(a));
    }
  }
  return Array.from(candidates);
}

export function findDirectionInCatalog(
  direcoes: PhpDirecaoItem[],
  candidate?: string | number | null
): PhpDirecaoItem | undefined {
  if (!Array.isArray(direcoes) || direcoes.length === 0 || candidate === undefined || candidate === null || candidate === '') {
    return undefined;
  }
  const num = toPositiveInt(candidate);
  if (num !== null) {
    const byId = direcoes.find(d => Number(d.id) === num);
    if (byId) return byId;
  }
  const tokens = expandDirectionCandidates(candidate);
  if (tokens.length === 0) return undefined;

  return direcoes.find(d => {
    const code = normalizeTextToken(d.codigo);
    const slug = normalizeTextToken(d.slug);
    const nome = normalizeTextToken(d.nome);
    return tokens.some(t =>
      (code && code === t) ||
      (slug && slug === t) ||
      (nome && (nome === t || nome.includes(t) || t.includes(nome)))
    );
  });
}

export function resolveInstitutionCatalogIds(
  dados: any,
  catalogs: PhpCatalogs
): ResolvedInstitutionCatalogIds {
  const missingFields: string[] = [];

  // 1. categoria_id
  let categoriaItem: PhpCategoriaInstituicaoItem | undefined;
  const directCatId = toPositiveInt(dados?.categoria_id);
  if (directCatId !== null) {
    categoriaItem = catalogs.categorias.find(c => Number(c.id) === directCatId);
  }
  if (!categoriaItem && dados?.categoria) {
    const catToken = normalizeTextToken(dados.categoria);
    categoriaItem = catalogs.categorias.find(c =>
      normalizeTextToken(c.codigo) === catToken ||
      normalizeTextToken(c.nome) === catToken
    );
  }
  const categoriaId = directCatId ?? (categoriaItem ? toPositiveInt(categoriaItem.id) : null);
  if (categoriaId === null) {
    missingFields.push('categoria_id');
  }

  // 2. direcao_id
  let direcaoId = toPositiveInt(dados?.direcao_id);
  if (direcaoId === null) {
    const dirCandidates = [
      dados?.direcaoId,
      dados?.direcao_codigo,
      dados?.direcao_nome,
      dados?.area_setorial,
      dados?.categoria ? CATEGORY_TO_DIRECTION_HINT[normalizeTextToken(dados.categoria)] : undefined
    ];
    for (const cand of dirCandidates) {
      const matched = findDirectionInCatalog(catalogs.direcoes, cand);
      if (matched) {
        direcaoId = toPositiveInt(matched.id);
        break;
      }
    }
  }
  if (direcaoId === null && categoriaItem?.direcao_padrao_id) {
    direcaoId = toPositiveInt(categoriaItem.direcao_padrao_id);
  }
  if (direcaoId === null) {
    missingFields.push('direcao_id');
  }

  // 3. distrito_id
  let distritoId = toPositiveInt(dados?.distrito_id);
  if (distritoId === null) {
    const distritoText = dados?.localizacao?.distrito || dados?.distrito || dados?.distrito_nome;
    const distToken = normalizeTextToken(distritoText);
    if (distToken) {
      const matchedDist = catalogs.distritos.find(d =>
        normalizeTextToken(d.codigo) === distToken ||
        normalizeTextToken(d.nome) === distToken ||
        normalizeTextToken(d.nome).includes(distToken)
      );
      if (matchedDist) {
        distritoId = toPositiveInt(matchedDist.id);
      }
    }
  }
  if (distritoId === null) {
    missingFields.push('distrito_id');
  }

  // 4. bairro_id (opcional, mas validado pelo mesmo distrito quando presente)
  let bairroId = toPositiveInt(dados?.bairro_id);
  if (bairroId === null && distritoId !== null) {
    const bairroText = dados?.localizacao?.bairro || dados?.bairro || dados?.bairro_nome;
    const bairroToken = normalizeTextToken(bairroText);
    if (bairroToken) {
      const matchedBairro = catalogs.bairros.find(b =>
        Number(b.distrito_id) === distritoId && (
          normalizeTextToken(b.codigo) === bairroToken ||
          normalizeTextToken(b.nome) === bairroToken
        )
      );
      if (matchedBairro) {
        bairroId = toPositiveInt(matchedBairro.id);
      }
    }
  }

  if (missingFields.length > 0 || categoriaId === null || direcaoId === null || distritoId === null) {
    return {
      ok: false,
      missingFields,
      errorMessage: `Não foi possível resolver os identificadores oficiais (${missingFields.join(', ')}) a partir dos catálogos MySQL (direcoes/listar.php).`
    };
  }

  return {
    ok: true,
    ids: {
      categoria_id: categoriaId,
      direcao_id: direcaoId,
      distrito_id: distritoId,
      bairro_id: bairroId
    },
    missingFields: []
  };
}

export function mapInstitutionOperationalStatusToPhp(status?: string | null): string {
  const token = normalizeTextToken(status);
  switch (token) {
    case 'operacional':
    case 'ativa':
    case 'ativo':
      return 'operacional';
    case 'parcial':
      return 'parcial';
    case 'suspensa':
    case 'suspenso':
      return 'suspensa';
    case 'encerrada':
    case 'inativa':
    case 'inativo':
      return 'encerrada';
    case 'em_obras':
      return 'em_obras';
    default:
      return 'operacional';
  }
}

export function mapInstitutionOperationalStatusFromPhp(status?: string | null): 'Ativa' | 'Em Obras' | 'Inativa' {
  const token = normalizeTextToken(status);
  if (token === 'em_obras') return 'Em Obras';
  if (token === 'encerrada' || token === 'suspensa' || token === 'inativa') return 'Inativa';
  return 'Ativa';
}

export function mapInstitutionApprovalToPhp(status?: string | null): string {
  const token = normalizeTextToken(status);
  switch (token) {
    case 'rascunho':
      return 'rascunho';
    case 'pendente':
    case 'pendente_aprovacao':
      return 'pendente_aprovacao';
    case 'em_revisao':
      return 'em_revisao';
    case 'aprovado':
    case 'aprovada':
      return 'aprovada';
    case 'publicado':
    case 'publicada':
      return 'publicada';
    case 'rejeitado':
    case 'rejeitada':
      return 'rejeitada';
    case 'arquivado':
    case 'arquivada':
      return 'arquivada';
    default:
      return 'pendente_aprovacao';
  }
}

export function mapInstitutionApprovalFromPhp(status?: string | null): ApprovalStatus {
  const token = normalizeTextToken(status);
  switch (token) {
    case 'rascunho':
      return 'Rascunho';
    case 'pendente_aprovacao':
      return 'Pendente';
    case 'em_revisao':
      return 'Em_Revisao';
    case 'aprovada':
      return 'Aprovado';
    case 'publicada':
      return 'Publicado';
    case 'rejeitada':
      return 'Rejeitado';
    case 'arquivada':
      return 'Arquivado';
    default:
      return 'Pendente';
  }
}

export function buildInstitutionCreatePayload(
  dados: any,
  resolvedIds: NonNullable<ResolvedInstitutionCatalogIds['ids']>
) {
  const tipoGestao = ['publica', 'comparticipada', 'privada', 'comunitaria'].includes(dados?.tipo_gestao)
    ? dados.tipo_gestao
    : 'publica';

  return {
    nome: (dados?.nome || '').toString().trim(),
    sigla: (dados?.sigla || '').toString().trim() || null,
    tipo_gestao: tipoGestao,
    categoria_id: resolvedIds.categoria_id,
    direcao_id: resolvedIds.direcao_id,
    distrito_id: resolvedIds.distrito_id,
    bairro_id: resolvedIds.bairro_id,
    endereco: (dados?.localizacao?.rua || dados?.endereco || dados?.rua || '').toString().trim() || null,
    telefone: (dados?.contactos?.telefone || dados?.telefone || '').toString().trim() || null,
    email: (dados?.contactos?.email || dados?.email || '').toString().trim() || null,
    horario_funcionamento: (dados?.contactos?.horario_atendimento || dados?.horario_funcionamento || '').toString().trim() || null,
    nivel_ensino_ou_especialidade: (dados?.nivel_ensino_ou_especialidade || dados?.nivel_ensino || '').toString().trim() || null,
    area_setorial: (dados?.area_setorial || '').toString().trim() || null,
    descricao: (dados?.descricao || '').toString().trim() || null,
    observacoes: (dados?.observacoes || dados?.observacoes_revisao || '').toString().trim() || null,
    director_nome: (dados?.director?.nome || dados?.responsavelNome || dados?.responsavel_nome || dados?.director_nome || dados?.coordenadores?.[0]?.nome || '').toString().trim() || null,
    director_cargo: (dados?.director?.cargo || dados?.responsavelCargo || dados?.responsavel_cargo || dados?.director_cargo || dados?.coordenadores?.[0]?.cargo || '').toString().trim() || null,
    estado_aprovacao: mapInstitutionApprovalToPhp(dados?.estado_aprovacao || dados?.approval_status),
    visibilidade: ['publico', 'interno', 'restrito'].includes(dados?.visibilidade) ? dados.visibilidade : 'publico'
  };
}

export function buildInstitutionEditPayload(dados: any) {
  const payload: Record<string, any> = {
    id: Number(dados?.id)
  };
  if (dados?.nome !== undefined) payload.nome = String(dados.nome).trim();
  if (dados?.sigla !== undefined) payload.sigla = dados.sigla;
  const endereco = dados?.localizacao?.rua ?? dados?.endereco ?? dados?.rua;
  if (endereco !== undefined) payload.endereco = endereco;
  const telefone = dados?.contactos?.telefone ?? dados?.telefone;
  if (telefone !== undefined) payload.telefone = telefone;
  const email = dados?.contactos?.email ?? dados?.email;
  if (email !== undefined) payload.email = email;
  const horario = dados?.contactos?.horario_atendimento ?? dados?.horario_funcionamento;
  if (horario !== undefined) payload.horario_funcionamento = horario;
  if (dados?.nivel_ensino_ou_especialidade !== undefined || dados?.nivel_ensino !== undefined) {
    payload.nivel_ensino_ou_especialidade = dados?.nivel_ensino_ou_especialidade ?? dados?.nivel_ensino;
  }
  if (dados?.area_setorial !== undefined) payload.area_setorial = dados.area_setorial;
  if (dados?.descricao !== undefined) payload.descricao = dados.descricao;
  if (dados?.observacoes !== undefined || dados?.observacoes_revisao !== undefined) {
    payload.observacoes = dados?.observacoes ?? dados?.observacoes_revisao;
  }
  const dirNome = dados?.director?.nome ?? dados?.responsavelNome ?? dados?.responsavel_nome ?? dados?.director_nome;
  if (dirNome !== undefined) payload.director_nome = dirNome;
  const dirCargo = dados?.director?.cargo ?? dados?.responsavelCargo ?? dados?.responsavel_cargo ?? dados?.director_cargo;
  if (dirCargo !== undefined) payload.director_cargo = dirCargo;
  if (dados?.estado_operacional !== undefined || dados?.status_operacional !== undefined || dados?.status !== undefined) {
    payload.estado_operacional = mapInstitutionOperationalStatusToPhp(
      dados?.estado_operacional ?? dados?.status_operacional ?? dados?.status
    );
  }
  if (dados?.estado_aprovacao !== undefined || dados?.approval_status !== undefined) {
    payload.estado_aprovacao = mapInstitutionApprovalToPhp(dados?.estado_aprovacao ?? dados?.approval_status);
  }
  if (dados?.visibilidade !== undefined) {
    payload.visibilidade = dados.visibilidade;
  }
  return payload;
}

export function mapInstitutionFromPhp(i: any) {
  const directorNome = i?.director_nome || i?.responsavel_nome || i?.responsavelNome || '';
  const directorCargo = i?.director_cargo || i?.responsavel_cargo || i?.responsavelCargo || 'Director da Instituição';
  return {
    ...i,
    id: String(i.id),
    nome: i.nome || '',
    categoria: (i.categoria_codigo || i.categoria || 'escola') as CategoriaInstituicao,
    tipo_gestao: i.tipo_gestao || 'publica',
    direcao_id: i.direcao_id ? String(i.direcao_id) : undefined,
    direcao_nome: i.direcao_nome || undefined,
    area_setorial: i.area_setorial || i.direcao_nome || '',
    localizacao: {
      distrito: i.distrito_nome || i.distrito || 'Sede',
      bairro: i.bairro_nome || i.bairro || 'Vila Sede',
      rua: i.endereco || i.rua || ''
    },
    responsavelNome: directorNome,
    responsavelCargo: directorCargo,
    director: directorNome ? { nome: directorNome, cargo: directorCargo } : i.director,
    coordenadores: Array.isArray(i.coordenadores) && i.coordenadores.length > 0
      ? i.coordenadores
      : (directorNome || i.coordenador_ativo_nome
          ? [{ nome: i.coordenador_ativo_nome || directorNome, cargo: directorCargo, estado: 'Em Exercício de Funções' }]
          : []),
    cursos_ou_servicos: Array.isArray(i.cursos_ou_servicos) ? i.cursos_ou_servicos : [],
    infraestruturas: Array.isArray(i.infraestruturas) ? i.infraestruturas : [],
    estatisticas: i.estatisticas || { utentes_alunos_qtd: 0, funcionarios_qtd: 0, salas_ou_leitos_qtd: 0 },
    contactos: {
      telefone: i.telefone || '',
      email: i.email || '',
      horario_atendimento: i.horario_funcionamento || i.horario_atendimento || ''
    },
    imagens: Array.isArray(i.imagens) ? i.imagens : [],
    status_operacional: mapInstitutionOperationalStatusFromPhp(i.estado_operacional || i.status_operacional),
    approval_status: mapInstitutionApprovalFromPhp(i.estado_aprovacao || i.approval_status)
  };
}

export interface PhpComunicadoPayload {
  assunto: string;
  mensagem: string;
  canal: 'sms_interna' | 'email' | 'whatsapp' | 'oficio' | 'sistema';
  tipo_comunicado: 'institucional' | 'operacional' | 'protocolo' | 'aprovacao_conteudo' | 'alerta' | 'resposta';
  prioridade: 'baixa' | 'normal' | 'alta' | 'urgente';
  protocolo_relacionado_id: number | null;
  destinatarios: Array<{
    tipo_destino: 'utilizador' | 'direcao' | 'instituicao' | 'todos';
    utilizador_id?: number;
    direcao_id?: number;
    instituicao_id?: number;
  }>;
}

export function buildComunicadoPhpPayload(
  com: any,
  catalogs?: Pick<PhpCatalogs, 'direcoes'>
): { ok: boolean; payload?: PhpComunicadoPayload; errorMessage?: string } {
  const assunto = (com?.assunto || '').toString().trim();
  const mensagem = (com?.mensagem || '').toString().trim();

  if (!assunto || !mensagem) {
    return { ok: false, errorMessage: 'Assunto e mensagem são obrigatórios para o comunicado.' };
  }

  const rawCanal = normalizeTextToken(com?.canal);
  const canal: PhpComunicadoPayload['canal'] =
    rawCanal === 'sms' || rawCanal === 'sms_interna' ? 'sms_interna'
    : rawCanal === 'email' ? 'email'
    : rawCanal === 'whatsapp' ? 'whatsapp'
    : rawCanal === 'oficio' ? 'oficio'
    : rawCanal === 'sistema' ? 'sistema'
    : 'sms_interna';

  const rawTipo = normalizeTextToken(com?.tipo_comunicado || com?.tipoComunicado);
  const tipo_comunicado: PhpComunicadoPayload['tipo_comunicado'] =
    rawTipo === 'operacional' ? 'operacional'
    : rawTipo === 'protocolo' ? 'protocolo'
    : rawTipo === 'aprovacao_conteudo' ? 'aprovacao_conteudo'
    : rawTipo === 'alerta' ? 'alerta'
    : rawTipo === 'resposta' ? 'resposta'
    : 'institucional';

  const rawPrio = normalizeTextToken(com?.prioridade || com?.urgencia);
  const prioridade: PhpComunicadoPayload['prioridade'] =
    rawPrio === 'baixa' ? 'baixa'
    : rawPrio === 'alta' ? 'alta'
    : rawPrio === 'urgente' ? 'urgente'
    : 'normal';

  const destinatarios: PhpComunicadoPayload['destinatarios'] = [];

  if (Array.isArray(com?.destinatarios) && com.destinatarios.length > 0) {
    for (const d of com.destinatarios) {
      if (!d || typeof d !== 'object') continue;
      if (d.tipo_destino === 'todos') {
        destinatarios.push({ tipo_destino: 'todos' });
      } else if (d.tipo_destino === 'utilizador' && toPositiveInt(d.utilizador_id)) {
        destinatarios.push({ tipo_destino: 'utilizador', utilizador_id: Number(d.utilizador_id) });
      } else if (d.tipo_destino === 'instituicao' && toPositiveInt(d.instituicao_id)) {
        destinatarios.push({ tipo_destino: 'instituicao', instituicao_id: Number(d.instituicao_id) });
      } else if (d.tipo_destino === 'direcao') {
        const did = toPositiveInt(d.direcao_id) ?? toPositiveInt(findDirectionInCatalog(catalogs?.direcoes || [], d.direcao_id)?.id);
        if (did) destinatarios.push({ tipo_destino: 'direcao', direcao_id: did });
      }
    }
  }

  if (destinatarios.length === 0) {
    const destTipo = normalizeTextToken(com?.destinatarioTipo || com?.tipo_destino);
    const uid = toPositiveInt(com?.destinatarioUtilizadorId ?? com?.utilizador_id);
    const instId = toPositiveInt(com?.destinatarioInstituicaoId ?? com?.instituicao_id);
    const dirIdDirect = toPositiveInt(com?.destinatarioDirecaoId ?? com?.direcaoDestinoId ?? com?.direcao_id);

    if (destTipo === 'todos' || normalizeTextToken(com?.direcaoDestinoId) === 'todas') {
      destinatarios.push({ tipo_destino: 'todos' });
    } else if (uid !== null) {
      destinatarios.push({ tipo_destino: 'utilizador', utilizador_id: uid });
    } else if (instId !== null) {
      destinatarios.push({ tipo_destino: 'instituicao', instituicao_id: instId });
    } else if (dirIdDirect !== null) {
      destinatarios.push({ tipo_destino: 'direcao', direcao_id: dirIdDirect });
    } else {
      const dirMatch = findDirectionInCatalog(
        catalogs?.direcoes || [],
        com?.direcaoDestinoId || com?.direcaoDestinoNome || com?.destinatarioCodigo || com?.destinatarioNome
      );
      if (dirMatch) {
        destinatarios.push({ tipo_destino: 'direcao', direcao_id: Number(dirMatch.id) });
      } else if (destTipo === 'administracao' || destTipo === 'atendente') {
        destinatarios.push({ tipo_destino: 'todos' });
      }
    }
  }

  if (destinatarios.length === 0) {
    return {
      ok: false,
      errorMessage: 'Destinatário inválido ou não mapeado para ID numérico no MySQL (direcao_id / utilizador_id / instituicao_id / todos).'
    };
  }

  return {
    ok: true,
    payload: {
      assunto,
      mensagem,
      canal,
      tipo_comunicado,
      prioridade,
      protocolo_relacionado_id: toPositiveInt(com?.protocolo_relacionado_id ?? com?.protocoloId),
      destinatarios
    }
  };
}

export function mapComunicadoFromPhp(row: any) {
  const meuEstadoLeitura = row?.meu_estado_leitura || row?.estado_leitura || null;
  const lido = meuEstadoLeitura ? meuEstadoLeitura === 'lido' : Boolean(row?.lido);
  return {
    id: String(row.id),
    assunto: row.assunto || '',
    mensagem: row.mensagem || '',
    canal: row.canal === 'sms_interna' ? 'sms' : (row.canal || 'interno'),
    tipoComunicado: row.tipo_comunicado || row.tipoComunicado || 'institucional',
    urgencia: row.prioridade || row.urgencia || 'normal',
    status: row.estado || 'enviado',
    remetenteId: row.remetente_utilizador_id ? String(row.remetente_utilizador_id) : undefined,
    remetenteNome: row.remetente_nome || 'Administração Municipal',
    direcaoOrigemId: row.remetente_direcao_id ? String(row.remetente_direcao_id) : undefined,
    instituicaoOrigemId: row.remetente_instituicao_id ? String(row.remetente_instituicao_id) : undefined,
    protocoloOriginal: row.protocolo_relacionado_id ? String(row.protocolo_relacionado_id) : undefined,
    dataEnvio: row.criado_em || row.dataEnvio || '',
    destinatariosResumo: Array.isArray(row.destinatarios) ? row.destinatarios : undefined,
    meuDestinatarioId: toPositiveInt(row.meu_destinatario_id),
    meuEstadoLeitura,
    lido
  };
}

export function mapNewsFromPhp(n: any) {
  const estado = n?.estado || 'publicado';
  return {
    id: String(n.id),
    titulo: n.titulo || n.title || '',
    title: n.titulo || n.title || '',
    resumo: n.resumo || n.summary || '',
    summary: n.resumo || n.summary || '',
    conteudo: n.conteudo || n.content || '',
    content: n.conteudo || n.content || '',
    categoria: n.categoria || n.category || 'Geral',
    category: n.categoria || n.category || 'Geral',
    imagem: normalizePortalImageUrl(n.imagem_url || n.imagem || ''),
    image: normalizePortalImageUrl(n.imagem_url || n.imagem || ''),
    imageUrl: normalizePortalImageUrl(n.imagem_url || n.imagem || ''),
    imagem_capa_doc_id: toPositiveInt(n.imagem_capa_doc_id),
    imagem_uuid: n.imagem_uuid || undefined,
    data_publicacao: n.data_publicacao || n.criado_em || '',
    date: n.data_publicacao || n.criado_em || '',
    autor: n.autor_nome || n.autor || 'Gabinete de Comunicação Social',
    author: n.autor_nome || n.autor || 'Gabinete de Comunicação Social',
    destaque: n.destaque ? 1 : 0,
    featured: Boolean(n.destaque),
    estado,
    status: estado === 'publicado' ? 'Publicado' : estado === 'em_revisao' ? 'Em Revisão' : estado === 'arquivado' ? 'Arquivado' : 'Rascunho',
    views: Number(n.visualizacoes ?? n.views ?? 0)
  };
}

export function buildNewsPhpPayload(noticia: any) {
  const rawEstado = normalizeTextToken(noticia?.estado || noticia?.status);
  const estado =
    rawEstado === 'publicado' || rawEstado === 'aprovado' ? 'publicado'
    : rawEstado === 'em_revisao' ? 'em_revisao'
    : rawEstado === 'arquivado' ? 'arquivado'
    : rawEstado === 'rascunho' ? 'rascunho'
    : 'publicado';

  return {
    ...(toPositiveInt(noticia?.id) ? { id: Number(noticia.id) } : {}),
    titulo: (noticia?.titulo || noticia?.title || '').toString().trim(),
    resumo: (noticia?.resumo || noticia?.summary || '').toString().trim(),
    conteudo: (noticia?.conteudo || noticia?.content || '').toString().trim(),
    categoria: (noticia?.categoria || noticia?.category || 'Geral').toString().trim(),
    destaque: Boolean(noticia?.destaque || noticia?.featured),
    estado,
    imagem_capa_doc_id: toPositiveInt(noticia?.imagem_capa_doc_id ?? noticia?.imagem_doc_id ?? noticia?.docId)
  };
}

export function normalizeEventDateToSql(rawDate?: string | null): string {
  const trimmed = (rawDate || '').toString().trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const brMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
  }
  const isoPrefix = trimmed.match(/^(\d{4}-\d{2}-\d{2})T/);
  if (isoPrefix) return isoPrefix[1];
  return trimmed;
}

export function buildEventPhpPayload(dados: any) {
  const rawEstado = normalizeTextToken(dados?.estado || dados?.status);
  const estado =
    rawEstado === 'publicado' ? 'publicado'
    : rawEstado === 'em_revisao' ? 'em_revisao'
    : rawEstado === 'cancelado' ? 'cancelado'
    : rawEstado === 'arquivado' ? 'arquivado'
    : rawEstado === 'rascunho' ? 'rascunho'
    : 'em_revisao';

  return {
    ...(toPositiveInt(dados?.id) ? { id: Number(dados.id) } : {}),
    titulo: (dados?.titulo || '').toString().trim(),
    descricao: (dados?.descricao || '').toString().trim(),
    categoria: (dados?.categoria || 'Institucional').toString().trim(),
    data_evento: normalizeEventDateToSql(dados?.data_evento || dados?.data),
    hora_evento: (dados?.hora_evento || dados?.hora || '').toString().trim() || null,
    local_evento: (dados?.local_evento || dados?.local || '').toString().trim(),
    estado,
    imagem_doc_id: toPositiveInt(dados?.imagem_doc_id ?? dados?.docId),
    nota_devolucao: dados?.nota_devolucao || dados?.notaDevolucao || undefined
  };
}

export function mapEventFromPhp(row: any) {
  const estado = row?.estado || 'em_revisao';
  const statusUi =
    estado === 'publicado' ? 'Publicado'
    : estado === 'em_revisao' ? 'Em Revisão'
    : estado === 'cancelado' ? 'Cancelado'
    : 'Rascunho';

  return {
    id: String(row.id),
    titulo: row.titulo || '',
    descricao: row.descricao || '',
    categoria: row.categoria || 'Institucional',
    data: row.data_evento || row.data || '',
    hora: row.hora_evento || row.hora || '',
    local: row.local_evento || row.local || '',
    imagem: normalizePortalImageUrl(row.imagem_url || row.imagem || ''),
    imagem_doc_id: toPositiveInt(row.imagem_doc_id),
    direcaoOrigemId: row.direcao_origem_id ? String(row.direcao_origem_id) : undefined,
    notaDevolucao: row.nota_devolucao || undefined,
    status: statusUi,
    criadoEm: row.criado_em || ''
  };
}

export function buildProtocolCreatePayload(dados: any, catalogs?: Pick<PhpCatalogs, 'direcoes'>) {
  const direcaoId = toPositiveInt(dados?.direcao_atual_id ?? dados?.direcaoDestinoId)
    ?? toPositiveInt(findDirectionInCatalog(catalogs?.direcoes || [], dados?.direcaoDestinoId || dados?.setorResponsavel)?.id);

  const rawPriority = normalizeTextToken(dados?.prioridade);
  const prioridade =
    rawPriority === 'baixa' ? 'baixa'
    : rawPriority === 'alta' ? 'alta'
    : rawPriority === 'urgente' ? 'urgente'
    : 'normal';

  return {
    tipo_servico: dados?.tipo_servico || dados?.tipo_pedido || dados?.tipoPedido || 'Pedido de Informação',
    categoria_assunto: dados?.categoria_assunto || dados?.categoria || 'Geral',
    assunto: (dados?.assunto || '').toString().trim(),
    descricao: (dados?.descricao || dados?.mensagem || '').toString().trim(),
    requerente_nome: (dados?.requerente_nome || dados?.cidadao_nome || dados?.cidadaoNome || '').toString().trim(),
    requerente_bi_nif: dados?.requerente_bi_nif || dados?.bi || null,
    requerente_telefone: dados?.requerente_telefone || dados?.cidadao_telefone || dados?.cidadaoTelefone || null,
    requerente_email: dados?.requerente_email || dados?.cidadao_email || dados?.cidadaoEmail || null,
    prioridade,
    canal_origem: dados?.canal_origem || dados?.canalOrigem || 'portal_publico',
    conselho_alvo: dados?.conselho_alvo || dados?.conselhoAlvo || null,
    direcao_atual_id: direcaoId
  };
}

export function buildProtocolEditPayload(
  dados: any,
  statusMapToPhp: Record<string, string>,
  catalogs?: Pick<PhpCatalogs, 'direcoes'>
) {
  const rawStatus = dados?.status || dados?.estado;
  const estadoPhp = rawStatus
    ? (statusMapToPhp[rawStatus.toLowerCase()] || normalizeTextToken(rawStatus))
    : undefined;

  const direcaoDestinoId = toPositiveInt(dados?.direcao_destino_id ?? dados?.direcaoDestinoId)
    ?? toPositiveInt(findDirectionInCatalog(catalogs?.direcoes || [], dados?.direcaoDestinoId)?.id);

  return {
    id: toPositiveInt(dados?.id) ?? undefined,
    numero_protocolo: !toPositiveInt(dados?.id) ? (dados?.numero_protocolo || dados?.protocolo) : undefined,
    estado: estadoPhp,
    direcao_destino_id: direcaoDestinoId ?? undefined,
    resposta_final: dados?.resposta_admin || dados?.respostaOficial || undefined,
    nota: dados?.nota || dados?.resposta_admin || dados?.respostaOficial || undefined,
    visivel_cidadao: dados?.visivel_cidadao !== undefined ? Boolean(dados.visivel_cidadao) : true
  };
}

export function normalizePortalImageUrl(rawUrl?: string | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const limpa = rawUrl.trim();
  if (!limpa || limpa.startsWith('blob:')) return '';
  if (limpa.startsWith('data:image/')) return limpa;

  if (limpa.startsWith('https://cacuaco.gt.tc/') || limpa.startsWith('http://cacuaco.gt.tc/')) {
    const pathPart = limpa.replace(/^https?:\/\/cacuaco\.gt\.tc\//i, '').replace(/^\/+/, '');
    return pathPart ? `/${pathPart}` : '';
  }

  if (limpa.startsWith('http://') || limpa.startsWith('https://')) {
    try {
      if (typeof window !== 'undefined') {
        const parsed = new URL(limpa);
        if (parsed.origin === window.location.origin) {
          return `${parsed.pathname}${parsed.search}`;
        }
      }
    } catch {
      return '';
    }
    return '';
  }

  if (limpa.startsWith('/src/assets/images/')) {
    return limpa.replace('/src/assets/images/', '/');
  }
  if (limpa.startsWith('src/assets/images/')) {
    return '/' + limpa.replace('src/assets/images/', '');
  }
  if (limpa.startsWith('uploads/')) {
    return '/' + limpa;
  }
  if (!limpa.startsWith('/') && !limpa.startsWith('.')) {
    return '/' + limpa;
  }
  return limpa;
}
