import { LucideIcon } from 'lucide-react';
import { 
  Store, Utensils, Warehouse, Building2, Church, 
  Heart, Users, Home, Shield, 
  Bus, MapPin, Navigation, Compass,
  Sparkles, Trophy, Palette, Flag,
  Droplet, Zap, Gauge, Flame,
  Hammer, Trees, Factory, Construction,
  Wheat, Fish, Sprout, Tractor,
  ShieldAlert, AlertTriangle, Scale, ClipboardCheck
} from 'lucide-react';

export interface DirecaoEntidade {
  id: string;
  dirId: string;
  nome: string;
  categoria: string;
  categoriaLabel: string;
  tipoGestao: 'publica' | 'privada' | 'comparticipada' | 'comunitaria';
  distrito: string;
  bairro: string;
  rua?: string;
  responsavelNome?: string;
  responsavelCargo?: string;
  proprietarioNome?: string;
  telefone?: string;
  email?: string;
  horario?: string;
  status: 'Ativo' | 'Em Funcionamento' | 'Em Obra' | 'Regularizado' | 'Em Processo' | 'Inativo' | 'Inativa';
  indicadorPrincipal: {
    valor: string | number;
    rotulo: string;
  };
  indicadorSecundario?: {
    valor: string | number;
    rotulo: string;
  };
  servicos: string[];
  infraestruturas?: string[];
  detalhesTexto?: string;
  dataRegisto?: string;
  nifOuAlvara?: string;
  responsavelFoto?: string;
  fotoUrl?: string;
  director?: {
    nome: string;
    cargo: string;
    fotoUrl?: string;
    foto?: string;
  };
  infrastructurePhotos?: string[];
  foto_url?: string;
  imagens?: string[];
  camposEspecificos?: Array<{ chave: string; label: string; valor: string }>;
}

export interface CategoriaConfig {
  id: string;
  label: string;
  singularLabel: string;
  icon?: LucideIcon;
}

export interface DirecaoConfig {
  dirId: string;
  nomeDirecao: string;
  tituloHeader: string;
  subtituloHeader: string;
  badgeHeader: string;
  btnCadastrarLabel: string;
  corTema: string; // 'amber', 'purple', 'indigo', 'sky', 'emerald', 'blue', 'rose', 'red'
  badgeBgColor: string;
  badgeTextColor: string;
  badgeBorderColor: string;
  btnBgColor: string;
  btnHoverColor: string;
  icon: LucideIcon;
  categorias: CategoriaConfig[];
  card1Label: string;
  card2Label: string;
  card3Label: string;
  card4Label: string;
  card2CategoriaFiltro: string[]; // categorias que contam para o card 2
  card3CategoriaFiltro: string[]; // categorias que contam para o card 3
  card4CategoriaFiltro: string[]; // categorias que contam para o card 4
  camposExtrasTipo?: 'comercial' | 'social' | 'transporte' | 'cultura' | 'energia' | 'infraestrutura' | 'agricultura' | 'fiscalizacao';
}

