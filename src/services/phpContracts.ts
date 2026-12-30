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
  const rawPerfil = String(u?.perfil_codigo || u?.perfil || u?.nivel_acesso || u?.nivel || '').trim().toLowerCase();
  const perfil = (
    rawPerfil === 'admin_tecnico' ||
    rawPerfil === 'admin_adjunto' ||
    rawPerfil === 'admin_auxiliar' ||
    rawPerfil === 'administrador_tecnico' ||
    rawPerfil === 'administrador_adjunto' ||
    rawPerfil === 'administrador_auxiliar'
      ? 'admin_auxiliar'
      : rawPerfil
  ) as NivelAcesso;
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

  // 3. distrito_id (suporta aliases kicolo <-> kikolo, vila_sede / cacuaco_sede <-> sede)
  let distritoId = toPositiveInt(dados?.distrito_id);
  if (distritoId === null) {
    const distritoText = dados?.localizacao?.distrito || dados?.distrito || dados?.distrito_nome;
    const distToken = normalizeTextToken(distritoText);
    if (distToken) {
      const distAliases = new Set<string>([distToken]);
      if (distToken === 'kicolo' || distToken === 'kikolo') {
        distAliases.add('kicolo');
        distAliases.add('kikolo');
      }
      if (distToken === 'sede' || distToken === 'vila_sede' || distToken === 'cacuaco_sede') {
        distAliases.add('sede');
        distAliases.add('cacuaco_sede');
      }
      const matchedDist = catalogs.distritos.find(d => {
        const c = normalizeTextToken(d.codigo);
        const n = normalizeTextToken(d.nome);
        return Array.from(distAliases).some(alias =>
          c === alias || n === alias || n.includes(alias)
        );
      });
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

export function buildInstitutionEditPayload(dados: any, catalogs?: PhpCatalogs) {
  const payload: Record<string, any> = {
    id: Number(dados?.id)
  };
  if (dados?.nome !== undefined) payload.nome = String(dados.nome).trim();
  if (dados?.sigla !== undefined) payload.sigla = dados.sigla;
  if (dados?.tipo_gestao !== undefined) {
    payload.tipo_gestao = ['publica', 'comparticipada', 'privada', 'comunitaria'].includes(dados.tipo_gestao)
      ? dados.tipo_gestao
      : 'publica';
  }
  if (catalogs) {
    const resolved = resolveInstitutionCatalogIds(dados, catalogs);
    if (resolved.ids) {
      if (dados?.categoria_id !== undefined || dados?.categoria !== undefined) {
        payload.categoria_id = resolved.ids.categoria_id;
      }
      if (
        dados?.direcao_id !== undefined ||
        dados?.direcaoId !== undefined ||
        dados?.area_setorial !== undefined ||
        dados?.categoria !== undefined ||
        dados?.categoria_id !== undefined
      ) {
        payload.direcao_id = resolved.ids.direcao_id;
      }
      if (dados?.distrito_id !== undefined || dados?.localizacao?.distrito !== undefined || dados?.distrito !== undefined) {
        payload.distrito_id = resolved.ids.distrito_id;
      }
      if (dados?.bairro_id !== undefined || dados?.localizacao?.bairro !== undefined || dados?.bairro !== undefined) {
        payload.bairro_id = resolved.ids.bairro_id;
      }
    }
  } else {
    if (toPositiveInt(dados?.categoria_id)) payload.categoria_id = Number(dados.categoria_id);
    if (toPositiveInt(dados?.direcao_id ?? dados?.direcaoId)) payload.direcao_id = Number(dados.direcao_id ?? dados.direcaoId);
    if (toPositiveInt(dados?.distrito_id)) payload.distrito_id = Number(dados.distrito_id);
    if (dados?.bairro_id !== undefined) payload.bairro_id = toPositiveInt(dados.bairro_id);
  }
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
  if (dados?.foto_fachada_doc_id !== undefined) {
    payload.foto_fachada_doc_id = toPositiveInt(dados.foto_fachada_doc_id);
  }
  if (dados?.foto_director_doc_id !== undefined) {
    payload.foto_director_doc_id = toPositiveInt(dados.foto_director_doc_id);
  }
  if (dados?.detalhes_educacao && typeof dados.detalhes_educacao === 'object') {
    payload.detalhes_educacao = dados.detalhes_educacao;
  }
  if (dados?.detalhes_saude && typeof dados.detalhes_saude === 'object') {
    payload.detalhes_saude = dados.detalhes_saude;
  }
  if (Array.isArray(dados?.documento_vinculos)) {
    payload.documento_vinculos = dados.documento_vinculos;
  }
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
  const fotoFachadaUrl = normalizePortalImageUrl(i?.foto_url || i?.fotoUrl || '');
  const fotoDirectorUrl = normalizePortalImageUrl(i?.foto_director_url || i?.fotoDirectorUrl || '');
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
    director: directorNome ? { nome: directorNome, cargo: directorCargo, ...(fotoDirectorUrl ? { fotoUrl: fotoDirectorUrl } : {}) } : i.director,
    coordenadores: Array.isArray(i.coordenadores) && i.coordenadores.length > 0
      ? i.coordenadores
      : (directorNome || i.coordenador_ativo_nome
          ? [{ nome: i.coordenador_ativo_nome || directorNome, cargo: directorCargo, estado: 'Em Exercício de Funções' }]
          : []),
    cursos_ou_servicos: Array.isArray(i.cursos_ou_servicos) ? i.cursos_ou_servicos : [],
    infraestruturas: Array.isArray(i.infraestruturas) ? i.infraestruturas : [],
    detalhes_educacao: i.detalhes_educacao || undefined,
    detalhes_saude: i.detalhes_saude || undefined,
    foto_fachada_doc_id: toPositiveInt(i.foto_fachada_doc_id),
    foto_director_doc_id: toPositiveInt(i.foto_director_doc_id),
    foto_url: fotoFachadaUrl,
    foto_director_url: fotoDirectorUrl,
    estatisticas: i.estatisticas || {
      utentes_alunos_qtd: Number(i?.detalhes_educacao?.total_alunos ?? i?.detalhes_saude?.capacidade_diaria ?? 0),
      funcionarios_qtd: Number(i?.detalhes_educacao?.total_professores ?? ((i?.detalhes_saude?.total_medicos ?? 0) + (i?.detalhes_saude?.total_enfermeiros ?? 0))),
      salas_ou_leitos_qtd: Number(i?.detalhes_educacao?.total_salas ?? i?.detalhes_saude?.total_camas ?? 0)
    },
    contactos: {
      telefone: i.telefone || '',
      email: i.email || '',
      horario_atendimento: i.horario_funcionamento || i.horario_atendimento || ''
    },
    imagens: Array.isArray(i.imagens) ? i.imagens : (fotoFachadaUrl ? [fotoFachadaUrl] : []),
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

export function buildProtocolForwardPayload(dados: any, catalogs?: Pick<PhpCatalogs, 'direcoes'>) {
  const rawDestino = dados?.direcao_destino_id ?? dados?.destinoId ?? dados?.direcaoDestinoId ?? dados?.destinoNome;
  const direcaoDestinoId = toPositiveInt(rawDestino)
    ?? toPositiveInt(findDirectionInCatalog(catalogs?.direcoes || [], rawDestino)?.id)
    ?? toPositiveInt(findDirectionInCatalog(catalogs?.direcoes || [], dados?.destinoNome)?.id);

  const rawPriority = normalizeTextToken(dados?.prioridade || dados?.urgencia);
  const prioridade =
    rawPriority === 'baixa' ? 'baixa'
    : rawPriority === 'alta' ? 'alta'
    : rawPriority === 'urgente' ? 'urgente'
    : 'normal';

  const idNum = toPositiveInt(dados?.protocoloId ?? dados?.id);
  const numero = (dados?.protocoloCodigo || dados?.numero_protocolo || dados?.protocolo || (!idNum ? String(dados?.protocoloId || '') : '')).toString().trim();

  return {
    ...(idNum ? { id: idNum } : {}),
    ...(numero ? { numero_protocolo: numero } : {}),
    direcao_destino_id: direcaoDestinoId,
    estado_destino: normalizeTextToken(dados?.destinoId) === 'secretaria_geral' ? 'encaminhado_secretaria_geral' : 'encaminhado',
    observacao: (dados?.observacao || dados?.nota || '').toString().trim(),
    prioridade,
    visivel_cidadao: dados?.visivel_cidadao !== undefined ? Boolean(dados.visivel_cidadao) : true
  };
}

export function mapCarrosselSlideFromPhp(row: any) {
  return {
    id: String(row.id),
    image: normalizePortalImageUrl(row.imagem_url || row.image || ''),
    imagem_doc_id: toPositiveInt(row.imagem_doc_id),
    tag: row.etiqueta || row.tag || 'Administração Municipal',
    title: row.titulo || row.title || '',
    subtitle: row.subtitulo || row.subtitle || '',
    foco: row.foco_enquadramento || row.foco || 'object-[center_20%]',
    link_destino: row.link_destino || undefined,
    ordem: Number(row.ordem ?? 0),
    ativo: row.ativo !== undefined ? Boolean(row.ativo) : true,
    dataAtualizacao: row.atualizado_em || row.dataAtualizacao || ''
  };
}

export function buildCarrosselSlidePhpPayload(slide: any) {
  return {
    ...(toPositiveInt(slide?.id) ? { id: Number(slide.id) } : {}),
    etiqueta: (slide?.etiqueta ?? slide?.tag ?? 'Administração Municipal').toString().trim(),
    titulo: (slide?.titulo ?? slide?.title ?? '').toString().trim(),
    subtitulo: (slide?.subtitulo ?? slide?.subtitle ?? '').toString().trim(),
    foco_enquadramento: (slide?.foco_enquadramento ?? slide?.foco ?? 'object-[center_20%]').toString().trim(),
    imagem_doc_id: toPositiveInt(slide?.imagem_doc_id ?? slide?.docId),
    link_destino: slide?.link_destino ? String(slide.link_destino).trim() : null,
    ordem: Math.max(0, Number(slide?.ordem ?? 0)),
    ativo: slide?.ativo !== false
  };
}

export function mapGaleriaItemFromPhp(row: any) {
  const estadoRaw = normalizeTextToken(row?.estado);
  const status =
    estadoRaw === 'publicado' ? 'Publicado'
    : estadoRaw === 'pendente_revisao' ? 'Pendente_Revisao'
    : 'Pendente_Revisao';
  return {
    id: String(row.id),
    titulo: row.titulo || '',
    categoria: row.categoria || 'Geral',
    origem: row.origem_texto || row.origem || 'Galeria Municipal Central',
    fotoUrl: normalizePortalImageUrl(row.imagem_url || row.fotoUrl || ''),
    imagem_doc_id: toPositiveInt(row.imagem_doc_id),
    data: row.data_registo || row.data || '',
    isDirectUpload: true,
    status,
    origemDirecaoId: row.direcao_origem_id ? String(row.direcao_origem_id) : 'geral'
  };
}

export function buildGaleriaItemPhpPayload(item: any) {
  const rawEstado = normalizeTextToken(item?.estado ?? item?.status);
  const estado =
    rawEstado === 'publicado' ? 'publicado'
    : rawEstado === 'rejeitado' ? 'rejeitado'
    : rawEstado === 'arquivado' ? 'arquivado'
    : 'pendente_revisao';

  return {
    ...(toPositiveInt(item?.id) ? { id: Number(item.id) } : {}),
    titulo: (item?.titulo || '').toString().trim(),
    categoria: (item?.categoria || 'Geral').toString().trim(),
    origem_texto: (item?.origem_texto ?? item?.origem ?? 'Galeria Municipal Central').toString().trim(),
    imagem_doc_id: toPositiveInt(item?.imagem_doc_id ?? item?.docId),
    direcao_origem_id: toPositiveInt(item?.direcao_origem_id ?? item?.origemDirecaoId),
    data_registo: normalizeEventDateToSql(item?.data_registo || item?.data) || new Date().toISOString().slice(0, 10),
    estado
  };
}

export function mapFaqFromPhp(row: any) {
  return {
    id: String(row.id),
    question: row.pergunta || row.question || '',
    answer: row.resposta || row.answer || '',
    category: row.categoria || row.category || 'Geral',
    direcao_id: toPositiveInt(row.direcao_id),
    ordem: Number(row.ordem ?? 0),
    status: (normalizeTextToken(row.estado) === 'rascunho' ? 'Rascunho' : 'Publicado') as 'Publicado' | 'Rascunho'
  };
}

export function buildFaqPhpPayload(faq: any) {
  const estadoRaw = normalizeTextToken(faq?.estado ?? faq?.status);
  return {
    ...(toPositiveInt(faq?.id) ? { id: Number(faq.id) } : {}),
    pergunta: (faq?.pergunta ?? faq?.question ?? '').toString().trim(),
    resposta: (faq?.resposta ?? faq?.answer ?? '').toString().trim(),
    categoria: (faq?.categoria ?? faq?.category ?? 'Geral').toString().trim(),
    direcao_id: toPositiveInt(faq?.direcao_id),
    ordem: Math.max(0, Number(faq?.ordem ?? 0)),
    estado: estadoRaw === 'rascunho' ? 'rascunho' : 'publicado'
  };
}

let cachedPhpEstatisticas: Record<string, any> | null = null;

export function setCachedPhpEstatisticas(stats: Record<string, any> | null): void {
  cachedPhpEstatisticas = stats && typeof stats === 'object' ? stats : null;
}

export function getCachedPhpEstatisticas(): Record<string, any> | null {
  return cachedPhpEstatisticas;
}

export function mapPhpEstatisticasToCards(
  stats: Record<string, any> | null | undefined,
  labels?: {
    labelEscolas?: string;
    labelHospitais?: string;
    labelMercados?: string;
    labelServicos?: string;
    labelProjetos?: string;
  }
) {
  const s = stats || {};
  return [
    {
      count: String(Number(s.total_escolas ?? 0)),
      label: labels?.labelEscolas || 'Escolas Catalogadas',
      iconName: 'GraduationCap'
    },
    {
      count: String(Number(s.total_saude ?? 0)),
      label: labels?.labelHospitais || 'Unidades de Saúde',
      iconName: 'HeartPulse'
    },
    {
      count: String(Number(s.total_cadastramentos ?? 0)),
      label: labels?.labelMercados || 'Mercados & Comércio',
      iconName: 'Store'
    },
    {
      count: String(Number(s.total_protocolos ?? 0)),
      label: labels?.labelServicos || 'Protocolos Ativos',
      iconName: 'FileCheck'
    },
    {
      count: String(Number(s.total_instituicoes ?? 0)),
      label: labels?.labelProjetos || 'Instituições Ativas',
      iconName: 'Hammer'
    }
  ];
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

// ============================================================================
// CONTRATOS DOS MÓDULOS SETORIAIS (FASE 3: PROGRAMAS, OPERAÇÕES, AVISOS,
// CONSELHOS, INDICADORES, LINKS DE SERVIÇOS DIGITAIS E AUDITORIA)
// ============================================================================

const DIRECAO_ALIAS_MAP: Record<string, string[]> = {
  dme: ['educacao', 'dme', 'dmed'],
  dms: ['saude', 'dms'],
  dmttm: ['transportes', 'transporte', 'dmttm'],
  dmiuh: ['infraestruturas', 'obras', 'urbanismo', 'dmiuh'],
  dmagrs: ['ambiente', 'saneamento', 'dmagrs'],
  dmea: ['energia', 'aguas', 'energia_aguas', 'dmea'],
  dmpdei: ['promocao', 'comercio', 'economia', 'dmpdei'],
  dmapp: ['agricultura', 'pescas', 'pecuaria', 'dmapp'],
  dmf: ['fiscalizacao', 'seguranca', 'dmf'],
  dmasctjd: ['social', 'acao_social', 'cultura', 'juventude', 'dmasctjd']
};

export function resolveCatalogDirecaoId(
  catalogs: PhpCatalogs | undefined,
  raw?: string | number | null
): number | null {
  const direct = toPositiveInt(raw);
  if (direct !== null) return direct;
  if (!catalogs || !Array.isArray(catalogs.direcoes) || catalogs.direcoes.length === 0) {
    return null;
  }
  const token = normalizeTextToken(raw);
  if (!token) return null;

  // 1. Correspondência exata por código, slug ou nome
  for (const d of catalogs.direcoes) {
    const dId = toPositiveInt(d.id);
    if (dId === null) continue;
    if (
      normalizeTextToken(d.codigo) === token ||
      normalizeTextToken(d.slug) === token ||
      normalizeTextToken(d.nome) === token
    ) {
      return dId;
    }
  }

  // 2. Correspondência por aliases setoriais
  const aliasGroup = Object.entries(DIRECAO_ALIAS_MAP).find(
    ([sigla, list]) => sigla === token || list.includes(token)
  );
  const candidates = aliasGroup ? [aliasGroup[0], ...aliasGroup[1]] : [token];

  for (const d of catalogs.direcoes) {
    const dId = toPositiveInt(d.id);
    if (dId === null) continue;
    const cod = normalizeTextToken(d.codigo);
    const slug = normalizeTextToken(d.slug);
    const nome = normalizeTextToken(d.nome);
    if (candidates.some((c) => cod === c || slug === c || nome.includes(c) || c.includes(cod))) {
      return dId;
    }
  }

  return null;
}

export function resolveCatalogDistritoId(
  catalogs: PhpCatalogs | undefined,
  raw?: string | number | null
): number | null {
  const direct = toPositiveInt(raw);
  if (direct !== null) return direct;
  if (!catalogs || !Array.isArray(catalogs.distritos) || catalogs.distritos.length === 0) {
    return null;
  }
  const token = normalizeTextToken(raw);
  if (!token) return null;

  for (const dt of catalogs.distritos) {
    const dtId = toPositiveInt(dt.id);
    if (dtId === null) continue;
    const cod = normalizeTextToken(dt.codigo);
    const nome = normalizeTextToken(dt.nome);
    if (cod === token || nome === token || nome.includes(token) || token.includes(nome)) {
      return dtId;
    }
  }
  return null;
}

export function inferTipoOperacaoFromDirecao(rawDirId?: string | number | null): string {
  const token = normalizeTextToken(rawDirId);
  if (token.includes('fisc') || token === 'dmf') return 'fiscalizacao';
  if (token.includes('agri') || token.includes('pesc') || token === 'dmapp') return 'apoio_agricola';
  if (token.includes('social') || token.includes('cult') || token === 'dmasctjd') return 'atividade_social';
  if (token.includes('obra') || token.includes('infra') || token === 'dmiuh') return 'projeto_obra';
  if (token.includes('energ') || token.includes('agua') || token === 'dmea') return 'manutencao_energia_agua';
  if (token.includes('amb') || token.includes('sane') || token === 'dmagrs') return 'acao_ambiental';
  return 'outra';
}

function normalizeDateIso(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const ptMatch = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (ptMatch) return `${ptMatch[3]}-${ptMatch[2]}-${ptMatch[1]}`;
  return undefined;
}

function formatIsoToPtDate(raw?: string | null): string {
  if (!raw) return '';
  const s = String(raw).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return s;
}

function parseOrcamentoKz(raw?: string | number | null): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const cleaned = String(raw).replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function mapProgramaFromPhp(row: any): {
  id: string;
  nome: string;
  descricao: string;
  responsavel: string;
  estado: 'Planeamento' | 'Em Execução' | 'Concluído' | 'Suspenso';
  dataInicio: string;
  dataFimEstimada: string;
  percentualExecucao: number;
  orcamentoKz?: string;
  visibilidade: 'publico' | 'interno' | 'operacional';
  direcaoId?: string;
} {
  const estMap: Record<string, 'Planeamento' | 'Em Execução' | 'Concluído' | 'Suspenso'> = {
    planeado: 'Planeamento',
    ativo: 'Em Execução',
    concluido: 'Concluído',
    suspenso: 'Suspenso'
  };
  const pctMap: Record<string, number> = {
    planeado: 10,
    ativo: 50,
    concluido: 100,
    suspenso: 25
  };
  const estRaw = normalizeTextToken(row?.estado || 'ativo');
  const visRaw = normalizeTextToken(row?.visibilidade || 'publico');
  const vis: 'publico' | 'interno' | 'operacional' =
    visRaw === 'restrito' ? 'operacional' : visRaw === 'interno' ? 'interno' : 'publico';
  const orcNum = row?.orcamento_kz !== null && row?.orcamento_kz !== undefined ? Number(row.orcamento_kz) : null;

  return {
    id: String(row?.id ?? row?.codigo_legado ?? ''),
    nome: String(row?.titulo || row?.nome || 'Programa Setorial'),
    descricao: String(row?.descricao || ''),
    responsavel: String(row?.responsavel_nome || row?.direcao_nome || 'Direção Municipal'),
    estado: estMap[estRaw] || 'Em Execução',
    dataInicio: String(row?.data_inicio || '').slice(0, 10) || '',
    dataFimEstimada: String(row?.data_fim || '').slice(0, 10) || '',
    percentualExecucao: Number.isFinite(Number(row?.percentual_execucao))
      ? Number(row.percentual_execucao)
      : (pctMap[estRaw] ?? 50),
    orcamentoKz: orcNum !== null && Number.isFinite(orcNum)
      ? `${orcNum.toLocaleString('pt-PT')} Kz`
      : undefined,
    visibilidade: vis,
    direcaoId: row?.direcao_id !== undefined && row?.direcao_id !== null ? String(row.direcao_id) : undefined
  };
}

export function buildProgramaPhpPayload(
  proj: any,
  direcaoId: number | null,
  distritoId?: number | null
): Record<string, any> {
  const estToken = normalizeTextToken(proj?.estado || 'ativo');
  let estado = 'ativo';
  if (estToken.includes('plane')) estado = 'planeado';
  else if (estToken.includes('conclu')) estado = 'concluido';
  else if (estToken.includes('suspen')) estado = 'suspenso';

  const visToken = normalizeTextToken(proj?.visibilidade || 'publico');
  const visibilidade =
    visToken === 'operacional' ? 'restrito' : visToken === 'interno' ? 'interno' : 'publico';

  const numericId = toPositiveInt(proj?.id);

  return {
    ...(numericId ? { id: numericId } : {}),
    codigo_legado: !numericId && proj?.id ? String(proj.id) : undefined,
    direcao_id: direcaoId ?? undefined,
    area_tematica: String(proj?.area_tematica || proj?.categoria || 'geral'),
    titulo: String(proj?.nome || proj?.titulo || '').trim(),
    descricao: String(proj?.descricao || '').trim(),
    publico_alvo: proj?.publico_alvo || undefined,
    orcamento_kz: parseOrcamentoKz(proj?.orcamentoKz ?? proj?.orcamento_kz) ?? undefined,
    beneficiarios_previstos: proj?.beneficiarios_previstos ? Number(proj.beneficiarios_previstos) : undefined,
    distrito_id: distritoId ?? undefined,
    data_inicio: normalizeDateIso(proj?.dataInicio ?? proj?.data_inicio),
    data_fim: normalizeDateIso(proj?.dataFimEstimada ?? proj?.data_fim),
    estado,
    visibilidade
  };
}

export function mapOperacaoFromPhp(row: any): {
  id: string;
  titulo: string;
  descricao: string;
  localOuInstituicao: string;
  prioridade: 'Baixa' | 'Média' | 'Alta' | 'Urgente';
  estado: 'Pendente' | 'Em Análise' | 'Em Execução' | 'Resolvido';
  dataRegisto: string;
  responsavel?: string;
  visibilidade: 'publico' | 'interno' | 'operacional';
  tipoOperacao?: string;
  progressoPct?: number;
  direcaoId?: string;
} {
  const estMap: Record<string, 'Pendente' | 'Em Análise' | 'Em Execução' | 'Resolvido'> = {
    agendada: 'Pendente',
    em_curso: 'Em Execução',
    concluida: 'Resolvido',
    cancelada: 'Em Análise'
  };
  const estRaw = normalizeTextToken(row?.estado || 'agendada');
  const visRaw = normalizeTextToken(row?.visibilidade || 'interno');
  const vis: 'publico' | 'interno' | 'operacional' =
    visRaw === 'restrito' ? 'operacional' : visRaw === 'publico' ? 'publico' : 'interno';
  const loc = [row?.distrito_nome, row?.bairro_nome, row?.local_detalhe].filter(Boolean).join(' — ');

  return {
    id: String(row?.id ?? row?.codigo_legado ?? ''),
    titulo: String(row?.titulo || 'Operação Setorial'),
    descricao: String(row?.descricao || row?.resultado || ''),
    localOuInstituicao: loc || 'Município de Cacuaco',
    prioridade: 'Média',
    estado: estMap[estRaw] || 'Pendente',
    dataRegisto: String(row?.data_inicio || row?.criado_em || '').slice(0, 10),
    responsavel: row?.responsavel_nome || row?.direcao_nome || undefined,
    visibilidade: vis,
    tipoOperacao: row?.tipo_operacao || undefined,
    progressoPct: Number.isFinite(Number(row?.progresso_pct)) ? Number(row.progresso_pct) : 0,
    direcaoId: row?.direcao_id !== undefined && row?.direcao_id !== null ? String(row.direcao_id) : undefined
  };
}

export function buildOperacaoPhpPayload(
  ocorr: any,
  direcaoId: number | null,
  extra?: { tipoOperacao?: string; distritoId?: number | null; bairroId?: number | null }
): Record<string, any> {
  const estToken = normalizeTextToken(ocorr?.estado || 'agendada');
  let estado = 'agendada';
  if (estToken.includes('curso') || estToken.includes('execu')) estado = 'em_curso';
  else if (estToken.includes('conclu') || estToken.includes('resolv')) estado = 'concluida';
  else if (estToken.includes('cancel')) estado = 'cancelada';

  const visToken = normalizeTextToken(ocorr?.visibilidade || 'interno');
  const visibilidade =
    visToken === 'operacional' ? 'restrito' : visToken === 'publico' ? 'publico' : 'interno';

  const numericId = toPositiveInt(ocorr?.id);
  const tipo = extra?.tipoOperacao || ocorr?.tipo_operacao || inferTipoOperacaoFromDirecao(direcaoId);

  return {
    ...(numericId ? { id: numericId } : {}),
    codigo_legado: !numericId && ocorr?.id ? String(ocorr.id) : undefined,
    direcao_id: direcaoId ?? undefined,
    tipo_operacao: tipo,
    titulo: String(ocorr?.titulo || '').trim(),
    descricao: String(ocorr?.descricao || '').trim(),
    distrito_id: extra?.distritoId ?? undefined,
    bairro_id: extra?.bairroId ?? undefined,
    local_detalhe: String(ocorr?.localOuInstituicao || ocorr?.local_detalhe || '').trim() || undefined,
    data_inicio: normalizeDateIso(ocorr?.dataRegisto ?? ocorr?.data_inicio),
    progresso_pct: Number.isFinite(Number(ocorr?.progresso_pct))
      ? Math.max(0, Math.min(100, Number(ocorr.progresso_pct)))
      : (estado === 'concluida' ? 100 : estado === 'em_curso' ? 50 : 0),
    resultado: ocorr?.resultado || undefined,
    estado,
    visibilidade
  };
}

export function mapAvisoFromPhp(row: any): {
  id: string;
  direcaoId: string;
  direcaoNome?: string;
  titulo: string;
  conteudo: string;
  prioridade: 'normal' | 'alta' | 'urgente';
  estado: 'rascunho' | 'publicado' | 'expirado';
  visibilidade: 'publico' | 'interno';
  publicarEm?: string;
} {
  return {
    id: String(row?.id ?? ''),
    direcaoId: String(row?.direcao_id ?? ''),
    direcaoNome: row?.direcao_nome || undefined,
    titulo: String(row?.titulo || ''),
    conteudo: String(row?.conteudo || ''),
    prioridade: (['normal', 'alta', 'urgente'].includes(row?.prioridade) ? row.prioridade : 'normal'),
    estado: (['rascunho', 'publicado', 'expirado'].includes(row?.estado) ? row.estado : 'rascunho'),
    visibilidade: row?.visibilidade === 'interno' ? 'interno' : 'publico',
    publicarEm: row?.publicar_em || row?.criado_em || undefined
  };
}

export function buildAvisoPhpPayload(aviso: any, direcaoId: number | null): Record<string, any> {
  const numericId = toPositiveInt(aviso?.id);
  return {
    ...(numericId ? { id: numericId } : {}),
    codigo_legado: !numericId && aviso?.id ? String(aviso.id) : undefined,
    direcao_id: direcaoId ?? undefined,
    titulo: String(aviso?.titulo || '').trim(),
    conteudo: String(aviso?.conteudo || '').trim(),
    prioridade: ['normal', 'alta', 'urgente'].includes(aviso?.prioridade) ? aviso.prioridade : 'normal',
    estado: ['rascunho', 'publicado', 'expirado'].includes(aviso?.estado) ? aviso.estado : 'publicado',
    visibilidade: aviso?.visibilidade === 'interno' ? 'interno' : 'publico'
  };
}

export function mapOcorrenciaConselhoFromPhp(row: any): {
  id: string;
  codigo: string;
  data: string;
  hora: string;
  conselhoOrigem: string;
  tipoConselho: 'CMAC' | 'Conselho_Distrital' | 'Comissao_Moradores' | 'Autoridade_Tradicional';
  distrito: string;
  bairro: string;
  assunto: string;
  descricao: string;
  impactoEstimado: string;
  direcaoTutelar: string;
  direcaoSigla: string;
  prioridade: 'Urgente' | 'Alta' | 'Média' | 'Baixa';
  estado: 'Auscultado_Conselho' | 'Deliberado' | 'Encaminhado_Tutela' | 'Em_Intervencao' | 'Resolvido';
  deliberacaoConselho: string;
  despachoAdministrador?: string;
  dataUltimaAtualizacao: string;
  responsavelAcompanhamento: string;
  actaReuniaoNumero?: string;
} {
  const prioMap: Record<string, 'Urgente' | 'Alta' | 'Média' | 'Baixa'> = {
    critica: 'Urgente',
    urgente: 'Urgente',
    alta: 'Alta',
    media: 'Média',
    baixa: 'Baixa'
  };
  const estMap: Record<string, 'Auscultado_Conselho' | 'Deliberado' | 'Encaminhado_Tutela' | 'Em_Intervencao' | 'Resolvido'> = {
    auscultado_conselho: 'Auscultado_Conselho',
    deliberado: 'Deliberado',
    encaminhado_tutela: 'Encaminhado_Tutela',
    em_intervencao: 'Em_Intervencao',
    resolvido: 'Resolvido'
  };
  const conselhoCod = String(row?.conselho_codigo || row?.conselho_sigla || 'CMAC').toUpperCase();
  const tipoConselho: 'CMAC' | 'Conselho_Distrital' | 'Comissao_Moradores' | 'Autoridade_Tradicional' =
    conselhoCod.includes('CMAC') ? 'CMAC'
      : conselhoCod.includes('DIST') || conselhoCod.includes('CACC') ? 'Conselho_Distrital'
        : conselhoCod.includes('AUTOR') ? 'Autoridade_Tradicional'
          : 'Comissao_Moradores';
  const criadoEm = String(row?.criado_em || '');
  const horaMatch = criadoEm.match(/\s(\d{2}:\d{2})/);

  return {
    id: String(row?.id ?? ''),
    codigo: String(row?.codigo_legado || `OC-${conselhoCod}-${row?.id ?? '0'}`),
    data: formatIsoToPtDate(row?.data_auscultacao || criadoEm) || new Date().toLocaleDateString('pt-PT'),
    hora: horaMatch ? horaMatch[1] : '09:00',
    conselhoOrigem: String(row?.conselho_nome || conselhoCod),
    tipoConselho,
    distrito: String(row?.distrito_nome || 'Cacuaco Sede'),
    bairro: String(row?.bairro_nome || 'Sede'),
    assunto: String(row?.titulo || ''),
    descricao: String(row?.descricao || ''),
    impactoEstimado: String(row?.impacto_estimado || 'Comunidade local'),
    direcaoTutelar: String(row?.direcao_tutela_nome || 'Administração Municipal de Cacuaco'),
    direcaoSigla: String(row?.conselho_sigla || 'AMC'),
    prioridade: prioMap[normalizeTextToken(row?.prioridade)] || 'Média',
    estado: estMap[normalizeTextToken(row?.estado)] || 'Auscultado_Conselho',
    deliberacaoConselho: String(row?.parecer_deliberacao || ''),
    despachoAdministrador: row?.parecer_deliberacao || undefined,
    dataUltimaAtualizacao: formatIsoToPtDate(row?.atualizado_em || criadoEm),
    responsavelAcompanhamento: String(row?.responsavel_nome || row?.direcao_tutela_nome || 'Gabinete do Administrador'),
    actaReuniaoNumero: row?.codigo_legado || undefined
  };
}

export function buildOcorrenciaConselhoPhpPayload(
  item: any,
  conselhos: Array<{ id: number | string; codigo?: string; sigla?: string }>,
  catalogs?: PhpCatalogs
): Record<string, any> {
  const numericId = toPositiveInt(item?.id);
  const prioToken = normalizeTextToken(item?.prioridade || 'media');
  const prioridade =
    prioToken === 'urgente' || prioToken === 'critica' ? 'critica'
      : prioToken === 'alta' ? 'alta'
        : prioToken === 'baixa' ? 'baixa'
          : 'media';

  const estToken = normalizeTextToken(item?.estado || 'auscultado_conselho');
  const estado = ['auscultado_conselho', 'deliberado', 'encaminhado_tutela', 'em_intervencao', 'resolvido'].includes(estToken)
    ? estToken
    : 'auscultado_conselho';

  const tipoToken = normalizeTextToken(item?.tipoConselho || 'cmac');
  const matchedConselho = conselhos.find((c) => {
    const cod = normalizeTextToken(c.codigo || c.sigla);
    if (tipoToken === 'cmac') return cod.includes('cmac');
    if (tipoToken.includes('dist')) return cod.includes('cacc') || cod.includes('dist');
    return cod.includes('cmpc') || cod.includes('cmac');
  }) || conselhos[0];

  const direcaoTutelaId = resolveCatalogDirecaoId(catalogs, item?.direcaoSigla || item?.direcaoTutelar);
  const distritoId = resolveCatalogDistritoId(catalogs, item?.distrito);

  return {
    ...(numericId ? { id: numericId } : {}),
    codigo_legado: item?.codigo ? String(item.codigo) : (!numericId && item?.id ? String(item.id) : undefined),
    conselho_id: matchedConselho ? toPositiveInt(matchedConselho.id) ?? undefined : undefined,
    conselho_codigo: matchedConselho?.codigo || (tipoToken === 'cmac' ? 'CMAC' : 'CACC'),
    titulo: String(item?.assunto || item?.titulo || '').trim(),
    descricao: String(item?.descricao || '').trim(),
    prioridade,
    estado,
    direcao_tutela_id: direcaoTutelaId ?? undefined,
    distrito_id: distritoId ?? undefined,
    parecer_deliberacao: String(item?.despachoAdministrador || item?.deliberacaoConselho || '').trim() || undefined,
    data_auscultacao: normalizeDateIso(item?.data)
  };
}

export function mapIndicadorFromPhp(row: any): {
  id: string;
  label: string;
  valor: string | number;
  unidade?: string;
  tipo: 'publico' | 'interno' | 'operacional';
  descricao?: string;
  direcaoId?: string;
  escopo?: string;
} {
  return {
    id: String(row?.chave || row?.id || ''),
    label: String(row?.rotulo || row?.chave || ''),
    valor: row?.valor_base ?? 0,
    unidade: row?.unidade || undefined,
    tipo: row?.visibilidade === 'interno' ? 'interno' : 'publico',
    descricao: row?.periodo_referencia ? `Período: ${row.periodo_referencia}` : undefined,
    direcaoId: row?.direcao_id !== undefined && row?.direcao_id !== null ? String(row.direcao_id) : undefined,
    escopo: row?.escopo || 'direcao'
  };
}

export function buildIndicadorPhpPayload(
  ind: any,
  direcaoId: number | null,
  escopo: 'global_portal' | 'direcao' = 'direcao'
): Record<string, any> {
  const rawKey = String(ind?.chave || ind?.id || 'indicador')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_.-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'indicador';
  const numVal = typeof ind?.valor === 'number'
    ? ind.valor
    : Number(String(ind?.valor ?? '0').replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.'));

  return {
    escopo,
    direcao_id: escopo === 'direcao' ? (direcaoId ?? undefined) : undefined,
    chave: rawKey.slice(0, 80),
    rotulo: String(ind?.label || ind?.rotulo || rawKey).trim().slice(0, 140),
    valor_base: Number.isFinite(numVal) ? numVal : 0,
    unidade: ind?.unidade ? String(ind.unidade).slice(0, 40) : undefined,
    auto_sync: ind?.auto_sync !== undefined ? Boolean(ind.auto_sync) : false,
    periodo_referencia: String(ind?.periodo_referencia || 'atual').slice(0, 20),
    visibilidade: ind?.tipo === 'interno' || ind?.visibilidade === 'interno' ? 'interno' : 'publico',
    ordem: Number.isFinite(Number(ind?.ordem)) ? Math.max(0, Number(ind.ordem)) : 0
  };
}

export interface LinkServicoDigitalItem {
  codigo: string;
  grupo: string;
  titulo: string;
  descricao: string;
  urlDestino: string;
  tipoCartao: 'link_externo' | 'aviso_informativo';
  iconeNome?: string;
  ordem: number;
  ativo: boolean;
}

export function mapLinkServicoFromPhp(row: any): LinkServicoDigitalItem {
  return {
    codigo: String(row?.codigo || ''),
    grupo: String(row?.grupo || 'secretaria_geral'),
    titulo: String(row?.titulo || ''),
    descricao: String(row?.descricao || ''),
    urlDestino: String(row?.url_destino || '#'),
    tipoCartao: row?.tipo_cartao === 'aviso_informativo' ? 'aviso_informativo' : 'link_externo',
    iconeNome: row?.icone_nome || undefined,
    ordem: Number.isFinite(Number(row?.ordem)) ? Number(row.ordem) : 0,
    ativo: row?.ativo === undefined ? true : Boolean(Number(row.ativo))
  };
}

export function buildLinkServicoPhpPayload(
  link: Partial<LinkServicoDigitalItem>,
  direcaoId?: number | null
): Record<string, any> {
  return {
    codigo: String(link.codigo || '').trim(),
    grupo: String(link.grupo || 'secretaria_geral').trim(),
    titulo: String(link.titulo || '').trim(),
    descricao: String(link.descricao || '').trim() || undefined,
    url_destino: String(link.urlDestino || '#').trim(),
    tipo_cartao: link.tipoCartao === 'aviso_informativo' ? 'aviso_informativo' : 'link_externo',
    icone_nome: link.iconeNome || undefined,
    direcao_id: direcaoId ?? undefined,
    ordem: Number.isFinite(Number(link.ordem)) ? Math.max(0, Number(link.ordem)) : 0,
    ativo: link.ativo !== undefined ? Boolean(link.ativo) : true
  };
}

export function mapAuditoriaLogFromPhp(row: any): {
  id: number;
  utilizador: string;
  perfil: string;
  modulo: string;
  acao: string;
  data: string;
  hora: string;
  ip: string;
  estado: 'Sucesso' | 'Alerta' | 'Bloqueado';
  detalhe?: string;
} {
  const criado = String(row?.criado_em || '');
  const horaMatch = criado.match(/\s(\d{2}:\d{2})/);
  const acaoUpper = String(row?.acao || '').toUpperCase();
  const estado: 'Sucesso' | 'Alerta' | 'Bloqueado' =
    acaoUpper.includes('BLOQUE') || acaoUpper.includes('NEGAD') || acaoUpper.includes('FALH')
      ? 'Bloqueado'
      : acaoUpper.includes('ELIMIN') || acaoUpper.includes('ALERT') || acaoUpper.includes('REJEIT')
        ? 'Alerta'
        : 'Sucesso';
  return {
    id: Number(row?.id || 0),
    utilizador: String(row?.utilizador_nome || row?.utilizador_email || 'Sistema'),
    perfil: String(row?.utilizador_email || 'Utilizador Autenticado'),
    modulo: String(row?.modulo || 'sistema'),
    acao: String(row?.resumo || row?.acao || 'Operação registada'),
    data: formatIsoToPtDate(criado) || new Date().toLocaleDateString('pt-PT'),
    hora: horaMatch ? horaMatch[1] : '00:00',
    ip: String(row?.ip_origem || '—'),
    estado,
    detalhe: row?.detalhe_novo
      ? (typeof row.detalhe_novo === 'string' ? row.detalhe_novo : JSON.stringify(row.detalhe_novo))
      : undefined
  };
}

