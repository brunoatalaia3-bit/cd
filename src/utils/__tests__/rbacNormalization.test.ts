import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeNivelAcesso,
  normalizeDirecaoId,
  resolveDirecaoFromUser,
  resolveDirecaoConfigKey,
  setDirecoesCatalogCache,
  isModuleAllowed,
  filterDirectionsByScope,
  filterInstitutionsByScope,
  canCreateAccounts,
  canManageAccounts,
  isReadOnlyForDirecoesAndInstituicoes,
  type DirecaoCatalogEntry
} from '../rbac.ts';
import { normalizeUserFromPhp } from '../../services/phpContracts.ts';

const MYSQL_DIRECOES_CATALOG: DirecaoCatalogEntry[] = [
  { id: 1, codigo: 'educacao', slug: 'educacao', sigla: 'DME', nome: 'Direção Municipal da Educação' },
  { id: 2, codigo: 'saude', slug: 'saude', sigla: 'DMS', nome: 'Direção Municipal da Saúde' },
  { id: 3, codigo: 'transportes', slug: 'transportes', sigla: 'DMTTM', nome: 'Direção Municipal dos Transportes, Tráfego e Mobilidade' },
  { id: 4, codigo: 'promocao', slug: 'promocao', sigla: 'DMPDEI', nome: 'Direção Municipal de Promoção Económica e Desenvolvimento' }
];

const SAMPLE_DIRECTIONS = [
  { id: 'educacao', nome: 'Educação' },
  { id: 'saude', nome: 'Saúde' },
  { id: 'transportes', nome: 'Transportes' }
];

const SAMPLE_INSTITUTIONS = [
  { id: '10', categoria: 'escola', areaSetorial: 'Educação', direcao_id: 'educacao' },
  { id: '20', categoria: 'hospital', areaSetorial: 'Saúde', direcao_id: 'saude' },
  { id: '30', categoria: 'transporte', areaSetorial: 'Transportes', direcao_id: 'transportes' }
];

