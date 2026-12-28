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
  normalizePortalImageUrl,
  type PhpCatalogs
} from '../phpContracts.ts';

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

  it('maps institution create/edit/read statuses bidirectionally', () => {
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

    const editPayload = buildInstitutionEditPayload({
      id: '25',
      status_operacional: 'Em Obras',
      approval_status: 'Aprovado'
    });
    assert.equal(editPayload.id, 25);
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

  it('builds news & events payloads and maps protocol edit direcao_destino_id', () => {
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
});
