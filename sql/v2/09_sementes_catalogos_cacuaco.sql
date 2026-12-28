-- =====================================================================
-- CACUACO DIGITAL — ETAPA 09: SEMENTES DE CATÁLOGOS TERRITORIAIS E SETORIAIS
-- Script 100% idempotente e não destrutivo (sem DROP / TRUNCATE / DELETE).
-- Dependência: executar após 08_dados_iniciais_indispensaveis.sql
-- =====================================================================

-- 1. Distritos e zonas administrativas de Cacuaco
INSERT INTO `distritos` (`codigo`, `nome`, `descricao`, `ativo`, `ordem`) VALUES
  ('sede',       'Cacuaco Sede',  'Centro histórico, administrativo e orla costeira do município', 1, 1),
  ('kikolo',     'Kikolo',        'Distrito urbano comercial de elevada densidade populacional',   1, 2),
  ('mulenvos',   'Mulenvos',      'Distrito urbano de expansão habitacional e infraestruturas',    1, 3),
  ('kifangondo', 'Kifangondo',    'Zona histórica estratégica junto ao vale do Bengo',             1, 4),
  ('funda',      'Funda',         'Comuna rural agrícola e piscatória de Cacuaco',                 1, 5),
  ('sequele',    'Sequele',       'Área urbana e centralidade habitacional',                      1, 6)
ON DUPLICATE KEY UPDATE
  `nome` = VALUES(`nome`),
  `descricao` = VALUES(`descricao`),
  `ativo` = VALUES(`ativo`),
  `ordem` = VALUES(`ordem`);

-- 2. Bairros vinculados aos respetivos distritos (resolve distrito_id por codigo)
INSERT INTO `bairros` (`distrito_id`, `nome`, `ativo`)
SELECT d.id, b.nome, 1
FROM `distritos` d
JOIN (
  SELECT 'sede' AS dist_codigo, 'Vila Sede' AS nome UNION ALL
  SELECT 'sede', 'Bairro Central' UNION ALL
  SELECT 'sede', 'Pescadores' UNION ALL
  SELECT 'sede', 'Paraíso' UNION ALL
  SELECT 'sede', 'Caminho de Ferro' UNION ALL
  SELECT 'sede', 'Cerâmica' UNION ALL
  SELECT 'sede', 'Porto Pesqueiro' UNION ALL
  SELECT 'sede', 'Baía' UNION ALL
  SELECT 'kikolo', 'Kikolo Centro' UNION ALL
  SELECT 'kikolo', 'Boa Esperança' UNION ALL
  SELECT 'kikolo', 'Quatro de Abril' UNION ALL
  SELECT 'kikolo', 'Ngola Kiluanje' UNION ALL
  SELECT 'kikolo', 'Mabunda' UNION ALL
  SELECT 'mulenvos', 'Mulenvos Centro' UNION ALL
  SELECT 'mulenvos', 'Mulenvos de Baixo' UNION ALL
  SELECT 'mulenvos', 'Mulenvos de Cima' UNION ALL
  SELECT 'mulenvos', 'Vidrul' UNION ALL
  SELECT 'mulenvos', 'Cuca' UNION ALL
  SELECT 'kifangondo', 'Kifangondo Sede' UNION ALL
  SELECT 'kifangondo', 'Ponte do Bengo' UNION ALL
  SELECT 'kifangondo', 'Alto da Batalha' UNION ALL
  SELECT 'funda', 'Funda Sede' UNION ALL
  SELECT 'funda', 'Kilunda' UNION ALL
  SELECT 'funda', 'Cabiri' UNION ALL
  SELECT 'sequele', 'Centralidade do Sequele' UNION ALL
  SELECT 'sequele', 'Cacimba' UNION ALL
  SELECT 'sequele', 'Kifuma'
) b ON b.dist_codigo = d.codigo
ON DUPLICATE KEY UPDATE `ativo` = VALUES(`ativo`);

