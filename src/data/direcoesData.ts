import {
  apiListarProgramasPhp,
  apiSalvarProgramaPhp,
  apiEliminarProgramaPhp,
  apiListarOperacoesPhp,
  apiSalvarOperacaoPhp,
  apiEliminarOperacaoPhp,
  apiListarAvisosPhp,
  apiSalvarAvisoPhp,
  apiEliminarAvisoPhp,
  apiListarIndicadoresPhp,
  apiSalvarIndicadorPhp,
  apiListarLinksServicosPhp,
  apiSalvarLinkServicoPhp,
  getPhpCatalogos
} from '../services/apiConfig';
import {
  resolveCatalogDirecaoId,
  resolveCatalogDistritoId,
  mapProgramaFromPhp,
  buildProgramaPhpPayload,
  mapOperacaoFromPhp,
  buildOperacaoPhpPayload,
  mapAvisoFromPhp,
  buildAvisoPhpPayload,
  mapIndicadorFromPhp,
  buildIndicadorPhpPayload,
  mapLinkServicoFromPhp,
  buildLinkServicoPhpPayload,
  type LinkServicoDigitalItem
} from '../services/phpContracts';

/**
 * ============================================================================
 * ESTRUTURA DE DADOS DAS 10 DIREÇÕES MUNICIPAIS DE CACUACO
 * ============================================================================
 * 
 * Regra Geral por Direção:
 * - Informações gerais da Direção (Responsável, Contactos, Missão, Localização)
 * - Instituições / Unidades (quando existirem)
 * - Indicadores (Agregados por Direção)
 * - Atividades / Projetos
 * - Documentos (Ofícios, Editais, Regulamentos, com indicação PÚBLICO / INTERNO)
 * - Ocorrências / Necessidades (Problemas, manutenções, avarias)
 * - Atualizações recentes / Histórico
 * 
 * Separação de Visibilidade:
 * - PÚBLICO: Aparece no portal municipal destinado ao munícipe.
 * - INTERNO: Informações administrativas da Direção.
 * - OPERACIONAL: Utilizados pelos operadores e gestores institucionais.
 */

export type VisibilidadeTipo = 'publico' | 'interno' | 'operacional';

export interface IndicadorItem {
  id: string;
  label: string;
  valor: string | number;
  unidade?: string;
  variacao?: string;
  tipo: VisibilidadeTipo;
  descricao?: string;
}

export interface AtividadeProjeto {
  id: string;
  nome: string;
  descricao: string;
  responsavel: string;
  estado: 'Planeamento' | 'Em Execução' | 'Concluído' | 'Suspenso';
  dataInicio: string;
  dataFimEstimada: string;
  percentualExecucao: number;
  orcamentoKz?: string;
  visibilidade: VisibilidadeTipo;
}

export interface DocumentoDirecaoItem {
  id: string;
  titulo: string;
  categoria: 'Ofício' | 'Despacho' | 'Edital' | 'Regulamento' | 'Relatório' | 'Circular' | 'Formulário';
  autor: string;
  dataEmissao: string;
  estado: 'Rascunho' | 'Em Revisão' | 'Aprovado' | 'Publicado' | 'Arquivado';
  versao: string;
  visibilidade: VisibilidadeTipo;
  caminhoFicheiro?: string;
}

export interface OcorrenciaNecessidadeItem {
  id: string;
  titulo: string;
  descricao: string;
  localOuInstituicao: string;
  prioridade: 'Baixa' | 'Média' | 'Alta' | 'Urgente';
  estado: 'Pendente' | 'Em Análise' | 'Em Execução' | 'Resolvido';
  dataRegisto: string;
  responsavel?: string;
  visibilidade: VisibilidadeTipo;
}