export const DIRECAO_CONFIGS: Record<string, DirecaoConfig> = {
  // 1. DESENVOLVIMENTO ECONÓMICO
  promocao: {
    dirId: 'promocao',
    nomeDirecao: 'Direção Municipal de Promoção do Desenvolvimento Económico Integrado',
    tituloHeader: 'Catálogo e Cadastro de Estabelecimentos e Atividades Económicas',
    subtituloHeader: 'Registo unificado de lojas, cantinas, armazéns, mercados municipais, restaurantes, empresas, igrejas e outros estabelecimentos locais em Cacuaco.',
    badgeHeader: 'Comércio, Mercados e Fomento Local',
    btnCadastrarLabel: 'Cadastrar Estabelecimento Comercial',
    corTema: 'amber',
    badgeBgColor: 'bg-amber-50',
    badgeTextColor: 'text-amber-800',
    badgeBorderColor: 'border-amber-200',
    btnBgColor: 'bg-amber-600',
    btnHoverColor: 'hover:bg-amber-700',
    icon: Store,
    categorias: [
      { id: 'todos', label: 'Todos', singularLabel: 'Todos' },
      { id: 'mercado', label: 'Mercados', singularLabel: 'Mercado Municipal', icon: Store },
      { id: 'loja', label: 'Lojas', singularLabel: 'Loja Comercial', icon: Building2 },
      { id: 'cantina', label: 'Cantinas', singularLabel: 'Cantina / Minimercado', icon: Utensils },
      { id: 'armazem', label: 'Armazéns', singularLabel: 'Armazém / Depósito', icon: Warehouse },
      { id: 'restaurante', label: 'Restaurantes', singularLabel: 'Restaurante / Lanchonete', icon: Utensils },
      { id: 'empresa', label: 'Empresas', singularLabel: 'Empresa / Prestador', icon: Building2 },
      { id: 'igreja', label: 'Igrejas', singularLabel: 'Igreja / Local de Culto', icon: Church },
      { id: 'outro', label: 'Outros', singularLabel: 'Outro Estabelecimento', icon: Store }
    ],
    card1Label: 'Total de Estabelecimentos',
    card2Label: 'Mercados e Lojas',
    card3Label: 'Cantinas e Armazéns',
    card4Label: 'Empresas e Igrejas',
    card2CategoriaFiltro: ['mercado', 'loja', 'restaurante'],
    card3CategoriaFiltro: ['cantina', 'armazem'],
    card4CategoriaFiltro: ['empresa', 'igreja', 'outro'],
    camposExtrasTipo: 'comercial'
  },

  // 2. AÇÃO SOCIAL
  social: {
    dirId: 'social',
    nomeDirecao: 'Direção Municipal da Ação Social',
    tituloHeader: 'Rede de Apoio Social, Lares e Instituições de Solidariedade',
    subtituloHeader: 'Catálogo de orfanatos, instituições de caridade, centros de apoio comunitário, lares da terceira idade, associações e abrigos temporários em Cacuaco.',
    badgeHeader: 'Ação Social e Solidariedade Comunitária',
    btnCadastrarLabel: 'Cadastrar Entidade Social',
    corTema: 'purple',
    badgeBgColor: 'bg-purple-50',
    badgeTextColor: 'text-purple-800',
    badgeBorderColor: 'border-purple-200',
    btnBgColor: 'bg-purple-600',
    btnHoverColor: 'hover:bg-purple-700',
    icon: Heart,
    categorias: [
      { id: 'todos', label: 'Todas', singularLabel: 'Todas' },
      { id: 'orfanato', label: 'Orfanatos', singularLabel: 'Centro de Acolhimento / Orfanato', icon: Home },
      { id: 'lar', label: 'Lares', singularLabel: 'Lar da Terceira Idade', icon: Heart },
      { id: 'centro_apoio', label: 'Centros de Apoio', singularLabel: 'Centro de Apoio Social', icon: Users },
      { id: 'caridade', label: 'Caridade', singularLabel: 'Instituição de Caridade', icon: Sparkles },
      { id: 'associacao', label: 'Associações', singularLabel: 'Associação Comunitária', icon: Users },
      { id: 'abrigo', label: 'Abrigos', singularLabel: 'Abrigo Temporário', icon: Shield }
    ],
    card1Label: 'Total de Entidades Sociais',
    card2Label: 'Orfanatos e Lares',
    card3Label: 'Centros de Apoio',
    card4Label: 'Associações e Abrigos',
    card2CategoriaFiltro: ['orfanato', 'lar'],
    card3CategoriaFiltro: ['centro_apoio', 'caridade'],
    card4CategoriaFiltro: ['associacao', 'abrigo'],
    camposExtrasTipo: 'social'
  },

  // 3. TRANSPORTES E MOBILIDADE
  transportes: {
    dirId: 'transportes',
    nomeDirecao: 'Direção Municipal dos Transportes, Tráfego e Mobilidade',
    tituloHeader: 'Cadastro de Operadores, Paragens e Rotas de Mobilidade Urbana',
    subtituloHeader: 'Acompanhe as transportadoras cadastradas, praças de táxis e candongueiros, paragens oficiais, terminais e rotas secundárias no município de Cacuaco.',
    badgeHeader: 'Mobilidade Urbana e Tráfego',
    btnCadastrarLabel: 'Cadastrar Operador / Paragem / Rota',
    corTema: 'indigo',
    badgeBgColor: 'bg-indigo-50',
    badgeTextColor: 'text-indigo-800',
    badgeBorderColor: 'border-indigo-200',
    btnBgColor: 'bg-indigo-600',
    btnHoverColor: 'hover:bg-indigo-700',
    icon: Bus,
    categorias: [
      { id: 'todos', label: 'Todos', singularLabel: 'Todos' },
      { id: 'paragem', label: 'Paragens', singularLabel: 'Paragem Oficial', icon: MapPin },
      { id: 'terminal', label: 'Terminais', singularLabel: 'Terminal Rodoviário', icon: Navigation },
      { id: 'rota', label: 'Rotas', singularLabel: 'Rota de Transporte', icon: Compass },
      { id: 'transportadora', label: 'Transportadoras', singularLabel: 'Empresa Transportadora', icon: Bus },
      { id: 'taxi', label: 'Táxis / Candongueiros', singularLabel: 'Praça de Táxi / Associação', icon: Bus }
    ],
    card1Label: 'Total de Elementos de Mobilidade',
    card2Label: 'Paragens e Terminais',
    card3Label: 'Rotas Licenciadas',
    card4Label: 'Operadores e Táxis',
    card2CategoriaFiltro: ['paragem', 'terminal'],
    card3CategoriaFiltro: ['rota'],
    card4CategoriaFiltro: ['transportadora', 'taxi'],
    camposExtrasTipo: 'transporte'
  },

  // 4. CULTURA, TURISMO, JUVENTUDE E DESPORTO
  cultura: {
    dirId: 'cultura',
    nomeDirecao: 'Direção Municipal da Cultura, Turismo, Juventude e Desportos',
    tituloHeader: 'Equipamentos Culturais, Clubes, Turismo e Espaços Desportivos',
    subtituloHeader: 'Catálogo de clubes desportivos, campos comunitários, centros culturais, associações juvenis e atrações turísticas de Cacuaco.',
    badgeHeader: 'Cultura, Desporto e Juventude',
    btnCadastrarLabel: 'Cadastrar Espaço / Clube Cultural',
    corTema: 'purple',
    badgeBgColor: 'bg-purple-50',
    badgeTextColor: 'text-purple-800',
    badgeBorderColor: 'border-purple-200',
    btnBgColor: 'bg-purple-600',
    btnHoverColor: 'hover:bg-purple-700',
    icon: Sparkles,
    categorias: [
      { id: 'todos', label: 'Todos', singularLabel: 'Todos' },
      { id: 'clube', label: 'Clubes', singularLabel: 'Clube Desportivo', icon: Trophy },
      { id: 'campo', label: 'Campos', singularLabel: 'Campo / Polidesportivo', icon: Flag },
      { id: 'centro_cultural', label: 'Centros Culturais', singularLabel: 'Centro Cultural / Biblioteca', icon: Palette },
      { id: 'associacao', label: 'Associações', singularLabel: 'Associação Juvenil', icon: Users },
      { id: 'turismo', label: 'Pontos Turísticos', singularLabel: 'Ponto Turístico / Orla', icon: Sparkles },
      { id: 'centro_juvenil', label: 'Centros Juvenis', singularLabel: 'Centro Comunitário Juvenil', icon: Home }
    ],
    card1Label: 'Total de Espaços e Clubes',
    card2Label: 'Clubes e Campos',
    card3Label: 'Centros Culturais',
    card4Label: 'Turismo e Juventude',
    card2CategoriaFiltro: ['clube', 'campo'],
    card3CategoriaFiltro: ['centro_cultural', 'associacao'],
    card4CategoriaFiltro: ['turismo', 'centro_juvenil'],
    camposExtrasTipo: 'cultura'
  },

  // 5. ENERGIA E ÁGUAS
  energia: {
    dirId: 'energia',
    nomeDirecao: 'Direção Municipal de Energia e Águas',
    tituloHeader: 'Rede Pública de Chafarizes, Furos e Pontos de Distribuição de Energia',
    subtituloHeader: 'Registo e monitorização de chafarizes públicos, furos artesianos, reservatórios comunitários e infraestruturas elétricas de iluminação.',
    badgeHeader: 'Água Potável e Energia Local',
    btnCadastrarLabel: 'Cadastrar Ponto de Água / Energia',
    corTema: 'sky',
    badgeBgColor: 'bg-sky-50',
    badgeTextColor: 'text-sky-800',
    badgeBorderColor: 'border-sky-200',
    btnBgColor: 'bg-sky-600',
    btnHoverColor: 'hover:bg-sky-700',
    icon: Droplet,
    categorias: [
      { id: 'todos', label: 'Todas', singularLabel: 'Todas' },
      { id: 'chafariz', label: 'Chafarizes', singularLabel: 'Chafariz Comunitário', icon: Droplet },
      { id: 'furo', label: 'Furos Artesianos', singularLabel: 'Furo de Água Subterrânea', icon: Gauge },
      { id: 'reservatorio', label: 'Reservatórios', singularLabel: 'Reservatório / Centro de Distribuição', icon: Droplet },
      { id: 'energia', label: 'Postos de Energia', singularLabel: 'Posto de Transformação / Cabine', icon: Zap }
    ],
    card1Label: 'Total de Infraestruturas',
    card2Label: 'Chafarizes Públicos',
    card3Label: 'Furos e Reservatórios',
    card4Label: 'Pontos de Energia e PTs',
    card2CategoriaFiltro: ['chafariz'],
    card3CategoriaFiltro: ['furo', 'reservatorio'],
    card4CategoriaFiltro: ['energia'],
    camposExtrasTipo: 'energia'
  },

  // 6. INFRAESTRUTURAS, ORDENAMENTO, HABITAÇÃO E AMBIENTE
  infraestruturas: {
    dirId: 'infraestruturas',
    nomeDirecao: 'Direção Municipal das Infraestruturas, Ordenamento, Habitação e Ambiente',
    tituloHeader: 'Obras Públicas, Projetos Habitacionais, Espaços Verdes e Saneamento',
    subtituloHeader: 'Registo de obras em curso, loteamentos, bairros de habitação social, parques municipais, postos de saneamento e equipamentos urbanos de Cacuaco.',
    badgeHeader: 'Infraestruturas, Habitação e Ambiente',
    btnCadastrarLabel: 'Cadastrar Obra / Equipamento Urbano',
    corTema: 'emerald',
    badgeBgColor: 'bg-emerald-50',
    badgeTextColor: 'text-emerald-800',
    badgeBorderColor: 'border-emerald-200',
    btnBgColor: 'bg-emerald-600',
    btnHoverColor: 'hover:bg-emerald-700',
    icon: Construction,
    categorias: [
      { id: 'todos', label: 'Todos', singularLabel: 'Todos' },
      { id: 'obra', label: 'Obras Públicas', singularLabel: 'Obra de Infraestrutura / Vias', icon: Construction },
      { id: 'habitacao', label: 'Habitação', singularLabel: 'Projeto Habitacional / Loteamento', icon: Home },
      { id: 'espaco_verde', label: 'Espaços Verdes', singularLabel: 'Espaço Verde / Jardim Urbano', icon: Trees },
      { id: 'saneamento', label: 'Saneamento', singularLabel: 'Ponto de Saneamento / Drenagem', icon: Factory },
      { id: 'equipamento_urbano', label: 'Equipamentos Urbanos', singularLabel: 'Equipamento Urbano / Praça', icon: Hammer }
    ],
    card1Label: 'Total de Intervenções e Espaços',
    card2Label: 'Obras Públicas em Curso',
    card3Label: 'Projetos Habitacionais',
    card4Label: 'Ambiente e Saneamento',
    card2CategoriaFiltro: ['obra'],
    card3CategoriaFiltro: ['habitacao', 'equipamento_urbano'],
    card4CategoriaFiltro: ['espaco_verde', 'saneamento'],
    camposExtrasTipo: 'infraestrutura'
  },

  // 7. AGRICULTURA, PECUÁRIA E PESCAS
  agricultura: {
    dirId: 'agricultura',
    nomeDirecao: 'Direção Municipal da Agricultura, Pecuária e Pescas',
    tituloHeader: 'Cooperativas Agrícolas, Fazendas, Produtores e Centros Pesqueiros',
    subtituloHeader: 'Catálogo de cooperativas agropecuárias, fazendas do Funda e Mulenvos, pontos de desembarque de pesca artesanal e produtores rurais.',
    badgeHeader: 'Produção Agropecuária e Pescas',
    btnCadastrarLabel: 'Cadastrar Unidade Agropecuária / Pesqueira',
    corTema: 'emerald',
    badgeBgColor: 'bg-emerald-50',
    badgeTextColor: 'text-emerald-800',
    badgeBorderColor: 'border-emerald-200',
    btnBgColor: 'bg-emerald-600',
    btnHoverColor: 'hover:bg-emerald-700',
    icon: Wheat,
    categorias: [
      { id: 'todos', label: 'Todas', singularLabel: 'Todas' },
      { id: 'cooperativa', label: 'Cooperativas', singularLabel: 'Cooperativa Agrícola', icon: Users },
      { id: 'fazenda', label: 'Fazendas', singularLabel: 'Fazenda Agropecuária', icon: Tractor },
      { id: 'produtor', label: 'Produtores', singularLabel: 'Produtor Singular', icon: Sprout },
      { id: 'pesca', label: 'Pescas', singularLabel: 'Centro de Apoio à Pesca', icon: Fish },
      { id: 'pecuaria', label: 'Pecuária', singularLabel: 'Unidade Pecuária / Criação', icon: Wheat }
    ],
    card1Label: 'Total de Unidades Produtivas',
    card2Label: 'Cooperativas e Fazendas',
    card3Label: 'Produtores Cadastrados',
    card4Label: 'Pesca e Pecuária',
    card2CategoriaFiltro: ['cooperativa', 'fazenda'],
    card3CategoriaFiltro: ['produtor'],
    card4CategoriaFiltro: ['pesca', 'pecuaria'],
    camposExtrasTipo: 'agricultura'
  },

  // 8. FISCALIZAÇÃO E SEGURANÇA COMUNITÁRIA
  fiscalizacao: {
    dirId: 'fiscalizacao',
    nomeDirecao: 'Direção Municipal da Fiscalização e Segurança Comunitária',
    tituloHeader: 'Registo de Estabelecimentos, Obras e Atividades Fiscalizadas',
    subtituloHeader: 'Monitorização e controlo de conformidade de estabelecimentos comerciais, obras particulares, posturas municipais, autos e processos de fiscalização.',
    badgeHeader: 'Fiscalização e Posturas Municipais',
    btnCadastrarLabel: 'Registar Atividade / Inspeção Fiscalizada',
    corTema: 'red',
    badgeBgColor: 'bg-red-50',
    badgeTextColor: 'text-red-800',
    badgeBorderColor: 'border-red-200',
    btnBgColor: 'bg-red-600',
    btnHoverColor: 'hover:bg-red-700',
    icon: ShieldAlert,
    categorias: [
      { id: 'todos', label: 'Todas', singularLabel: 'Todas' },
      { id: 'estabelecimento', label: 'Estabelecimentos', singularLabel: 'Estabelecimento Fiscalizado', icon: Store },
      { id: 'obra', label: 'Obras Inspecionadas', singularLabel: 'Obra / Construção Fiscalizada', icon: Construction },
      { id: 'mercado', label: 'Mercados & Feiras', singularLabel: 'Zona Comercial / Feira Fiscalizada', icon: ClipboardCheck },
      { id: 'processo', label: 'Processos & Autos', singularLabel: 'Processo / Auto Notificado', icon: Scale }
    ],
    card1Label: 'Total de Ações e Alvos Fiscalizados',
    card2Label: 'Comércios Fiscalizados',
    card3Label: 'Obras Inspecionadas',
    card4Label: 'Processos Regularizados',
    card2CategoriaFiltro: ['estabelecimento'],
    card3CategoriaFiltro: ['obra'],
    card4CategoriaFiltro: ['mercado', 'processo'],
    camposExtrasTipo: 'fiscalizacao'
  }
};