-- 3. Categorias de Instituições e Equipamentos ligadas às 12 direções oficiais
INSERT INTO `categorias_instituicao` (`codigo`, `nome`, `grupo_setorial`, `direcao_padrao_id`, `ativo`)
SELECT c.codigo, c.nome, c.grupo_setorial, d.id, 1
FROM (
  SELECT 'escola'             AS codigo, 'Escola'                              AS nome, 'educacao'        AS grupo_setorial, 'educacao'     AS dir_codigo UNION ALL
  SELECT 'creche',            'Creche / Jardim de Infância',           'educacao',        'educacao'     UNION ALL
  SELECT 'instituto',         'Instituto Técnico / Médio',             'educacao',        'educacao'     UNION ALL
  SELECT 'hospital',          'Hospital',                              'saude',           'saude'        UNION ALL
  SELECT 'centro_saude',      'Centro de Saúde',                       'saude',           'saude'        UNION ALL
  SELECT 'posto_saude',       'Posto de Saúde',                        'saude',           'saude'        UNION ALL
  SELECT 'clinica',           'Clínica / Unidade Privada',             'saude',           'saude'        UNION ALL
  SELECT 'mercado',           'Mercado Municipal',                     'economia',        'promocao'     UNION ALL
  SELECT 'loja',              'Loja Comercial',                        'economia',        'promocao'     UNION ALL
  SELECT 'cantina',           'Cantina / Minimercado',                 'economia',        'promocao'     UNION ALL
  SELECT 'armazem',           'Armazém / Depósito',                    'economia',        'promocao'     UNION ALL
  SELECT 'restaurante',       'Restaurante / Lanchonete',              'economia',        'promocao'     UNION ALL
  SELECT 'empresa',           'Empresa / Prestador de Serviços',       'economia',        'promocao'     UNION ALL
  SELECT 'igreja',            'Igreja / Local de Culto',               'comunitario',     'promocao'     UNION ALL
  SELECT 'outro',             'Outro Estabelecimento',                 'geral',           'promocao'     UNION ALL
  SELECT 'orfanato',          'Centro de Acolhimento / Orfanato',      'social',          'social'       UNION ALL
  SELECT 'lar',               'Lar da Terceira Idade',                 'social',          'social'       UNION ALL
  SELECT 'centro_apoio',      'Centro de Apoio Social',                'social',          'social'       UNION ALL
  SELECT 'caridade',          'Instituição de Caridade',               'social',          'social'       UNION ALL
  SELECT 'associacao',        'Associação Comunitária',                'social',          'social'       UNION ALL
  SELECT 'abrigo',            'Abrigo Temporário',                     'social',          'social'       UNION ALL
  SELECT 'paragem',           'Paragem Oficial',                       'transportes',     'transportes'  UNION ALL
  SELECT 'terminal',          'Terminal Rodoviário',                   'transportes',     'transportes'  UNION ALL
  SELECT 'rota',              'Rota de Transporte',                    'transportes',     'transportes'  UNION ALL
  SELECT 'transportadora',    'Empresa Transportadora',                'transportes',     'transportes'  UNION ALL
  SELECT 'taxi',              'Praça de Táxi / Associação',            'transportes',     'transportes'  UNION ALL
  SELECT 'clube',             'Clube Desportivo',                      'cultura',         'cultura'      UNION ALL
  SELECT 'campo',             'Campo / Polidesportivo',                'cultura',         'cultura'      UNION ALL
  SELECT 'centro_cultural',   'Centro Cultural / Biblioteca',          'cultura',         'cultura'      UNION ALL
  SELECT 'turismo',           'Ponto Turístico / Orla',                'cultura',         'cultura'      UNION ALL
  SELECT 'centro_juvenil',    'Centro Comunitário Juvenil',            'cultura',         'cultura'      UNION ALL
  SELECT 'chafariz',          'Chafariz Comunitário',                  'energia',         'energia'      UNION ALL
  SELECT 'furo',              'Furo de Água Subterrânea',              'energia',         'energia'      UNION ALL
  SELECT 'reservatorio',      'Reservatório / Centro de Distribuição', 'energia',         'energia'      UNION ALL
  SELECT 'energia',           'Posto de Transformação / Cabine',       'energia',         'energia'      UNION ALL
  SELECT 'obra',              'Obra de Infraestrutura / Vias',         'infraestruturas', 'obras'        UNION ALL
  SELECT 'habitacao',         'Projeto Habitacional / Loteamento',     'infraestruturas', 'obras'        UNION ALL
  SELECT 'espaco_verde',      'Espaço Verde / Jardim Urbano',          'infraestruturas', 'obras'        UNION ALL
  SELECT 'saneamento',        'Ponto de Saneamento / Drenagem',        'infraestruturas', 'obras'        UNION ALL
  SELECT 'equipamento_urbano','Equipamento Urbano / Praça',            'infraestruturas', 'obras'        UNION ALL
  SELECT 'cooperativa',       'Cooperativa Agrícola',                  'agricultura',     'agricultura'  UNION ALL
  SELECT 'fazenda',           'Fazenda Agropecuária',                  'agricultura',     'agricultura'  UNION ALL
  SELECT 'produtor',          'Produtor Singular',                     'agricultura',     'agricultura'  UNION ALL
  SELECT 'pesca',             'Centro de Apoio à Pesca',               'agricultura',     'agricultura'  UNION ALL
  SELECT 'pecuaria',          'Unidade Pecuária / Criação',            'agricultura',     'agricultura'  UNION ALL
  SELECT 'estabelecimento',   'Estabelecimento Fiscalizado',           'fiscalizacao',    'fiscalizacao' UNION ALL
  SELECT 'processo',          'Processo / Auto Notificado',            'fiscalizacao',    'fiscalizacao'
) c
LEFT JOIN `direcoes` d ON d.codigo = c.dir_codigo
ON DUPLICATE KEY UPDATE
  `nome` = VALUES(`nome`),
  `grupo_setorial` = VALUES(`grupo_setorial`),
  `direcao_padrao_id` = VALUES(`direcao_padrao_id`),
  `ativo` = VALUES(`ativo`);