// Interface Detalhada para Unidade Sanitária / Hospital
export interface UnidadeSaudeDetalhada {
  id: string;
  nome: string;
  codigo: string;
  tipo: 'Hospital Municipal' | 'Centro de Saúde de Referência' | 'Posto de Saúde' | 'Centro Materno-Infantil' | 'Clínica Municipal';
  localizacao: {
    distrito: string;
    bairro: string;
    rua: string;
  };
  contactos: {
    telefone: string;
    email: string;
    horario: string;
  };
  responsavel: {
    nome: string;
    cargo: string;
    crm?: string;
  };
  servicos: string[];
  estado: 'Ativa' | 'Em Reforma' | 'Plantão Permanente' | 'Inativa';
  visibilidade: VisibilidadeTipo;
  fotos?: string[];
  infraestrutura: {
    consultorios: number;
    salaTratamento: boolean;
    farmacia: boolean;
    laboratorio: boolean;
    agua: 'Rede Pública' | 'Tanque/Cisterna' | 'Poço Tratado' | '';
    energia: 'Rede ENDE + Gerador' | 'Rede ENDE' | 'Gerador Exclusivo' | '';
    internet: boolean;
    equipamentos: string[];
  };
  indicadoresAgregados: {
    atendimentosMes: number;
    consultasGerais: number;
    urgencias: number;
    vacinacaoMes: number;
    saudeMaternaPartos: number;
    saudeInfantil: number;
  };
  recursos: {
    medicos: number;
    enfermeiros: number;
    tecnicosDiagnostico: number;
    funcionariosApoio: number;
  };
  gestaoInterna: {
    necessidades: string[];
    equipamentosAvariados: string[];
    manutencoesPendentes: string[];
    insumosMedicamentosCriticos: string[];
    relatorios: string[];
  };
  approvalStatus: 'Publicado' | 'Pendente' | 'Em_Revisao';
}

// Interface Detalhada para Escola / Instituto
export interface EscolaDetalhada {
  id: string;
  nome: string;
  codigo: string;
  tipo: 'Pública' | 'Comparticipada' | 'Privada';
  niveisEnsino: string[];
  localizacao: {
    distrito: string;
    bairro: string;
    rua: string;
  };
  contactos: {
    telefone: string;
    email: string;
    horario: string;
  };
  diretor: {
    nome: string;
    cargo: string;
    foto?: string;
  };
  estado: 'Ativa' | 'Em Obras' | 'Inativa';
  visibilidade: VisibilidadeTipo;
  fotos: string[];
  infraestrutura: {
    salas: number;
    laboratorios: number;
    biblioteca: boolean;
    campoDesportivo: boolean;
    sanitarios: boolean;
    agua: 'Rede Pública' | 'Cisterna' | 'Poço' | '';
    energia: 'Rede ENDE' | 'Rede + Gerador' | 'Sem Rede' | '';
    internet: boolean;
    cantina: boolean;
  };
  indicadores: {
    alunos: number;
    professores: number;
    funcionarios: number;
    matriculasAtivas: number;
    vagasDisponiveis: number;
    taxaFrequencia: string;
    taxaAproveitamento: string;
    taxaAbandono: string;
  };
  gestaoInterna: {
    necessidades: string[];
    problemas: string[];
    manutencoes: string[];
    obras: string[];
    equipamentos: string[];
    relatorios: string[];
  };
  approvalStatus: 'Publicado' | 'Pendente' | 'Em_Revisao';
}

// Unidade Genérica para outras direções
export interface UnidadeGenerica {
  id: string;
  nome: string;
  categoria: string;
  distrito: string;
  localizacaoTexto: string;
  responsavel: string;
  contacto: string;
  estado: string;
  capacidadeOuTamanho?: string;
  detalhes: string;
  visibilidade: VisibilidadeTipo;
  fotoUrl?: string;
  fotos?: string[];
  director?: {
    nome: string;
    cargo: string;
    fotoUrl?: string;
    foto?: string;
  };
  camposEspecificos?: Array<{ chave: string; label: string; valor: string }>;
  servicos?: string[];
  infraestruturas?: string[];
  dirSchemaId?: string;
}

