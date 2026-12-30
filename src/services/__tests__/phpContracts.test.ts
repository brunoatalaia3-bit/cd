import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeUserFromPhp,
  normalizePhpPermissions,
  resolveInstitutionCatalogIds,
  buildInstitutionCreatePayload,
  buildInstitutionEditPayload,
  mapInstitutionFromPhp,
  buildComunicadoPhpPayload,
  mapComunicadoFromPhp,
  buildNewsPhpPayload,
  mapNewsFromPhp,
  buildEventPhpPayload,
  mapEventFromPhp,
  buildProtocolEditPayload,
  buildProtocolForwardPayload,
  mapCarrosselSlideFromPhp,
  buildCarrosselSlidePhpPayload,
  mapGaleriaItemFromPhp,
  buildGaleriaItemPhpPayload,
  mapFaqFromPhp,
  buildFaqPhpPayload,
  mapPhpEstatisticasToCards,
  normalizePortalImageUrl,
  resolveCatalogDirecaoId,
  resolveCatalogDistritoId,
  mapProgramaFromPhp,
  buildProgramaPhpPayload,
  mapOperacaoFromPhp,
  buildOperacaoPhpPayload,
  mapAvisoFromPhp,
  buildAvisoPhpPayload,
  mapOcorrenciaConselhoFromPhp,
  buildOcorrenciaConselhoPhpPayload,
  mapIndicadorFromPhp,
  buildIndicadorPhpPayload,
  mapLinkServicoFromPhp,
  buildLinkServicoPhpPayload,
  mapAuditoriaLogFromPhp,
  type PhpCatalogs
} from '../phpContracts.ts';
import {
  parseEnabledPhpModules,
  readCookieValue,
  buildCsrfHeaders
} from '../phpApiClient.ts';
import {
  getPortalBasePath,
  resolvePortalAssetUrl
} from '../../utils/portalPaths.ts';

const MOCK_CATALOGS: PhpCatalogs = {
  direcoes: [
    { id: 1, codigo: 'educacao', slug: 'educacao', nome: 'Direcção Municipal da Educação' },
    { id: 2, codigo: 'saude', slug: 'saude', nome: 'Direcção Municipal da Saúde' },
    { id: 4, codigo: 'promocao', slug: 'promocao', nome: 'Promoção Económica e Desenvolvimento' }
  ],
  categorias: [
    { id: 10, codigo: 'escola', nome: 'Escola', direcao_padrao_id: 1 },
    { id: 11, codigo: 'hospital', nome: 'Hospital', direcao_padrao_id: 2 },
    { id: 15, codigo: 'mercado', nome: 'Mercado Municipal', direcao_padrao_id: 4 }
  ],
  distritos: [
    { id: 1, codigo: 'sede', nome: 'Sede' },
    { id: 2, codigo: 'kicolo', nome: 'Kicolo' }
  ],
  bairros: [
    { id: 100, distrito_id: 1, nome: 'Vila Sede' },
    { id: 200, distrito_id: 2, nome: 'Boa Esperança' }
  ]
};

