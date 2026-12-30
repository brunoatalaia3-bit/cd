/**
 * DADOS E MODELOS PARA:
 * 1. OCORRÊNCIAS MUNICIPAIS DOS CONSELHOS (CMAC, Conselhos de Moradores dos Distritos, Comissões)
 * 2. DOSSIER DE TRANSIÇÃO E SUCESSÃO ADMINISTRATIVA
 *
 * Persistência exclusiva via API PHP (/api/v1/conselhos/*) + MySQL.
 * Cache em memória apenas para reatividade da sessão atual.
 */

import {
  apiListarConselhosPhp,
  apiSalvarOcorrenciaConselhoPhp,
  apiEliminarOcorrenciaConselhoPhp,
  getPhpCatalogos
} from '../services/apiConfig';
import {
  mapOcorrenciaConselhoFromPhp,
  buildOcorrenciaConselhoPhpPayload
} from '../services/phpContracts';

export type PrioridadeOcorrencia = 'Urgente' | 'Alta' | 'Média' | 'Baixa';

export type EstadoOcorrencia =
  | 'Auscultado_Conselho'
  | 'Deliberado'
  | 'Encaminhado_Tutela'
  | 'Em_Intervencao'
  | 'Resolvido';

export interface OcorrenciaConselho {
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
  prioridade: PrioridadeOcorrencia;
  estado: EstadoOcorrencia;
  deliberacaoConselho: string;
  despachoAdministrador?: string;
  dataUltimaAtualizacao: string;
  responsavelAcompanhamento: string;
  actaReuniaoNumero?: string;
}

export interface DossierTransicaoData {
  municipio: string;
  provincia: string;
  dataAtualizacao: string;
  populacaoEstimada: string;
  extensaoTerritorial: string;
  densidadePopulacional: string;
  distritosComunas: { nome: string; tipo: string; sede: string; populacaoAprox: string }[];
  direcoesMunicipais: { sigla: string; nome: string; titular: string; contacto: string; projetosAtivos: number }[];
  indicadoresChave: {
    totalEscolas: number;
    totalAlunos: string;
    totalProfessores: string;
    totalUnidadesSaude: number;
    atendimentosSaudeMes: string;
    ocorrenciasConselhosTotal: number;
    ocorrenciasResolvidas: number;
    processosPendentesDespacho: number;
  };
  prioridadesImediatas30Dias: string[];
  obrasEProjetosEmCurso: {
    titulo: string;
    direcao: string;
    distrito: string;
    execucaoFinanceira: string;
    execucaoFisica: string;
    previsaoConclusao: string;
    status: string;
  }[];
}

export const OCORRENCIAS_CONSELHOS_INICIAIS: OcorrenciaConselho[] = [];

export const DOSSIER_TRANSICAO_PADRAO: DossierTransicaoData = {
  municipio: 'Cacuaco',
  provincia: 'Luanda',
  dataAtualizacao: 'Atualizado via base de dados municipal',
  populacaoEstimada: '0 habitantes',
  extensaoTerritorial: '571,3 km²',
  densidadePopulacional: '0 hab/km²',
  distritosComunas: [
    { nome: 'Cacuaco Sede', tipo: 'Distrito', sede: 'Palácio Municipal / Zona Histórica', populacaoAprox: '0' },
    { nome: 'Kikolo', tipo: 'Distrito', sede: 'Bairro Kikolo / Av. Deolinda Rodrigues', populacaoAprox: '0' },
    { nome: 'Mulenvos', tipo: 'Distrito', sede: 'Mulenvos de Baixo / Estrada de Catete', populacaoAprox: '0' }
  ],
  direcoesMunicipais: [
    { sigla: 'DME', nome: 'Direção Municipal da Educação', titular: 'Director Municipal de Educação', contacto: 'educacao@cacuaco.gov.ao', projetosAtivos: 0 },
    { sigla: 'DMS', nome: 'Direção Municipal da Saúde', titular: 'Director Municipal de Saúde', contacto: 'saude@cacuaco.gov.ao', projetosAtivos: 0 },
    { sigla: 'DMTTM', nome: 'Direção Municipal de Transportes, Tráfego e Mobilidade', titular: 'Director Municipal de Transportes', contacto: 'transportes@cacuaco.gov.ao', projetosAtivos: 0 },
    { sigla: 'DMIUH', nome: 'Direção de Infraestruturas, Urbanismo e Habitação', titular: 'Director Municipal de Infraestruturas', contacto: 'obras@cacuaco.gov.ao', projetosAtivos: 0 },
    { sigla: 'DMAGRS', nome: 'Direção do Ambiente, Gestão de Resíduos e Saneamento', titular: 'Director Municipal do Ambiente', contacto: 'ambiente@cacuaco.gov.ao', projetosAtivos: 0 },
    { sigla: 'DMEA', nome: 'Direção de Energia e Águas', titular: 'Director Municipal de Energia e Águas', contacto: 'energia.aguas@cacuaco.gov.ao', projetosAtivos: 0 },
    { sigla: 'DMPDEI', nome: 'Direção de Promoção Económica e Desenvolvimento', titular: 'Director de Promoção Económica', contacto: 'comercio@cacuaco.gov.ao', projetosAtivos: 0 },
    { sigla: 'DMAPP', nome: 'Direção da Agricultura, Pecuária e Pescas', titular: 'Director da Agricultura e Pescas', contacto: 'agricultura@cacuaco.gov.ao', projetosAtivos: 0 },
    { sigla: 'DMF', nome: 'Direção de Fiscalização e Segurança Comunitária', titular: 'Comandante da Fiscalização', contacto: 'fiscalizacao@cacuaco.gov.ao', projetosAtivos: 0 },
    { sigla: 'DMASCTJD', nome: 'Direção de Ação Social, Cultura e Juventude', titular: 'Director de Ação Social', contacto: 'social@cacuaco.gov.ao', projetosAtivos: 0 }
  ],
  indicadoresChave: {
    totalEscolas: 0,
    totalAlunos: '0 inscritos',
    totalProfessores: '0 docentes',
    totalUnidadesSaude: 0,
    atendimentosSaudeMes: '0 consultas',
    ocorrenciasConselhosTotal: 0,
    ocorrenciasResolvidas: 0,
    processosPendentesDespacho: 0
  },
  prioridadesImediatas30Dias: [],
  obrasEProjetosEmCurso: []
};