// Sem entidades predefinidas — apenas registos publicados dinamicamente
export const INITIAL_DIRECAO_ENTIDADES: Record<string, DirecaoEntidade[]> = {
  promocao: [],
  social: [],
  transportes: [],
  cultura: [],
  energia: [],
  infraestruturas: [],
  agricultura: [],
  fiscalizacao: []
};

export const getDefaultDirectorPhoto = (_index = 0): string => {
  return '';
};

export const getDefaultDirecaoPhotos = (_categoria: string, _dirId?: string): [string, string, string] => {
  return ['', '', ''];
};

import {
  apiListarInstituicoes,
  apiCriarInstituicao,
  apiEditarInstituicao,
  apiEliminarInstituicao
} from '../services/apiConfig';
import { normalizeTextToken } from '../services/phpContracts';

const direcaoEntidadesCache: Record<string, DirecaoEntidade[]> = {};

function matchesDirId(inst: any, dirId: string): boolean {
  const target = normalizeTextToken(dirId);
  if (!target) return false;
  const candidates = [
    inst?.direcao_id,
    inst?.direcao_codigo,
    inst?.direcao_slug,
    inst?.direcao_nome,
    inst?.categoria,
    inst?.area_setorial
  ]
    .map((v) => normalizeTextToken(v))
    .filter(Boolean);

  const aliases: Record<string, string[]> = {
    promocao: ['promocao', 'comercio', 'mercado', 'loja', 'cantina', 'armazem', 'dmpdei'],
    transportes: ['transporte', 'transportes', 'paragem', 'terminal', 'rota', 'dmttm'],
    agricultura: ['agricultura', 'cooperativa', 'fazenda', 'pesca', 'pecuaria', 'dmapp'],
    social: ['social', 'acao_social', 'orfanato', 'lar', 'centro_apoio', 'dmasctjd'],
    cultura: ['cultura', 'clube', 'campo', 'turismo', 'centro_juvenil', 'dmasctjd'],
    energia: ['energia', 'agua', 'chafariz', 'furo', 'reservatorio', 'dmea'],
    infraestruturas: ['infraestrutura', 'infraestruturas', 'obra', 'habitacao', 'saneamento', 'dmiuh'],
    fiscalizacao: ['fiscalizacao', 'inspecao', 'dmf']
  };
  const group = aliases[target] || [target];
  return candidates.some((c) => group.some((g) => c === g || c.includes(g)));
}