describe('PHP Auth & User Contract Adapters', () => {
  it('normalizes login.php camelCase user payload and matrix permissions', () => {
    const rawLoginUser = {
      id: 7,
      nome: 'Ana Paula Costa',
      email: 'ana.costa@cacuaco.gov.ao',
      cargo: 'Coordenadora Escolar',
      perfil: 'coordenador_instituicao',
      perfilNome: 'Coordenador de Instituição',
      ambito: 'instituicao',
      direcaoId: 1,
      departamentoId: null,
      instituicaoId: 42,
      coordenadorInstituicaoAtivaId: 42,
      mustChangePassword: false,
      permissoes: {
        instituicoes: { visualizar: true, editar: true, aprovar: false },
        comunicacoes: { visualizar: true, criar: true, despachar: true }
      }
    };

    const user = normalizeUserFromPhp(rawLoginUser);
    assert.equal(user.id, 7);
    assert.equal(user.nome, 'Ana Paula Costa');
    assert.equal(user.nivel, 'coordenador_instituicao');
    assert.equal(user.nivel_acesso, 'coordenador_instituicao');
    assert.equal(user.ambitoTipo, 'instituicao');
    assert.equal(user.direcaoId, '1');
    assert.equal(user.instituicaoDesignada, '42');
    assert.deepEqual(user.instituicoesIds, ['42']);
    assert.ok(user.permissoes.includes('visualizar'));
    assert.ok(user.permissoes.includes('editar'));
    assert.ok(user.permissoes.includes('criar'));
    assert.ok(!user.permissoes.includes('aprovar'));
    assert.deepEqual(user.modulosAutorizados, ['instituicoes', 'comunicacoes']);
  });

  it('normalizes auth/listar.php snake_case user rows consistently', () => {
    const row = {
      id: 3,
      nome: 'Carlos Alberto',
      email: 'carlos@cacuaco.gov.ao',
      cargo: 'Director da Educação',
      ambito: 'direcao',
      direcao_id: 1,
      coordenador_instituicao_ativa_id: null,
      estado: 'ativo',
      must_change_password: 1,
      perfil: 'gestor_direcao'
    };

    const user = normalizeUserFromPhp(row);
    assert.equal(user.nivel, 'gestor_direcao');
    assert.equal(user.direcaoId, '1');
    assert.equal(user.status, 'Ativa');
    assert.equal(user.mustChangePassword, true);
  });

  it('falls back safely to visualizar when permission matrix is empty', () => {
    const parsed = normalizePhpPermissions({});
    assert.deepEqual(parsed.permissoes, ['visualizar']);
    assert.deepEqual(parsed.modulosAutorizados, ['todas']);
  });

  it('normalizes PHP perfil admin_tecnico to frontend role admin_auxiliar', () => {
    const user = normalizeUserFromPhp({
      id: 11,
      nome: 'Bruno João',
      email: 'bruno@cacuaco.gov.ao',
      perfil_codigo: 'admin_tecnico',
      ambito: 'municipio'
    });
    assert.equal(user.nivel, 'admin_auxiliar');
    assert.equal(user.nivel_acesso, 'admin_auxiliar');
  });
});