let conselhosCatalogoCache: Array<{ id: number | string; codigo?: string; sigla?: string; nome?: string }> = [];
let ocorrenciasConselhosCache: OcorrenciaConselho[] = [];

export const sincronizarOcorrenciasConselhosPhp = async (filtros: Record<string, any> = {}): Promise<OcorrenciaConselho[]> => {
  const res = await apiListarConselhosPhp(filtros);
  const conselhos = Array.isArray(res.data?.conselhos) ? res.data.conselhos : [];
  const rawOcorrencias = Array.isArray(res.data?.ocorrencias) ? res.data.ocorrencias : [];
  conselhosCatalogoCache = conselhos;
  const mapped = rawOcorrencias.map(mapOcorrenciaConselhoFromPhp) as OcorrenciaConselho[];
  ocorrenciasConselhosCache = mapped;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cacuaco_conselhos_changed', { detail: mapped }));
  }
  return mapped;
};

export const salvarOcorrenciaConselho = async (item: OcorrenciaConselho): Promise<OcorrenciaConselho> => {
  const catalogs = await getPhpCatalogos();
  if (conselhosCatalogoCache.length === 0) {
    const listRes = await apiListarConselhosPhp();
    conselhosCatalogoCache = Array.isArray(listRes.data?.conselhos) ? listRes.data.conselhos : [];
  }
  const payload = buildOcorrenciaConselhoPhpPayload(item, conselhosCatalogoCache, catalogs);
  const res = await apiSalvarOcorrenciaConselhoPhp(payload);
  const savedId = res.data?.id ? String(res.data.id) : item.id;
  const savedItem: OcorrenciaConselho = { ...item, id: savedId };
  const idx = ocorrenciasConselhosCache.findIndex(x => x.id === item.id || x.id === savedId);
  ocorrenciasConselhosCache =
    idx !== -1
      ? ocorrenciasConselhosCache.map((x, i) => (i === idx ? savedItem : x))
      : [savedItem, ...ocorrenciasConselhosCache];
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cacuaco_conselhos_changed', { detail: ocorrenciasConselhosCache }));
  }
  return savedItem;
};

export const eliminarOcorrenciaConselho = async (id: string | number): Promise<void> => {
  await apiEliminarOcorrenciaConselhoPhp(id);
  ocorrenciasConselhosCache = ocorrenciasConselhosCache.filter(x => x.id !== String(id));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cacuaco_conselhos_changed', { detail: ocorrenciasConselhosCache }));
  }
};

export const getStoredOcorrenciasConselhos = (): OcorrenciaConselho[] => {
  return ocorrenciasConselhosCache;
};

export const saveStoredOcorrenciasConselhos = (data: OcorrenciaConselho[]): void => {
  ocorrenciasConselhosCache = data;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cacuaco_conselhos_changed', { detail: data }));
  }
};

export const getStoredDossierTransicao = (): DossierTransicaoData => {
  return DOSSIER_TRANSICAO_PADRAO;
};