function mapInstituicaoToDirecaoEntidade(inst: any, dirId: string): DirecaoEntidade {
  const dirNome = inst?.director?.nome || inst?.responsavelNome || inst?.coordenadores?.[0]?.nome || '';
  const dirCargo = inst?.director?.cargo || inst?.responsavelCargo || inst?.coordenadores?.[0]?.cargo || '';
  const dirFoto = inst?.director?.fotoUrl || inst?.director?.foto || inst?.responsavelFoto || inst?.fotoUrl || '';
  const imgs = Array.isArray(inst?.imagens) && inst.imagens.length > 0
    ? inst.imagens
    : (inst?.foto_url ? [inst.foto_url] : []);

  return {
    id: String(inst?.id ?? ''),
    dirId,
    nome: String(inst?.nome || ''),
    categoria: String(inst?.categoria || 'outro'),
    categoriaLabel: String(inst?.nivel_ensino_ou_especialidade || inst?.categoria || 'Entidade'),
    tipoGestao: (inst?.tipo_gestao === 'publica' || inst?.tipo_gestao === 'privada' || inst?.tipo_gestao === 'comparticipada' || inst?.tipo_gestao === 'comunitaria')
      ? inst.tipo_gestao
      : 'publica',
    distrito: String(inst?.localizacao?.distrito || inst?.distrito || 'Cacuaco Sede'),
    bairro: String(inst?.localizacao?.bairro || inst?.bairro || 'Sede'),
    rua: inst?.localizacao?.rua || undefined,
    responsavelNome: dirNome,
    responsavelCargo: dirCargo,
    responsavelFoto: dirFoto || undefined,
    fotoUrl: dirFoto || undefined,
    director: {
      nome: dirNome,
      cargo: dirCargo,
      fotoUrl: dirFoto || undefined,
      foto: dirFoto || undefined
    },
    telefone: inst?.contactos?.telefone || undefined,
    email: inst?.contactos?.email || undefined,
    horario: inst?.contactos?.horario_atendimento || undefined,
    status: (inst?.status_operacional === 'Inativa' || inst?.status_operacional === 'Inativo') ? 'Inativa' : 'Ativo',
    indicadorPrincipal: {
      valor: inst?.estatisticas?.utentes_alunos_qtd ?? 0,
      rotulo: 'Capacidade / Utentes'
    },
    servicos: Array.isArray(inst?.cursos_ou_servicos) ? inst.cursos_ou_servicos : [],
    infraestruturas: Array.isArray(inst?.infraestruturas) ? inst.infraestruturas : [],
    infrastructurePhotos: imgs,
    foto_url: inst?.foto_url || imgs[0] || undefined,
    imagens: imgs,
    dataRegisto: inst?.data_ultima_modificacao || undefined
  };
}