describe('Institution Numeric ID Resolution & Payloads', () => {
  it('resolves categoria_id, direcao_id, distrito_id, and matching bairro_id from text fields', () => {
    const res = resolveInstitutionCatalogIds(
      {
        nome: 'Escola Primária N.º 5001',
        categoria: 'escola',
        direcaoId: 'dme',
        localizacao: {
          distrito: 'Sede',
          bairro: 'Vila Sede',
          rua: 'Rua Principal'
        }
      },
      MOCK_CATALOGS
    );

    assert.equal(res.ok, true);
    assert.deepEqual(res.ids, {
      categoria_id: 10,
      direcao_id: 1,
      distrito_id: 1,
      bairro_id: 100
    });
  });

  it('supports Kikolo and Vila Sede aliases consistently', () => {
    const kikoloRes = resolveInstitutionCatalogIds(
      {
        nome: 'Posto Médico Kikolo',
        categoria: 'hospital',
        localizacao: { distrito: 'Kikolo', bairro: 'Boa Esperança' }
      },
      MOCK_CATALOGS
    );
    assert.equal(kikoloRes.ok, true);
    assert.equal(kikoloRes.ids?.distrito_id, 2);
    assert.equal(kikoloRes.ids?.bairro_id, 200);

    const vilaRes = resolveInstitutionCatalogIds(
      {
        nome: 'Escola Vila Sede',
        categoria: 'escola',
        localizacao: { distrito: 'Vila Sede', bairro: 'Vila Sede' }
      },
      MOCK_CATALOGS
    );
    assert.equal(vilaRes.ok, true);
    assert.equal(vilaRes.ids?.distrito_id, 1);
    assert.equal(vilaRes.ids?.bairro_id, 100);
  });

  it('ignores bairro from a different distrito and fails clearly when catalog IDs are missing', () => {
    const validWrongBairro = resolveInstitutionCatalogIds(
      {
        nome: 'Hospital Geral',
        categoria: 'hospital',
        localizacao: { distrito: 'Kicolo', bairro: 'Vila Sede' }
      },
      MOCK_CATALOGS
    );
    assert.equal(validWrongBairro.ok, true);
    assert.equal(validWrongBairro.ids?.direcao_id, 2);
    assert.equal(validWrongBairro.ids?.distrito_id, 2);
    assert.equal(validWrongBairro.ids?.bairro_id, null);

    const invalid = resolveInstitutionCatalogIds(
      {
        nome: 'Sem Distrito',
        categoria: 'desconhecida',
        localizacao: { distrito: 'Inexistente' }
      },
      MOCK_CATALOGS
    );
    assert.equal(invalid.ok, false);
    assert.ok(invalid.missingFields.includes('categoria_id'));
    assert.ok(invalid.missingFields.includes('distrito_id'));
  });

  it('maps institution create/edit/read statuses and nested sector details bidirectionally', () => {
    const createPayload = buildInstitutionCreatePayload(
      {
        nome: 'Mercado Central',
        tipo_gestao: 'publica',
        approval_status: 'Publicado',
        localizacao: { distrito: 'Sede', bairro: 'Vila Sede', rua: 'Rua 1' },
        contactos: { telefone: '+244900000', email: 'm@cacuaco.gov.ao', horario_atendimento: '07-17' },
        director: { nome: 'João Silva', cargo: 'Administrador do Mercado' }
      },
      { categoria_id: 15, direcao_id: 4, distrito_id: 1, bairro_id: 100 }
    );

    assert.equal(createPayload.estado_aprovacao, 'publicada');
    assert.equal(createPayload.categoria_id, 15);
    assert.equal(createPayload.director_nome, 'João Silva');

    const editPayload = buildInstitutionEditPayload(
      {
        id: '25',
        categoria: 'escola',
        localizacao: { distrito: 'Vila Sede', bairro: 'Vila Sede' },
        foto_fachada_doc_id: 301,
        foto_director_doc_id: 302,
        detalhes_educacao: { total_salas: 12, total_alunos: 480, total_professores: 24 },
        detalhes_saude: { total_camas: 0, capacidade_diaria: 0 },
        documento_vinculos: [{ documento_id: 303, papel_anexo: 'anexo_geral' }],
        status_operacional: 'Em Obras',
        approval_status: 'Aprovado'
      },
      MOCK_CATALOGS
    );
    assert.equal(editPayload.id, 25);
    assert.equal(editPayload.categoria_id, 10);
    assert.equal(editPayload.direcao_id, 1);
    assert.equal(editPayload.distrito_id, 1);
    assert.equal(editPayload.bairro_id, 100);
    assert.equal(editPayload.foto_fachada_doc_id, 301);
    assert.equal(editPayload.foto_director_doc_id, 302);
    assert.deepEqual(editPayload.detalhes_educacao, { total_salas: 12, total_alunos: 480, total_professores: 24 });
    assert.deepEqual(editPayload.detalhes_saude, { total_camas: 0, capacidade_diaria: 0 });
    assert.deepEqual(editPayload.documento_vinculos, [{ documento_id: 303, papel_anexo: 'anexo_geral' }]);
    assert.equal(editPayload.estado_operacional, 'em_obras');
    assert.equal(editPayload.estado_aprovacao, 'aprovada');

    const mapped = mapInstitutionFromPhp({
      id: 25,
      nome: 'Mercado Central',
      categoria_codigo: 'mercado',
      direcao_id: 4,
      direcao_nome: 'Promoção Económica',
      distrito_nome: 'Sede',
      bairro_nome: 'Vila Sede',
      estado_operacional: 'em_obras',
      estado_aprovacao: 'publicada'
    });
    assert.equal(mapped.status_operacional, 'Em Obras');
    assert.equal(mapped.approval_status, 'Publicado');
  });
});

