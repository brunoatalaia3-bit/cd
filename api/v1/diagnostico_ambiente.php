<?php
/**
 * DIAGNÓSTICO DE AMBIENTE PHP + PDO + EXTENSÕES + CATÁLOGOS MySQL (FASE 2)
 * GET /api/v1/diagnostico_ambiente.php
 * Nunca expõe credenciais, DSN, senhas ou variáveis sensíveis.
 */

require_once __DIR__ . '/auth_middleware.php';

requireHttpMethod(['GET']);

if (php_sapi_name() !== 'cli') {
    $user = authenticateRequest(false);
    if ($user === null) {
        if (APP_ENV !== 'development') {
            sendJsonResponse(false, 'Autenticação administrativa obrigatória neste ambiente.', null, 401);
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
    'extensions'        => [
        'pdo'       => extension_loaded('pdo'),
        'pdo_mysql' => extension_loaded('pdo_mysql'),
        'fileinfo'  => extension_loaded('fileinfo'),
        'mbstring'  => extension_loaded('mbstring'),
        'gd'        => $gdLoaded,
        'gd_webp'   => $gdWebp,
    ],
    'apache_mod_rewrite'        => $modRewriteStatus,
    'auth_header_recebido'      => !empty($_SERVER['HTTP_AUTHORIZATION']) || !empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION']),
    'cookie_sessao_presente'    => !empty($_COOKIE[SESSION_COOKIE_NAME]),
    'db_credenciais_definidas'  => (DB_HOST !== '' && DB_NAME !== '' && DB_USER !== ''),
    'uploads'                   => [
        'public_dir_exists'   => is_dir(UPLOAD_PUBLIC_DIR),
        'public_dir_writable' => is_dir(UPLOAD_PUBLIC_DIR) && is_writable(UPLOAD_PUBLIC_DIR),
        'private_dir_exists'  => is_dir(UPLOAD_PRIVATE_DIR),
        'private_dir_writable'=> is_dir(UPLOAD_PRIVATE_DIR) && is_writable(UPLOAD_PRIVATE_DIR),
    ],
];

$mysqlStatus = [
    'connected' => false,
    'version'   => null,
    'charset'   => null,
    'tables'    => [],
    'catalogos' => [],
    'teste_isolado_pronto' => false,
];

try {
    $db = getDatabaseConnection();
    $mysqlStatus['connected'] = true;
    $mysqlStatus['version'] = (string)$db->query('SELECT VERSION()')->fetchColumn();
    $mysqlStatus['charset'] = (string)$db->query('SELECT @@character_set_database')->fetchColumn();

    $targetTables = [
        'perfis_acesso',
        'modulos_sistema',
        'direcoes',
        'categorias_instituicao',
        'distritos',
        'bairros',
        'conselhos_municipais',
        'utilizadores',
        'utilizador_sessoes',
        'instituicoes',
        'protocolos',
        'noticias',
        'eventos',
        'galeria_itens',
        'carrossel_slides',
        'faqs',
        'documentos',
        'teste_comunicacao_fase2',
    ];

    $existingTables = $db->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
    $existingMap = array_flip(array_map('strval', $existingTables));

    foreach ($targetTables as $tbl) {
        $mysqlStatus['tables'][$tbl] = isset($existingMap[$tbl]);
    }
    $mysqlStatus['teste_isolado_pronto'] = !empty($mysqlStatus['tables']['teste_comunicacao_fase2']);

    $countTargets = ['direcoes', 'categorias_instituicao', 'distritos', 'bairros', 'perfis_acesso', 'modulos_sistema', 'utilizadores', 'galeria_itens', 'faqs', 'carrossel_slides'];
    foreach ($countTargets as $tbl) {
        if (!empty($mysqlStatus['tables'][$tbl])) {
            $mysqlStatus['catalogos'][$tbl] = (int)$db->query("SELECT COUNT(*) FROM `{$tbl}`")->fetchColumn();
        }
    }
} catch (Throwable $e) {
    $mysqlStatus['connected'] = false;
    $mysqlStatus['error'] = 'Ligação ao MySQL indisponível ou não configurada.';
}

$allExtensionsOk = $envChecks['php_version_ok']
    && $envChecks['extensions']['pdo']
    && $envChecks['extensions']['pdo_mysql']
    && $envChecks['extensions']['fileinfo']
    && $envChecks['extensions']['mbstring']
    && $envChecks['extensions']['gd']
    && $envChecks['extensions']['gd_webp'];

sendJsonResponse(
    $allExtensionsOk && $mysqlStatus['connected'],
    $allExtensionsOk && $mysqlStatus['connected']
        ? 'Ambiente PHP + PDO + MySQL verificado com sucesso.'
        : 'Ambiente parcialmente preparado — verifique extensões PHP ou ligação MySQL.',
    [
        'ambiente' => $envChecks,
        'mysql'    => $mysqlStatus,
    ],
    ($allExtensionsOk && $mysqlStatus['connected']) ? 200 : 503
);