export interface DirecaoCompletaData {
  id: string;
  sigla: string;
  nome: string;
  director: string;
  directorCargo: string;
  directorEmail: string;
  directorTelefone: string;
  localizacao: string;
  status: 'Ativa' | 'Em Reestruturação' | 'Desativada';
  descricaoPublica: string;
  descricaoInterna: string;
  corHex: string;
  iconeName: string;
  indicadores: IndicadorItem[];
  projetos: AtividadeProjeto[];
  documentos: DocumentoDirecaoItem[];
  ocorrencias: OcorrenciaNecessidadeItem[];
  unidadesGenericas?: UnidadeGenerica[];
}

/**
 * BASE DE DADOS OFICIAL DAS 10 DIREÇÕES MUNICIPAIS
 */
export const DIRECOES_MUNICIPAIS_DATA: DirecaoCompletaData[] = [
  // 1. EDUCAÇÃO
  {
    id: 'dme',
    sigla: 'DME',
    nome: 'Direção Municipal da Educação',
    director: 'Dr. Afonso Ndongala',
    directorCargo: 'Director Municipal da Educação',
    directorEmail: 'educacao@cacuaco.gov.ao',
    directorTelefone: '+244 923 100 108',
    localizacao: 'Edifício das Direções Setoriais, Vila Sede de Cacuaco',
    status: 'Ativa',
    descricaoPublica: 'Supervisão pedagógica da rede de escolas públicas e comparticipadas, exames municipais, matrículas e garantia de acesso ao ensino com qualidade e equidade.',
    descricaoInterna: 'Coordenação da rede escolar municipal, gestão do corpo docente, planeamento de necessidades de carteiras, merenda escolar e fiscalização de centros educativos.',
    corHex: '#1E40AF',
    iconeName: 'GraduationCap',
    indicadores: [],
    projetos: [],
    documentos: [],
    ocorrencias: []
  },

  // 2. SAÚDE
  {
    id: 'dms',
    sigla: 'DMS',
    nome: 'Direção Municipal da Saúde',
    director: 'Dra. Teresa Vunge',
    directorCargo: 'Directora Municipal da Saúde',
    directorEmail: 'saude@cacuaco.gov.ao',
    directorTelefone: '+244 923 100 109',
    localizacao: 'Edifício da Direção de Saúde, Próximo ao Hospital Geral, Cacuaco',
    status: 'Ativa',
    descricaoPublica: 'Supervisão da rede de hospitais, centros e postos de saúde, vigilância epidemiológica, saúde materno-infantil e campanhas de vacinação em todo o município.',
    descricaoInterna: 'Gestão de recursos hospitalares, escalas de médicos e enfermeiros, controlo de stocks de medicamentos essenciais e monitorização de indicadores sanitários agregados.',
    corHex: '#0D9488',
    iconeName: 'HeartPulse',
    indicadores: [],
    projetos: [],
    documentos: [],
    ocorrencias: []
  },

  // 3. DESENVOLVIMENTO ECONÓMICO
  {
    id: 'dmpdei',
    sigla: 'DMPDEI',
    nome: 'Direção Municipal de Promoção do Desenvolvimento Económico Integrado',
    director: 'Dr. Domingos Francisco',
    directorCargo: 'Director Municipal de Desenvolvimento Económico',
    directorEmail: 'desenvolvimento.economico@cacuaco.gov.ao',
    directorTelefone: '+244 923 100 110',
    localizacao: 'Edifício Principal da Administração, Cacuaco',
    status: 'Ativa',
    descricaoPublica: 'Fomento do comércio formal e informal organizado, gestão de mercados municipais, apoio ao microcrédito e atração de novos investimentos para o Cacuaco.',
    descricaoInterna: 'Organização cadastral de feirantes e empresas, supervisão das bancadas dos mercados, licenciamento de atividades económicas e arrecadação de taxas.',
    corHex: '#4F46E5',
    iconeName: 'Briefcase',
    indicadores: [],
    projetos: [],
    documentos: [],
    ocorrencias: [],
    unidadesGenericas: []
  },

  // 4. TRANSPORTES, TRÁFEGO E MOBILIDADE
  {
    id: 'dmttm',
    sigla: 'DMTTM',
    nome: 'Direção Municipal dos Transportes, Tráfego e Mobilidade',
    director: 'Dr. João Capemba',
    directorCargo: 'Director Municipal de Transportes',
    directorEmail: 'transportes@cacuaco.gov.ao',
    directorTelefone: '+244 923 100 101',
    localizacao: 'Central de Mobilidade Urbana, Vila Sede de Cacuaco',
    status: 'Ativa',
    descricaoPublica: 'Organização das paragens de táxis e autocarros, rotas municipais de transporte público, sinalização rodoviária e fiscalização da mobilidade urbana.',
    descricaoInterna: 'Licenciamento de frotas de táxis e mototáxis, estudos de tráfego nos nós de estrangulamento e plano de manutenção de semáforos.',
    corHex: '#2563EB',
    iconeName: 'Truck',
    indicadores: [],
    projetos: [],
    documentos: [],
    ocorrencias: [],
    unidadesGenericas: []
  },

  // 5. AÇÃO SOCIAL, CULTURA, TURISMO, JUVENTUDE E DESPORTOS
  {
    id: 'dmasctjd',
    sigla: 'DMASCTJD',
    nome: 'Direção Municipal da Ação Social, Cultura, Turismo, Juventude e Desportos',
    director: 'Dra. Maria Bento',
    directorCargo: 'Directora Municipal de Ação Social e Cultura',
    directorEmail: 'accaosocial@cacuaco.gov.ao',
    directorTelefone: '+244 923 100 102',
    localizacao: 'Complexo Social e Comunitário do Ndala Muleba, Cacuaco',
    status: 'Ativa',
    descricaoPublica: 'Promoção da assistência social a famílias vulneráveis, dinamização da cultura, preservação do património histórico, fomento do turismo e apoio à juventude e ao desporto.',
    descricaoInterna: 'Triagem e cadastro agregado de beneficiários de programas sociais, coordenação de campeonatos desportivos municipais e gestão dos espaços culturais.',
    corHex: '#D97706',
    iconeName: 'Users',
    indicadores: [],
    projetos: [],
    documentos: [],
    ocorrencias: [],
    unidadesGenericas: []
  },

  // 6. ENERGIA E ÁGUAS
  {
    id: 'dmea',
    sigla: 'DMEA',
    nome: 'Direção Municipal de Energia e Águas',
    director: 'Eng. Manuel António',
    directorCargo: 'Director Municipal de Energia e Águas',
    directorEmail: 'energia.aguas@cacuaco.gov.ao',
    directorTelefone: '+244 923 100 103',
    localizacao: 'Edifício Técnico Municipal, Bairro Kicolo, Cacuaco',
    status: 'Ativa',
    descricaoPublica: 'Supervisão do abastecimento de água potável, expansão e manutenção da rede de chafarizes comunitários e iluminação pública das vias municipais.',
    descricaoInterna: 'Articulação institucional com a EPAL e ENDE, registo de avarias nas condutas e postos de transformação (PTs) e fiscalização de ligações clandestinas.',
    corHex: '#0284C7',
    iconeName: 'Zap',
    indicadores: [],
    projetos: [],
    documentos: [],
    ocorrencias: []
  },

  // 7. INFRAESTRUTURAS, ORDENAMENTO, HABITAÇÃO, AMBIENTE, SANEAMENTO E EQUIPAMENTO URBANO
  {
    id: 'dmitahseu',
    sigla: 'DMITAHSEU',
    nome: 'Direção Municipal de Infraestruturas, Ordenamento, Habitação, Ambiente e Saneamento',
    director: 'Eng. Miguel António',
    directorCargo: 'Director Municipal de Infraestruturas e Urbanismo',
    directorEmail: 'infraestruturas@cacuaco.gov.ao',
    directorTelefone: '+244 923 100 104',
    localizacao: 'Edifício Central da Administração Municipal, Cacuaco',
    status: 'Ativa',
    descricaoPublica: 'Planeamento urbano e licenciamento de obras, requalificação de vias, gestão do saneamento básico, limpeza urbana, preservação de áreas verdes e equipamentos comunitários.',
    descricaoInterna: 'Vistoria e fiscalização de loteamentos, controlo físico de obras públicas municipais, plano de dragagem de valas e cadastro do equipamento urbano.',
    corHex: '#059669',
    iconeName: 'HardHat',
    indicadores: [],
    projetos: [],
    documentos: [],
    ocorrencias: []
  },

  // 8. AGRICULTURA, PECUÁRIA E PESCAS (Muito Simples)
  {
    id: 'dmapp',
    sigla: 'DMAPP',
    nome: 'Direção Municipal da Agricultura, Pecuária e Pescas',
    director: 'Eng. Francisco Kiala',
    directorCargo: 'Director Municipal de Agricultura e Pescas',
    directorEmail: 'agricultura.pescas@cacuaco.gov.ao',
    directorTelefone: '+244 923 100 106',
    localizacao: 'Gabinete Técnico Agrícola, Cacuaco Sede',
    status: 'Ativa',
    descricaoPublica: 'Apoio técnico aos camponeses e cooperativas agrícolas dos Mulenvos, vacinação pecuária e fomento da comunidade piscatória artesanal da costa de Cacuaco.',
    descricaoInterna: 'Registo de cooperativas rurais, distribuição de sementes e fertilizantes, monitorização da pesca artesanal e controlo zootécnico.',
    corHex: '#65A30D',
    iconeName: 'Wheat',
    indicadores: [],
    projetos: [],
    documentos: [],
    ocorrencias: []
  },

  // 10. FISCALIZAÇÃO (Muito Simples - Sem dados pessoais públicos)
  {
    id: 'dmf',
    sigla: 'DMF',
    nome: 'Direção Municipal de Fiscalização',
    director: 'Eng. Mateus Calunga',
    directorCargo: 'Director Municipal de Fiscalização',
    directorEmail: 'fiscalizacao@cacuaco.gov.ao',
    directorTelefone: '+244 923 100 107',
    localizacao: 'Posto de Comando da Fiscalização, Bairro Kicolo, Cacuaco',
    status: 'Ativa',
    descricaoPublica: 'Supervisão do cumprimento das posturas municipais, fiscalização de atividades comerciais, prevenção de ocupações territoriais desordenadas e segurança comunitária.',
    descricaoInterna: 'Planeamento das rondas de brigadas zonais, registo estatístico de autos de infração e acompanhamento dos processos de regularização e conformidade.',
    corHex: '#DC2626',
    iconeName: 'Shield',
    indicadores: [],
    projetos: [],
    documentos: [],
    ocorrencias: []
  }
];