describe('Comunicados, Noticias, Eventos & Protocolos Contracts', () => {
  it('builds valid comunicados/criar.php payload with destinatarios[]', () => {
    const built = buildComunicadoPhpPayload(
      {
        assunto: 'Ofício 012/2026',
        mensagem: 'Reunião setorial amanhã às 09h00.',
        canal: 'sms',
        urgencia: 'urgente',
        direcaoDestinoId: 'dme'
      },
      MOCK_CATALOGS
    );

    assert.equal(built.ok, true);
    assert.equal(built.payload?.canal, 'sms_interna');
    assert.equal(built.payload?.prioridade, 'urgente');
    assert.deepEqual(built.payload?.destinatarios, [{ tipo_destino: 'direcao', direcao_id: 1 }]);
  });

  it('rejects comunicado without resolvable destinatarios instead of sending malformed body', () => {
    const invalid = buildComunicadoPhpPayload({
      assunto: 'Teste',
      mensagem: 'Conteúdo',
      direcaoDestinoId: 'inexistente'
    }, MOCK_CATALOGS);
    assert.equal(invalid.ok, false);
  });

  it('maps comunicado meu_destinatario_id & estado_leitura for marcar_lido.php', () => {
    const mapped = mapComunicadoFromPhp({
      id: 99,
      assunto: 'Circular',
      mensagem: 'Texto',
      canal: 'sms_interna',
      meu_destinatario_id: 501,
      meu_estado_leitura: 'nao_lido'
    });
    assert.equal(mapped.meuDestinatarioId, 501);
    assert.equal(mapped.lido, false);
  });

  it('builds news & events payloads and maps protocol edit & transactional forward payloads', () => {
    const newsPayload = buildNewsPhpPayload({
      id: '12',
      title: 'Nova Escola',
      summary: 'Resumo curto',
      content: 'Conteúdo completo',
      imagem_doc_id: 88,
      status: 'Publicado'
    });
    assert.equal(newsPayload.imagem_capa_doc_id, 88);
    assert.equal(newsPayload.estado, 'publicado');

    const mappedNews = mapNewsFromPhp({
      id: 12,
      titulo: 'Nova Escola',
      resumo: 'Resumo',
      conteudo: 'Corpo',
      imagem_url: 'uploads/noticias/foto.webp',
      estado: 'publicado'
    });
    assert.equal(mappedNews.imagem, '/uploads/noticias/foto.webp');

    const eventPayload = buildEventPhpPayload({
      titulo: 'Feira Municipal',
      descricao: 'Feira aberta',
      data: '25/08/2026',
      hora: '09:00',
      local: 'Praça da Vila',
      docId: 55
    });
    assert.equal(eventPayload.data_evento, '2026-08-25');
    assert.equal(eventPayload.imagem_doc_id, 55);

    const mappedEvent = mapEventFromPhp({
      id: 5,
      titulo: 'Feira Municipal',
      descricao: 'Feira aberta',
      data_evento: '2026-08-25',
      hora_evento: '09:00',
      local_evento: 'Praça da Vila',
      estado: 'publicado'
    });
    assert.equal(mappedEvent.status, 'Publicado');

    const protEdit = buildProtocolEditPayload(
      { id: '19', status: 'Encaminhado', direcaoDestinoId: 'saude', respostaOficial: 'Encaminhado à Saúde.' },
      { encaminhado: 'encaminhado' },
      MOCK_CATALOGS
    );
    assert.equal(protEdit.direcao_destino_id, 2);
    assert.equal(protEdit.estado, 'encaminhado');

    const forwardSec = buildProtocolForwardPayload(
      {
        protocoloId: 44,
        destinoId: 'secretaria_geral',
        observacao: 'Submeter para despacho',
        urgencia: 'alta'
      },
      MOCK_CATALOGS
    );
    assert.equal(forwardSec.id, 44);
    assert.equal(forwardSec.estado_destino, 'encaminhado_secretaria_geral');
    assert.equal(forwardSec.prioridade, 'alta');

    const forwardDir = buildProtocolForwardPayload(
      {
        protocoloCodigo: 'CAC-2026-0009',
        destinoId: 'saude',
        observacao: 'Vistoria sanitária'
      },
      MOCK_CATALOGS
    );
    assert.equal(forwardDir.numero_protocolo, 'CAC-2026-0009');
    assert.equal(forwardDir.direcao_destino_id, 2);
    assert.equal(forwardDir.estado_destino, 'encaminhado');
  });
});

