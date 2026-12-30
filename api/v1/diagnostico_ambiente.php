<?php
/**
 * DIAGNÓSTICO DE AMBIENTE PHP + PDO + EXTENSÕES + CATÁLOGOS MySQL (FASE 2)
 * GET /api/v1/diagnostico_ambiente.php
 * Nunca expõe credenciais, DSN, senhas ou variáveis sensíveis.
 */

require_once __DIR__ . '/auth_middleware.php';

requireHttpMethod(['GET']);

$remoteIp = trim((string)($_SERVER['REMOTE_ADDR'] ?? ''));
$isLocalLoopback = in_array($remoteIp, ['127.0.0.1', '::1'], true);

if (php_sapi_name() !== 'cli') {
    $user = authenticateRequest(false);
    if ($user === null) {
        if (APP_ENV !== 'development') {
            sendJsonResponse(false, 'Autenticação administrativa obrigatória neste ambiente.', null, 401);
        }
        if (!$isLocalLoopback) {
            sendJsonResponse(false, 'Acesso anónimo permitido apenas localmente em desenvolvimento.', null, 401);
        }
    } else {
        requirePermission($user, 'configuracoes', 'visualizar');
    }
}

$gdInfo = function_exists('gd_info') ? gd_info() : [];
$gdLoaded = extension_loaded('gd');
$gdWebp = $gdLoaded && (function_exists('imagewebp') || !empty($gdInfo['WebP Support']));

$modRewriteStatus = 'indeterminado';
if (function_exists('apache_get_modules')) {
    $mods = @apache_get_modules();
    if (is_array($mods)) {
        $modRewriteStatus = in_array('mod_rewrite', $mods, true) ? 'ativo' : 'inativo';
    }
}

$envChecks = [
    'php_version'       => PHP_VERSION,
    'php_version_ok'    => version_compare(PHP_VERSION, '8.1.0', '>='),
    'sapi'              => php_sapi_name(),
    'app_env'           => APP_ENV,
    'acesso_local'      => $isLocalLoopback || php_sapi_name() === 'cli',
    'config_local_php'  => defined('API_LOCAL_CONFIG_EXISTS') ? API_LOCAL_CONFIG_EXISTS : false,
    'dotenv_detectado'  => defined('API_DOTENV_EXISTS') ? API_DOTENV_EXISTS : false,
    'limites_php'       => [
        'upload_max_filesize' => (string)ini_get('upload_max_filesize'),
        'post_max_size'       => (string)ini_get('post_max_size'),
        'memory_limit'        => (string)ini_get('memory_limit'),
    ],
    'extensions'        => [
        'pdo'       => extension_loaded('pdo'),
        'pdo_mysql' => extension_loaded('pdo_mysql'),
        'fileinfo'  => extension_loaded('fileinfo'),
        'mbstring'  => extension_loaded('mbstring'),
        'json'      => extension_loaded('json'),
        'openssl'   => extension_loaded('openssl'),
        'gd'        => $gdLoaded,
        'gd_webp'   => $gdWebp,
    ],
    'apache_mod_rewrite'        => $modRewriteStatus,
    'auth_header_recebido'      => !empty($_SERVER['HTTP_AUTHORIZATION']) || !empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION']),
    'cookie_sessao_presente'    => !empty($_COOKIE[SESSION_COOKIE_NAME]),
    'cookie_csrf_presente'      => !empty($_COOKIE[CSRF_COOKIE_NAME]),
    'db_credenciais_definidas'  => (DB_HOST !== '' && DB_NAME !== '' && DB_USER !== ''),
    'uploads'                   => [
        'public_dir_exists'   => is_dir(UPLOAD_PUBLIC_DIR),
        'public_dir_writable' => is_dir(UPLOAD_PUBLIC_DIR) && is_writable(UPLOAD_PUBLIC_DIR),
        'private_dir_exists'  => is_dir(UPLOAD_PRIVATE_DIR),
        'private_dir_writable'=> is_dir(UPLOAD_PRIVATE_DIR) && is_writable(UPLOAD_PRIVATE_DIR),
    ],
];

$mysqlStatus = [
    'connected'            => false,
    'version'              => null,
    'charset'              => null,
    'total_esperadas'      => 0,
    'total_existentes'     => 0,
    'tabelas_em_falta'     => [],
    'tables'               => [],
    'catalogos'            => [],
    'teste_isolado_pronto' => false,
];

function classifyDatabaseError(Throwable $e): array
{
    $msg = $e->getMessage();
    if ($e instanceof RuntimeException && stripos($msg, 'incompleta') !== false) {
        return [
            'code'  => 'credenciais_incompletas',
            'error' => 'Variáveis DB_HOST, DB_NAME ou DB_USER não estão configuradas. Copie api/v1/config.local.php.example para api/v1/config.local.php.',
        ];
    }
    if ($e instanceof PDOException) {
        $driverCode = (int)($e->errorInfo[1] ?? 0);
        if ($driverCode === 1049 || stripos($msg, 'Unknown database') !== false) {
            return [
                'code'  => 'base_dados_inexistente',
                'error' => 'A base de dados configurada não existe no servidor MySQL/MariaDB.',
            ];
        }
        if ($driverCode === 1045 || stripos($msg, 'Access denied') !== false) {
            return [
                'code'  => 'acesso_negado',
                'error' => 'Credenciais MySQL recusadas pelo servidor (utilizador ou palavra-passe inválidos).',
            ];
        }
        if ($driverCode === 2002 || stripos($msg, 'refused') !== false || stripos($msg, 'No such file') !== false) {
            return [
                'code'  => 'ligacao_recusada',
                'error' => 'Não foi possível ligar ao serviço MySQL/MariaDB. Confirme se o módulo MySQL está ativo no XAMPP.',
            ];
        }
    }
    return [
        'code'  => 'erro_ligacao_mysql',
        'error' => 'Ligação ao MySQL indisponível ou não configurada.',
    ];
}