/**
 * ESCOLAS DETALHADAS OFICIAIS (DIREÇÃO DA EDUCAÇÃO — sem registos fictícios)
 */
export const ESCOLAS_DETALHADAS_DATA: EscolaDetalhada[] = [];

/**
 * UNIDADES DE SAÚDE DETALHADAS OFICIAIS (DIREÇÃO DA SAÚDE — sem registos fictícios)
 */
export const UNIDADES_SAUDE_DETALHADAS_DATA: UnidadeSaudeDetalhada[] = [];

// Cache em memória (sem persistência de negócio em localStorage — PHP/MySQL é a única fonte)
export type AvisoSetorialItem = ReturnType<typeof mapAvisoFromPhp>;

let direcoesSetoriaisCache: DirecaoCompletaData[] | null = null;
let escolasDetalhadasCache: EscolaDetalhada[] = [];
let saudeDetalhadasCache: UnidadeSaudeDetalhada[] = [];
let avisosSetoriaisCache: AvisoSetorialItem[] = [];
let linksServicosCache: LinkServicoDigitalItem[] = [];

export function getStoredDirecoesData(): DirecaoCompletaData[] {
  return direcoesSetoriaisCache ?? DIRECOES_MUNICIPAIS_DATA;
}

export function saveStoredDirecoesData(data: DirecaoCompletaData[]): void {
  direcoesSetoriaisCache = data;
}