describe('Phase 2 Carrossel, Galeria, FAQs, Estatísticas & Auth/Module Helpers', () => {
  it('maps Carrossel slides bidirectionally', () => {
    const payload = buildCarrosselSlidePhpPayload({
      id: '8',
      tag: 'Infraestruturas',
      title: 'Nova Via Estruturante',
      subtitle: 'Ligação Kicolo — Vila Sede',
      foco: 'object-center',
      docId: 91,
      ordem: 2,
      ativo: true
    });
    assert.equal(payload.id, 8);
    assert.equal(payload.imagem_doc_id, 91);
    assert.equal(payload.etiqueta, 'Infraestruturas');

    const mapped = mapCarrosselSlideFromPhp({
      id: 8,
      etiqueta: 'Infraestruturas',
      titulo: 'Nova Via Estruturante',
      subtitulo: 'Ligação Kicolo — Vila Sede',
      imagem_url: '/api/v1/documentos/download.php?uuid=slide-8&inline=1',
      imagem_doc_id: 91,
      foco_enquadramento: 'object-center',
      ordem: 2,
      ativo: 1
    });
    assert.equal(mapped.id, '8');
    assert.equal(mapped.imagem_doc_id, 91);
    assert.equal(mapped.ativo, true);
    assert.equal(mapped.image, '/api/v1/documentos/download.php?uuid=slide-8&inline=1');
  });

  it('maps Galeria items & FAQs bidirectionally', () => {
    const galPayload = buildGaleriaItemPhpPayload({
      titulo: 'Mercado Renovado',
      categoria: 'Infraestruturas',
      origem: 'Gabinete de Comunicação',
      docId: 120,
      status: 'Publicado',
      data: '15/09/2026'
    });
    assert.equal(galPayload.imagem_doc_id, 120);
    assert.equal(galPayload.estado, 'publicado');
    assert.equal(galPayload.data_registo, '2026-09-15');

    const mappedGal = mapGaleriaItemFromPhp({
      id: 14,
      titulo: 'Mercado Renovado',
      categoria: 'Infraestruturas',
      origem_texto: 'Gabinete de Comunicação',
      imagem_url: '/api/v1/documentos/download.php?uuid=gal-14&inline=1',
      imagem_doc_id: 120,
      estado: 'pendente_revisao'
    });
    assert.equal(mappedGal.status, 'Pendente_Revisao');
    assert.equal(mappedGal.imagem_doc_id, 120);

    const faqPayload = buildFaqPhpPayload({
      id: '3',
      question: 'Como consultar protocolo?',
      answer: 'Aceda à aba Protocolos e informe o código.',
      category: 'Protocolos',
      ordem: 1,
      status: 'Publicado'
    });
    assert.equal(faqPayload.id, 3);
    assert.equal(faqPayload.pergunta, 'Como consultar protocolo?');
    assert.equal(faqPayload.estado, 'publicado');

    const mappedFaq = mapFaqFromPhp({
      id: 3,
      pergunta: 'Como consultar protocolo?',
      resposta: 'Aceda à aba Protocolos e informe o código.',
      categoria: 'Protocolos',
      ordem: 1,
      estado: 'rascunho'
    });
    assert.equal(mappedFaq.status, 'Rascunho');
    assert.equal(mappedFaq.question, 'Como consultar protocolo?');
  });

  it('maps PHP estatisticas payload into Home KPI cards', () => {
    const cards = mapPhpEstatisticasToCards({
      total_escolas: 42,
      total_saude: 18,
      total_cadastramentos: 310,
      total_protocolos: 75,
      total_instituicoes: 89
    });
    assert.equal(cards.length, 5);
    assert.deepEqual(
      cards.map(c => ({ count: c.count, iconName: c.iconName })),
      [
        { count: '42', iconName: 'GraduationCap' },
        { count: '18', iconName: 'HeartPulse' },
        { count: '310', iconName: 'Store' },
        { count: '75', iconName: 'FileCheck' },
        { count: '89', iconName: 'Hammer' }
      ]
    );
  });

  it('enforces exclusive PHP API activation & builds CSRF headers safely', () => {
    const fullPhp = parseEnabledPhpModules();
    assert.equal(fullPhp.has('all'), true);

    assert.equal(readCookieValue('cacuaco_csrf', 'foo=1; cacuaco_csrf=abc%3D123; bar=2'), 'abc=123');
    assert.deepEqual(buildCsrfHeaders('GET', 'cacuaco_csrf=tok123'), {});
    assert.deepEqual(buildCsrfHeaders('POST', 'cacuaco_csrf=tok123'), {
      'X-Requested-With': 'XMLHttpRequest',
      'X-CSRF-Token': 'tok123'
    });
  });
});