describe('Normalização Estrita de Perfis & Proteção RBAC', () => {
  beforeEach(() => {
    setDirecoesCatalogCache([]);
  });

  it('Francisco João (admin_geral): visão executiva global sem criação de contas', () => {
    const user = normalizeUserFromPhp({
      id: 1,
      nome: 'Francisco João',
      email: 'francisco@cacuaco.gov.ao',
      cargo: 'Administrador Municipal',
      perfil_codigo: 'admin_geral',
      ambito: 'municipio'
    });
    assert.equal(normalizeNivelAcesso(user.nivel), 'admin_geral');
    assert.equal(isModuleAllowed(user, 'dashboard'), true);
    assert.equal(isModuleAllowed(user, 'direcoes'), true);
    assert.equal(isModuleAllowed(user, 'utilizadores'), true);
    assert.equal(isModuleAllowed(user, 'configuracoes'), false);
    assert.equal(canCreateAccounts(user.nivel), false);
    assert.equal(isReadOnlyForDirecoesAndInstituicoes(user.nivel), true);
    assert.equal(filterDirectionsByScope(user, SAMPLE_DIRECTIONS).length, 3);
    assert.equal(filterInstitutionsByScope(user, SAMPLE_INSTITUTIONS).length, 3);
  });

  it('Bruno João (admin_tecnico / admin_auxiliar / admin_adjunto): exclusivo técnico, zero acesso a estrutura', () => {
    const variantes = ['admin_tecnico', '  ADMIN_TECNICO  ', 'admin_auxiliar', 'admin_adjunto', 'ADMINISTRADOR_TECNICO'];
    for (const rawPerfil of variantes) {
      assert.equal(normalizeNivelAcesso(rawPerfil), 'admin_auxiliar', `Variante falhou: ${rawPerfil}`);
      const user = normalizeUserFromPhp({
        id: 2,
        nome: 'Bruno João',
        email: 'bruno@cacuaco.gov.ao',
        cargo: 'Gestor de Direção Técnica', // cargo nunca deve sobrepor perfil_codigo
        perfil_codigo: rawPerfil,
        ambito: 'municipio'
      });
      assert.equal(user.nivel, 'admin_auxiliar');
      assert.equal(canCreateAccounts(user.nivel), true);
      assert.equal(canManageAccounts(user.nivel), true);

      // Permitidos para Admin Técnico
      assert.equal(isModuleAllowed(user, 'dashboard'), true);
      assert.equal(isModuleAllowed(user, 'utilizadores'), true);
      assert.equal(isModuleAllowed(user, 'servicos'), true);
      assert.equal(isModuleAllowed(user, 'protocolos'), true);

      // Bloqueados para Admin Técnico (nunca gerencia instituições/direções)
      for (const blocked of ['estrutura', 'direcoes', 'escolas', 'hospitais', 'transportes', 'promocao', 'configuracoes']) {
        assert.equal(isModuleAllowed(user, blocked), false, `Admin Técnico não deveria aceder a ${blocked}`);
      }

      // Mesmo com ambito='municipio', escopo de direções e instituições deve ser vazio
      assert.deepEqual(filterDirectionsByScope(user, SAMPLE_DIRECTIONS), []);
      assert.deepEqual(filterInstitutionsByScope(user, SAMPLE_INSTITUTIONS), []);
    }
  });

  it('Secretaria Geral: tramitação documental sem acesso a utilizadores nem configurações', () => {
    const user = normalizeUserFromPhp({
      id: 3,
      nome: 'Secretaria Geral',
      email: 'secretaria@cacuaco.gov.ao',
      perfil_codigo: 'secretaria_geral',
      ambito: 'municipio'
    });
    assert.equal(normalizeNivelAcesso(user.nivel), 'secretaria_geral');
    assert.equal(isModuleAllowed(user, 'dashboard'), true);
    assert.equal(isModuleAllowed(user, 'servicos'), true);
    assert.equal(isModuleAllowed(user, 'protocolos'), true);
    assert.equal(isModuleAllowed(user, 'utilizadores'), false);
    assert.equal(isModuleAllowed(user, 'configuracoes'), false);
  });

  it('Helena Carvalho (admin_plataforma): editorial e configurações, sem estrutura/escolas/hospitais', () => {
    const user = normalizeUserFromPhp({
      id: 4,
      nome: 'Helena Carvalho',
      email: 'helena@cacuaco.gov.ao',
      perfil_codigo: 'admin_plataforma',
      ambito: 'municipio'
    });
    assert.equal(normalizeNivelAcesso(user.nivel), 'admin_plataforma');
    assert.equal(isModuleAllowed(user, 'dashboard'), true);
    assert.equal(isModuleAllowed(user, 'comunicacao'), true);
    assert.equal(isModuleAllowed(user, 'noticias'), true);
    assert.equal(isModuleAllowed(user, 'configuracoes'), true);
    assert.equal(isModuleAllowed(user, 'estrutura'), false);
    assert.equal(isModuleAllowed(user, 'escolas'), false);
    assert.equal(isModuleAllowed(user, 'hospitais'), false);
  });

  it('Dra. Isabel Santos (Gestora de Saúde): resolve ID numérico via catálogo MySQL sem adivinhar', () => {
    const rawUser = {
      id: 5,
      nome: 'Dra. Isabel Santos',
      perfil_codigo: 'gestor_direcao',
      direcaoId: '2',
      direcaoNome: '',
      areaSetorial: ''
    };
    assert.equal(normalizeNivelAcesso(rawUser.perfil_codigo), 'gestor_direcao');

    // Sem catálogo carregado, nunca adivinha ID numérico "2"
    assert.equal(normalizeDirecaoId('2'), '');
    assert.equal(resolveDirecaoFromUser(rawUser), '');

    // Com catálogo real carregado, resolve corretamente para Saúde
    assert.equal(normalizeDirecaoId('2', MYSQL_DIRECOES_CATALOG), 'saude');
    assert.equal(resolveDirecaoFromUser(rawUser, MYSQL_DIRECOES_CATALOG), 'saude');
    assert.equal(resolveDirecaoConfigKey('2', MYSQL_DIRECOES_CATALOG), 'saude');

    // Também funciona via cache global carregado no login/sessão
    setDirecoesCatalogCache(MYSQL_DIRECOES_CATALOG);
    assert.equal(resolveDirecaoFromUser(rawUser), 'saude');
  });

  it('Prof. Manuel Kiala (Gestor de Educação): resolve ID numérico "1" via catálogo real', () => {
    const rawUser = {
      id: 6,
      nome: 'Prof. Manuel Kiala',
      perfil_codigo: 'gestor_direcao',
      direcaoId: '1'
    };
    assert.equal(resolveDirecaoFromUser(rawUser, MYSQL_DIRECOES_CATALOG), 'educacao');
    assert.equal(resolveDirecaoConfigKey('1', MYSQL_DIRECOES_CATALOG), 'educacao');
  });

  it('Eng. António Mateus (Gestor de Transportes): resolve ID numérico "3" via catálogo real', () => {
    const rawUser = {
      id: 7,
      nome: 'Eng. António Mateus',
      perfil_codigo: 'gestor_direcao',
      direcaoId: '3'
    };
    assert.equal(resolveDirecaoFromUser(rawUser, MYSQL_DIRECOES_CATALOG), 'transportes');
    assert.equal(resolveDirecaoConfigKey('3', MYSQL_DIRECOES_CATALOG), 'transportes');
  });

  it('Coordenadores de Instituição: estado pendente sem direção/instituição retorna vazio; vinculado resolve corretamente', () => {
    const coordPendente = normalizeUserFromPhp({
      id: 8,
      nome: 'Coordenador Pendente',
      perfil_codigo: 'coordenador_instituicao',
      direcao_id: null,
      instituicao_id: null,
      ambito: 'instituicao'
    });
    assert.equal(normalizeNivelAcesso(coordPendente.nivel), 'coordenador_instituicao');
    assert.equal(resolveDirecaoFromUser(coordPendente, MYSQL_DIRECOES_CATALOG), '');
    assert.deepEqual(filterInstitutionsByScope(coordPendente, SAMPLE_INSTITUTIONS), []);

    const coordEscola = normalizeUserFromPhp({
      id: 9,
      nome: 'Coordenador Escola',
      perfil_codigo: 'coordenador_instituicao',
      direcao_id: 1,
      instituicao_id: 10,
      ambito: 'instituicao'
    });
    assert.equal(resolveDirecaoFromUser(coordEscola, MYSQL_DIRECOES_CATALOG), 'educacao');
    assert.deepEqual(
      filterInstitutionsByScope(coordEscola, SAMPLE_INSTITUTIONS).map(i => i.id),
      ['10']
    );
  });

  it('Perfis desconhecidos ou malformados: bloqueio total e nunca escalam para admin_geral', () => {
    const invalidos: unknown[] = ['perfil_fantasma', '', null, undefined, 'super_root', 'diretor_falso'];
    for (const raw of invalidos) {
      assert.equal(normalizeNivelAcesso(raw), 'desconhecido');
      const fakeUser = {
        nivel: String(raw ?? '') as any,
        ambitoTipo: 'municipio' as const,
        direcaoId: '1'
      };
      for (const mod of ['dashboard', 'direcoes', 'estrutura', 'escolas', 'hospitais', 'utilizadores', 'configuracoes', 'servicos', 'protocolos']) {
        assert.equal(isModuleAllowed(fakeUser, mod), false, `Perfil inválido '${String(raw)}' não deveria aceder a ${mod}`);
      }
      assert.deepEqual(filterDirectionsByScope(fakeUser, SAMPLE_DIRECTIONS), []);
      assert.deepEqual(filterInstitutionsByScope(fakeUser, SAMPLE_INSTITUTIONS), []);
    }

    // normalizeUserFromPhp nunca assume 'gestor_direcao' se perfil_codigo faltar
    const semPerfil = normalizeUserFromPhp({
      id: 99,
      nome: 'Utilizador Sem Perfil',
      email: 'sem@cacuaco.gov.ao',
      cargo: 'Administrador Municipal'
    });
    assert.equal(semPerfil.nivel, '');
    assert.equal(normalizeNivelAcesso(semPerfil.nivel), 'desconhecido');
  });
});