-- 4. Conselhos Municipais e Proteção Civil (base para conselhos_ocorrencias)
INSERT INTO `conselhos_municipais` (`codigo`, `nome`, `sigla`, `descricao`, `direcao_tutela_id`, `ativo`)
SELECT cm.codigo, cm.nome, cm.sigla, cm.descricao, d.id, 1
FROM (
  SELECT 'CMAC' AS codigo, 'Conselho Municipal de Auscultação e Concertação Social' AS nome, 'CMAC' AS sigla, 'Órgão consultivo de concertação social e participação comunitária' AS descricao, 'social' AS dir_codigo UNION ALL
  SELECT 'CACC', 'Conselho de Auscultação da Comunidade de Cacuaco', 'CACC', 'Fórum de auscultação dos bairros e distritos urbanos', 'social' UNION ALL
  SELECT 'CMPC', 'Comissão Municipal de Proteção Civil', 'CMPC', 'Prevenção, emergência, saneamento crítico e resposta a calamidades', 'fiscalizacao'
) cm
LEFT JOIN `direcoes` d ON d.codigo = cm.dir_codigo
ON DUPLICATE KEY UPDATE
  `nome` = VALUES(`nome`),
  `descricao` = VALUES(`descricao`),
  `direcao_tutela_id` = VALUES(`direcao_tutela_id`),
  `ativo` = VALUES(`ativo`);

-- 5. Configurações iniciais padrão do portal (INSERT IGNORE — nunca sobrescreve valores já editados)
INSERT IGNORE INTO `configuracoes_sistema` (`grupo`, `chave`, `valor`, `tipo_valor`, `publica`) VALUES
  ('portal', 'telefone_geral',         '+244 923 456 781 (Geral)',                                                        'texto', 1),
  ('portal', 'email_contacto',         'contacto@administracaocacuaco.gov.ao',                                            'email', 1),
  ('portal', 'horario_semana',         'Segunda a Sexta: 08h00 às 15h00',                                                 'texto', 1),
  ('portal', 'horario_fim_de_semana',  'Sábados e Domingos: Fechado',                                                     'texto', 1),
  ('portal', 'endereco_sede',          'Rua Direita de Cacuaco, Edifício Sede da Administração Municipal, Cacuaco, Luanda','texto', 1),
  ('portal', 'sede_endereco_resumido', 'Cacuaco Sede, Luanda',                                                            'texto', 1),
  ('portal', 'sede_google_maps_link',  'https://maps.google.com/?q=Administracao+Municipal+de+Cacuaco,+Luanda',           'url',   1);