describe('Image URL Normalization (Zero External Fallback Domain)', () => {
  it('strips legacy cacuaco.gt.tc URL into safe relative path and rejects blobs/remote URLs', () => {
    assert.equal(normalizePortalImageUrl('https://cacuaco.gt.tc/uploads/foto.webp'), '/uploads/foto.webp');
    assert.equal(normalizePortalImageUrl('blob:http://localhost:3000/abc-123'), '');
    assert.equal(normalizePortalImageUrl('https://external-site.example/random.jpg'), '');
    assert.equal(normalizePortalImageUrl('/api/v1/documentos/download.php?uuid=1234&inline=1'), '/api/v1/documentos/download.php?uuid=1234&inline=1');
    assert.equal(normalizePortalImageUrl('src/assets/images/logo.png'), '/logo.png');
  });

  it('resolves asset and API paths cleanly for root and XAMPP subfolder deployments', () => {
    assert.equal(getPortalBasePath('/'), '/');
    assert.equal(getPortalBasePath('/cacuaco_digital_php_mysql/'), '/cacuaco_digital_php_mysql/');
    assert.equal(getPortalBasePath('/cacuaco_digital_php_mysql'), '/cacuaco_digital_php_mysql/');
    assert.equal(getPortalBasePath('/cacuaco_digital_php_mysql/index.html'), '/cacuaco_digital_php_mysql/');

    assert.equal(
      resolvePortalAssetUrl('/IMG-20260703-WA0032.webp', '/cacuaco_digital_php_mysql/'),
      '/cacuaco_digital_php_mysql/IMG-20260703-WA0032.webp'
    );
    assert.equal(
      resolvePortalAssetUrl('/assets/aistudio/image_768eb6df.png', '/cacuaco_digital_php_mysql/'),
      '/cacuaco_digital_php_mysql/assets/aistudio/image_768eb6df.png'
    );
    assert.equal(
      resolvePortalAssetUrl('/api/v1', '/cacuaco_digital_php_mysql/'),
      '/cacuaco_digital_php_mysql/api/v1'
    );
    assert.equal(
      resolvePortalAssetUrl('/cacuaco_digital_php_mysql/uploads/foto.webp', '/cacuaco_digital_php_mysql/'),
      '/cacuaco_digital_php_mysql/uploads/foto.webp'
    );
    assert.equal(
      resolvePortalAssetUrl('data:image/png;base64,AAA', '/cacuaco_digital_php_mysql/'),
      'data:image/png;base64,AAA'
    );
    assert.equal(
      resolvePortalAssetUrl('/IMG-20260703-WA0032.webp', '/'),
      '/IMG-20260703-WA0032.webp'
    );
  });

  it('enforces all sector modules under exclusive PHP/MySQL mode', () => {
    const full = parseEnabledPhpModules();
    assert.equal(full.has('all'), true);
  });

  it('maps sector modules (programas, operacoes, avisos, conselhos, indicadores, links_servicos, auditoria)', () => {
    assert.equal(resolveCatalogDirecaoId(MOCK_CATALOGS, 'DME'), 1);
    assert.equal(resolveCatalogDirecaoId(MOCK_CATALOGS, 'saude'), 2);
    assert.equal(resolveCatalogDistritoId(MOCK_CATALOGS, 'Cacuaco Sede'), MOCK_CATALOGS.distritos[0] ? Number(MOCK_CATALOGS.distritos[0].id) : null);

    const progPayload = buildProgramaPhpPayload(
      { id: 'proj-1', nome: 'Reabilitação Escolar', descricao: '24 salas', estado: 'Em Execução', dataInicio: '2026-03-01', dataFimEstimada: '2026-12-31', orcamentoKz: '120.000.000 Kz', visibilidade: 'publico' },
      1
    );
    assert.equal(progPayload.direcao_id, 1);
    assert.equal(progPayload.estado, 'ativo');
    assert.equal(progPayload.orcamento_kz, 120000000);
    const progMapped = mapProgramaFromPhp({ id: 7, direcao_id: 1, titulo: 'Reabilitação Escolar', estado: 'concluido', orcamento_kz: 500000, visibilidade: 'publico' });
    assert.equal(progMapped.id, '7');
    assert.equal(progMapped.estado, 'Concluído');
    assert.equal(progMapped.percentualExecucao, 100);

    const opPayload = buildOperacaoPhpPayload(
      { id: 'oc-1', titulo: 'Vistoria Mercado', descricao: 'Ação fiscal', localOuInstituicao: 'Kikolo', estado: 'Em Execução', visibilidade: 'interno', dataRegisto: '2026-09-01' },
      4,
      { tipoOperacao: 'fiscalizacao' }
    );
    assert.equal(opPayload.tipo_operacao, 'fiscalizacao');
    assert.equal(opPayload.estado, 'em_curso');
    const opMapped = mapOperacaoFromPhp({ id: 9, direcao_id: 4, titulo: 'Vistoria Mercado', estado: 'concluida', visibilidade: 'restrito', progresso_pct: 100 });
    assert.equal(opMapped.estado, 'Resolvido');
    assert.equal(opMapped.visibilidade, 'operacional');

    const avisoPayload = buildAvisoPhpPayload({ titulo: 'Corte programado', conteudo: 'Manutenção rede', prioridade: 'urgente', estado: 'publicado' }, 2);
    assert.equal(avisoPayload.prioridade, 'urgente');
    assert.equal(mapAvisoFromPhp({ id: 3, direcao_id: 2, titulo: 'Aviso', conteudo: 'Texto', prioridade: 'alta', estado: 'publicado', visibilidade: 'interno' }).visibilidade, 'interno');

    const conselhos = [{ id: 1, codigo: 'CMAC', sigla: 'CMAC' }, { id: 2, codigo: 'CACC', sigla: 'CACC' }];
    const consPayload = buildOcorrenciaConselhoPhpPayload(
      { id: 'oc-001', codigo: 'OC-CMAC-001', tipoConselho: 'CMAC', assunto: 'PT elétrico', descricao: 'Alagamento', prioridade: 'Urgente', estado: 'Em_Intervencao', direcaoSigla: 'DMS', data: '02/09/2026' },
      conselhos,
      MOCK_CATALOGS
    );
    assert.equal(consPayload.conselho_id, 1);
    assert.equal(consPayload.prioridade, 'critica');
    assert.equal(consPayload.data_auscultacao, '2026-09-02');
    assert.equal(mapOcorrenciaConselhoFromPhp({ id: 12, conselho_codigo: 'CMAC', titulo: 'PT elétrico', prioridade: 'critica', estado: 'em_intervencao' }).prioridade, 'Urgente');

    const indPayload = buildIndicadorPhpPayload({ id: 'ind-alunos', label: 'Alunos Inscritos', valor: '1.250', unidade: 'alunos', tipo: 'publico' }, 1);
    assert.equal(indPayload.valor_base, 1250);
    assert.equal(mapIndicadorFromPhp({ chave: 'ind_alunos', rotulo: 'Alunos', valor_base: 1250, visibilidade: 'interno' }).tipo, 'interno');

    const linkPayload = buildLinkServicoPhpPayload({ codigo: 'sepe', grupo: 'secretaria_geral', titulo: 'SEPE', urlDestino: 'https://sepe.gov.ao/', tipoCartao: 'link_externo', ordem: 2, ativo: true });
    assert.equal(linkPayload.url_destino, 'https://sepe.gov.ao/');
    assert.equal(mapLinkServicoFromPhp({ codigo: 'sepe', grupo: 'secretaria_geral', titulo: 'SEPE', url_destino: 'https://sepe.gov.ao/', ativo: 1 }).ativo, true);

    const logMapped = mapAuditoriaLogFromPhp({ id: 55, utilizador_nome: 'Admin', acao: 'ACESSO_BLOQUEADO', modulo: 'auth', resumo: 'Tentativa inválida', ip_origem: '127.0.0.1', criado_em: '2026-09-05 14:22:00' });
    assert.equal(logMapped.estado, 'Bloqueado');
    assert.equal(logMapped.hora, '14:22');
  });

  it('preserves PHP thumbnail download URLs and rejects external stock photo hosts', () => {
    assert.equal(
      normalizePortalImageUrl('/api/v1/documentos/download.php?uuid=1234&inline=1&thumb=1'),
      '/api/v1/documentos/download.php?uuid=1234&inline=1&thumb=1'
    );
    assert.equal(normalizePortalImageUrl('https://images.unsplash.com/photo-12345'), '');
    assert.equal(normalizePortalImageUrl('https://images.pexels.com/photos/12345/pexels.jpeg'), '');
    assert.equal(normalizePortalImageUrl('https://picsum.photos/800/600'), '');
  });
});