export async function sincronizarDirecaoEntidadesPhp(dirId: string): Promise<DirecaoEntidade[]> {
  const rows = await apiListarInstituicoes();
  const filtered = (Array.isArray(rows) ? rows : []).filter((r) => matchesDirId(r, dirId));
  const mapped = filtered.map((r) => mapInstituicaoToDirecaoEntidade(r, dirId));
  direcaoEntidadesCache[dirId] = mapped;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cacuaco_direcao_entidades_changed', { detail: { dirId } }));
  }
  return mapped;
}

export async function salvarDirecaoEntidadePhp(
  dirId: string,
  entidade: DirecaoEntidade,
  isEdit: boolean
): Promise<string> {
  const payload = {
    id: isEdit ? entidade.id : undefined,
    nome: entidade.nome,
    categoria: entidade.categoria || dirId,
    nivel_ensino_ou_especialidade: entidade.categoriaLabel,
    tipo_gestao: entidade.tipoGestao || 'publica',
    direcao_id: dirId,
    distrito: entidade.distrito,
    bairro: entidade.bairro,
    rua: entidade.rua,
    localizacao: {
      distrito: entidade.distrito,
      bairro: entidade.bairro,
      rua: entidade.rua || ''
    },
    contactos: {
      telefone: entidade.telefone || '',
      email: entidade.email || '',
      horario_atendimento: entidade.horario || '08:00 - 17:00'
    },
    director: entidade.director,
    responsavelNome: entidade.responsavelNome,
    responsavelCargo: entidade.responsavelCargo,
    cursos_ou_servicos: entidade.servicos || [],
    infraestruturas: entidade.infraestruturas || [],
    estatisticas: {
      utentes_alunos_qtd: Number(String(entidade.indicadorPrincipal?.valor ?? '0').replace(/\D/g, '')) || 0
    },
    foto_url: entidade.foto_url || entidade.imagens?.[0] || '',
    imagens: entidade.imagens || [],
    status_operacional: entidade.status === 'Inativa' || (entidade.status as string) === 'Inativo' ? 'Inativa' : 'Ativa'
  };

  if (isEdit && /^\d+$/.test(String(entidade.id))) {
    const res = await apiEditarInstituicao(payload);
    if (!res.success) {
      throw new Error(res.message || 'Falha ao atualizar entidade na API PHP.');
    }
    return String(entidade.id);
  }
  const res = await apiCriarInstituicao(payload);
  if (!res.success) {
    throw new Error(res.message || 'Falha ao criar entidade na API PHP.');
  }
  return String(res.id ?? entidade.id);
}