export function getStoredEscolasDetalhadas(): EscolaDetalhada[] {
  return escolasDetalhadasCache.map((item) => {
    const fotos = (Array.isArray(item.fotos) ? item.fotos : [])
      .filter((f): f is string => typeof f === 'string')
      .map((f) => f.trim())
      .filter((f) => f !== '' && !f.includes('unsplash.com') && !f.startsWith('blob:') && !f.startsWith('data:image/') && !f.includes('/src/assets/images/'));
    return { ...item, fotos };
  });
}

export function saveStoredEscolasDetalhadas(data: EscolaDetalhada[]): void {
  escolasDetalhadasCache = data;
}

export function getStoredSaudeDetalhadas(): UnidadeSaudeDetalhada[] {
  return saudeDetalhadasCache.map((item) => {
    const fotos = (Array.isArray(item.fotos) ? item.fotos : [])
      .filter((f): f is string => typeof f === 'string')
      .map((f) => f.trim())
      .filter((f) => f !== '' && !f.includes('unsplash.com') && !f.startsWith('blob:') && !f.startsWith('data:image/') && !f.includes('/src/assets/images/'));
    return { ...item, fotos };
  });
}

export function saveStoredSaudeDetalhadas(data: UnidadeSaudeDetalhada[]): void {
  saudeDetalhadasCache = data;
}