try {
    $db = getDatabaseConnection();
    $mysqlStatus['connected'] = true;
    $mysqlStatus['version'] = (string)$db->query('SELECT VERSION()')->fetchColumn();
    $mysqlStatus['charset'] = (string)$db->query('SELECT @@character_set_database')->fetchColumn();

    $targetTables = [
        'perfis_acesso',
        'modulos_sistema',
        'utilizadores',
        'utilizador_sessoes',
        'documentos',
        'configuracoes_sistema',
        'distritos',
        'bairros',
        'direcoes',
        'departamentos',
        'membros_governo',
        'categorias_instituicao',
        'instituicoes',
        'instituicao_detalhes_educacao',
        'instituicao_detalhes_saude',
        'instituicao_atributos',
        'servicos_catalogo',
        'infraestruturas_catalogo',
        'conselhos_municipais',
        'protocolos',
        'protocolo_convocatorias',
        'protocolo_entidade_rascunhos',
        'cadastramentos_comerciais',
        'pedidos_transporte',
        'agendamentos',
        'comunicados',
        'noticias',
        'eventos',
        'galeria_itens',
        'carrossel_slides',
        'faqs',
        'links_servicos_digitais',
        'programas_setoriais',
        'acoes_operacoes_setoriais',
        'avisos_setoriais',
        'indicadores_municipais',
        'conselhos_ocorrencias',
        'perfil_permissoes',
        'utilizador_permissoes_override',
        'instituicao_coordenador_ativo',
        'instituicao_servicos',
        'instituicao_infraestruturas',
        'documento_vinculos',
        'comunicado_destinatarios',
        'fluxo_aprovacoes',
        'protocolo_historico',
        'auditoria_logs',
        'notificacoes',
        'teste_comunicacao_fase2',
    ];

    $existingTables = $db->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
    $existingMap = array_flip(array_map('strval', $existingTables));

    $missing = [];
    foreach ($targetTables as $tbl) {
        $exists = isset($existingMap[$tbl]);
        $mysqlStatus['tables'][$tbl] = $exists;
        if (!$exists) {
            $missing[] = $tbl;
        }
    }
    $mysqlStatus['total_esperadas'] = count($targetTables);
    $mysqlStatus['total_existentes'] = count($targetTables) - count($missing);
    $mysqlStatus['tabelas_em_falta'] = $missing;
    $mysqlStatus['teste_isolado_pronto'] = !empty($mysqlStatus['tables']['teste_comunicacao_fase2']);

    $countTargets = [
        'perfis_acesso',
        'modulos_sistema',
        'perfil_permissoes',
        'direcoes',
        'categorias_instituicao',
        'distritos',
        'bairros',
        'conselhos_municipais',
        'utilizadores',
        'instituicoes',
        'protocolos',
        'noticias',
        'eventos',
        'galeria_itens',
        'faqs',
        'carrossel_slides',
    ];
    foreach ($countTargets as $tbl) {
        if (!empty($mysqlStatus['tables'][$tbl])) {
            $mysqlStatus['catalogos'][$tbl] = (int)$db->query("SELECT COUNT(*) FROM `{$tbl}`")->fetchColumn();
        }
    }
} catch (Throwable $e) {
    $classified = classifyDatabaseError($e);
    $mysqlStatus['connected'] = false;
    $mysqlStatus['error_code'] = $classified['code'];
    $mysqlStatus['error'] = $classified['error'];
}

$allExtensionsOk = $envChecks['php_version_ok']
    && $envChecks['extensions']['pdo']
    && $envChecks['extensions']['pdo_mysql']
    && $envChecks['extensions']['fileinfo']
    && $envChecks['extensions']['mbstring']
    && $envChecks['extensions']['json']
    && $envChecks['extensions']['openssl']
    && $envChecks['extensions']['gd']
    && $envChecks['extensions']['gd_webp'];

$schemaComplete = $mysqlStatus['connected'] && empty($mysqlStatus['tabelas_em_falta']);

sendJsonResponse(
    $allExtensionsOk && $mysqlStatus['connected'],
    $allExtensionsOk && $mysqlStatus['connected']
        ? ($schemaComplete
            ? 'Ambiente PHP + PDO + MySQL verificado com sucesso (esquema v2 completo).'
            : 'Ambiente PHP + PDO + MySQL ligado, mas existem tabelas em falta no esquema v2.')
        : 'Ambiente parcialmente preparado — verifique extensões PHP ou ligação MySQL.',
    [
        'ambiente' => $envChecks,
        'mysql'    => $mysqlStatus,
    ],
    ($allExtensionsOk && $mysqlStatus['connected']) ? 200 : 503
);