export async function eliminarDirecaoEntidadePhp(dirId: string, id: string): Promise<void> {
  const res = await apiEliminarInstituicao(id);
  if (!res.success) {
    throw new Error(res.message || 'Falha ao eliminar entidade na API PHP.');
  }
  if (direcaoEntidadesCache[dirId]) {
    direcaoEntidadesCache[dirId] = direcaoEntidadesCache[dirId].filter((item) => item.id !== id);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cacuaco_direcao_entidades_changed', { detail: { dirId } }));
  }
}

export const getStoredDirecaoEntidades = (dirId: string): DirecaoEntidade[] => {
  const list = direcaoEntidadesCache[dirId] || [];
  return list.map(entidade => {
    const currentImgs = (Array.isArray(entidade.imagens) ? entidade.imagens : [])
      .filter((img): img is string => typeof img === 'string')
      .map((img) => img.trim())
      .filter((img) => img !== '' && !img.includes('unsplash.com') && !img.startsWith('blob:') && !img.includes('/src/assets/images/'));
    return { ...entidade, imagens: currentImgs };
  });
};

export const saveDirecaoEntidades = (dirId: string, entidades: DirecaoEntidade[]): void => {
  direcaoEntidadesCache[dirId] = entidades;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cacuaco_direcao_entidades_changed', { detail: { dirId } }));
  }
};

export const deleteDirecaoEntidade = (dirId: string, id: string): void => {
  const list = getStoredDirecaoEntidades(dirId);
  const updated = list.filter(item => item.id !== id);
  saveDirecaoEntidades(dirId, updated);
};

export const addDirecaoEntidade = (
  dirId: string,
  novaEntidade: Omit<DirecaoEntidade, 'id' | 'dataRegisto'> & { id?: string }
): DirecaoEntidade => {
  const list = getStoredDirecaoEntidades(dirId);
  const imgs = (Array.isArray(novaEntidade.imagens) ? novaEntidade.imagens : [])
    .filter((img): img is string => typeof img === 'string' && img.trim() !== '' && !img.startsWith('blob:'));

  const criada: DirecaoEntidade = {
    ...novaEntidade,
    id: novaEntidade.id || `${dirId}-${Date.now()}`,
    dataRegisto: new Date().toISOString().split('T')[0],
    imagens: imgs
  };
  const updated = [criada, ...list];
  saveDirecaoEntidades(dirId, updated);
  return criada;
};