export function getCachedAvisosSetoriais(): AvisoSetorialItem[] {
  return avisosSetoriaisCache;
}

export function getCachedLinksServicosDigitais(): LinkServicoDigitalItem[] {
  return linksServicosCache;
}

export async function sincronizarDirecoesSetoriaisPhp(
  baseList?: DirecaoCompletaData[]
): Promise<{
  direcoes: DirecaoCompletaData[];
  avisos: AvisoSetorialItem[];
}> {
  const seed = baseList ?? direcoesSetoriaisCache ?? DIRECOES_MUNICIPAIS_DATA;

  const catalogs = await getPhpCatalogos();
  const [progRes, operRes, avisosRes, indRes] = await Promise.all([
    apiListarProgramasPhp(),
    apiListarOperacoesPhp(),
    apiListarAvisosPhp(),
    apiListarIndicadoresPhp()
  ]);

  const progs = Array.isArray(progRes.data) ? progRes.data.map(mapProgramaFromPhp) : [];
  const opers = Array.isArray(operRes.data) ? operRes.data.map(mapOperacaoFromPhp) : [];
  const avisos = Array.isArray(avisosRes.data) ? avisosRes.data.map(mapAvisoFromPhp) : [];
  const inds = Array.isArray(indRes.data) ? indRes.data.map(mapIndicadorFromPhp) : [];

  avisosSetoriaisCache = avisos;

  const updated = seed.map((dir) => {
    const resolvedDirId = resolveCatalogDirecaoId(catalogs, dir.sigla || dir.id || dir.nome);
    const dirIdStr = resolvedDirId !== null ? String(resolvedDirId) : null;

    const dirProgs = dirIdStr
      ? progs.filter((p) => p.direcaoId === dirIdStr)
      : dir.projetos;

    const dirOpers = dirIdStr
      ? opers.filter((o) => o.direcaoId === dirIdStr)
      : dir.ocorrencias;

    const dirInds = dirIdStr
      ? inds.filter((i) => i.direcaoId === dirIdStr)
      : dir.indicadores;

    return {
      ...dir,
      projetos: dirProgs as AtividadeProjeto[],
      ocorrencias: dirOpers as OcorrenciaNecessidadeItem[],
      indicadores: dirInds as IndicadorItem[]
    };
  });

  direcoesSetoriaisCache = updated;
  return { direcoes: updated, avisos };
}

export async function salvarProgramaSetorialPhp(
  dirKey: string,
  projeto: AtividadeProjeto,
  distrito?: string
): Promise<string> {
  const catalogs = await getPhpCatalogos();
  const dirId = resolveCatalogDirecaoId(catalogs, dirKey);
  if (!dirId) {
    throw new Error(`Direção "${dirKey}" não encontrada no catálogo MySQL.`);
  }
  const distId = resolveCatalogDistritoId(catalogs, distrito);
  const payload = buildProgramaPhpPayload(projeto, dirId, distId);
  const res = await apiSalvarProgramaPhp(payload);
  return String(res.data?.id ?? projeto.id);
}

export async function eliminarProgramaSetorialPhp(id: string | number): Promise<void> {
  await apiEliminarProgramaPhp(id);
}

export async function salvarOperacaoSetorialPhp(
  dirKey: string,
  ocorrencia: OcorrenciaNecessidadeItem,
  extra?: { tipoOperacao?: string; distrito?: string }
): Promise<string> {
  const catalogs = await getPhpCatalogos();
  const dirId = resolveCatalogDirecaoId(catalogs, dirKey);
  if (!dirId) {
    throw new Error(`Direção "${dirKey}" não encontrada no catálogo MySQL.`);
  }
  const distId = resolveCatalogDistritoId(catalogs, extra?.distrito);
  const payload = buildOperacaoPhpPayload(ocorrencia, dirId, {
    tipoOperacao: extra?.tipoOperacao,
    distritoId: distId
  });
  const res = await apiSalvarOperacaoPhp(payload);
  return String(res.data?.id ?? ocorrencia.id);
}

export async function eliminarOperacaoSetorialPhp(id: string | number): Promise<void> {
  await apiEliminarOperacaoPhp(id);
}

export async function salvarAvisoSetorialPhp(
  dirKey: string,
  aviso: Partial<AvisoSetorialItem>
): Promise<string> {
  const catalogs = await getPhpCatalogos();
  const dirId = resolveCatalogDirecaoId(catalogs, dirKey);
  if (!dirId) {
    throw new Error(`Direção "${dirKey}" não encontrada no catálogo MySQL.`);
  }
  const payload = buildAvisoPhpPayload(aviso, dirId);
  const res = await apiSalvarAvisoPhp(payload);
  return String(res.data?.id ?? aviso.id ?? '');
}

export async function eliminarAvisoSetorialPhp(id: string | number): Promise<void> {
  await apiEliminarAvisoPhp(id);
}

export async function salvarIndicadorMunicipalPhp(
  dirKey: string | null,
  indicador: IndicadorItem,
  escopo: 'global_portal' | 'direcao' = 'direcao'
): Promise<void> {
  const catalogs = escopo === 'direcao' ? await getPhpCatalogos() : undefined;
  const dirId = escopo === 'direcao' ? resolveCatalogDirecaoId(catalogs, dirKey) : null;
  const payload = buildIndicadorPhpPayload(indicador, dirId, escopo);
  await apiSalvarIndicadorPhp(payload);
}

export async function carregarLinksServicosDigitaisPhp(grupo?: string): Promise<LinkServicoDigitalItem[]> {
  const res = await apiListarLinksServicosPhp(grupo);
  const list = Array.isArray(res.data) ? res.data.map(mapLinkServicoFromPhp) : [];
  linksServicosCache = list;
  return list;
}

export async function salvarLinkServicoDigitalPhp(
  link: Partial<LinkServicoDigitalItem>,
  dirKey?: string
): Promise<void> {
  const catalogs = dirKey ? await getPhpCatalogos() : undefined;
  const dirId = dirKey ? resolveCatalogDirecaoId(catalogs, dirKey) : null;
  await apiSalvarLinkServicoPhp(buildLinkServicoPhpPayload(link, dirId));
}

