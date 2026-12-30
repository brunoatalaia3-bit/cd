<?php
/**
 * CONFIGURAÇÃO CENTRALIZADA E SEGURA — API v1 (Cacuaco ITTTIC / AngoWeb)
 * Lê exclusivamente variáveis de ambiente do servidor ou ficheiro privado config.local.php
 * (nunca versionado no Git). Zero credenciais hardcoded neste ficheiro.
 */

if (PHP_SAPI !== 'cli' && isset($_SERVER['SCRIPT_FILENAME']) && realpath(__FILE__) === realpath((string)$_SERVER['SCRIPT_FILENAME'])) {
    http_response_code(403);
    exit('Acesso negado.');
}

date_default_timezone_set('Africa/Luanda');

$localConfig = [];
$localConfigPath = __DIR__ . '/config.local.php';
if (is_file($localConfigPath)) {
    $loaded = require $localConfigPath;
    if (is_array($loaded)) {
        $localConfig = $loaded;
    }
}

$dotEnvConfig = [];
$dotEnvPath = dirname(__DIR__, 2) . '/.env';
if (is_file($dotEnvPath) && is_readable($dotEnvPath)) {
    $lines = @file($dotEnvPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if (is_array($lines)) {
        foreach ($lines as $rawLine) {
            $line = trim($rawLine);
            if ($line === '' || $line[0] === '#' || strpos($line, '=') === false) {
                continue;
            }
            [$k, $v] = explode('=', $line, 2);
            $k = trim($k);
            // Ignora variáveis exclusivas do frontend Vite e chaves inválidas
            if ($k === '' || strpos($k, 'VITE_') === 0 || !preg_match('/^[A-Z][A-Z0-9_]*$/', $k)) {
                continue;
            }
            $v = trim($v);
            $len = strlen($v);
            if ($len >= 2 && (($v[0] === '"' && $v[$len - 1] === '"') || ($v[0] === "'" && $v[$len - 1] === "'"))) {
                $v = substr($v, 1, -1);
            }
            $dotEnvConfig[$k] = $v;
        }
    }
}

function apiEnv(string $key, string $default = ''): string
{
    global $localConfig, $dotEnvConfig;
    $envVal = getenv($key);
    if ($envVal !== false && $envVal !== '') {
        return (string)$envVal;
    }
    if (isset($_ENV[$key]) && $_ENV[$key] !== '') {
        return (string)$_ENV[$key];
    }
    if (isset($localConfig[$key]) && $localConfig[$key] !== '') {
        return (string)$localConfig[$key];
    }
    if (isset($dotEnvConfig[$key]) && $dotEnvConfig[$key] !== '') {
        return (string)$dotEnvConfig[$key];
    }
    return $default;
}

define('API_LOCAL_CONFIG_EXISTS', is_file($localConfigPath));
define('API_DOTENV_EXISTS', is_file($dotEnvPath));
define('APP_ENV', apiEnv('APP_ENV', 'production'));
define('APP_TIMEZONE', apiEnv('APP_TIMEZONE', 'Africa/Luanda'));
@date_default_timezone_set(APP_TIMEZONE !== '' ? APP_TIMEZONE : 'Africa/Luanda');
define('DB_HOST', apiEnv('DB_HOST'));
define('DB_PORT', apiEnv('DB_PORT', '3306'));
define('DB_NAME', apiEnv('DB_NAME'));
define('DB_USER', apiEnv('DB_USER'));
define('DB_PASS', apiEnv('DB_PASS'));
define('DB_CHARSET', 'utf8mb4');

define('SESSION_TTL_HOURS', max(1, (int)apiEnv('SESSION_TTL_HOURS', '12')));
define('SESSION_COOKIE_NAME', apiEnv('SESSION_COOKIE_NAME', 'cacuaco_session'));
define('CSRF_COOKIE_NAME', apiEnv('CSRF_COOKIE_NAME', 'cacuaco_csrf'));
define('SESSION_COOKIE_DOMAIN', apiEnv('SESSION_COOKIE_DOMAIN', ''));
define('SESSION_COOKIE_SAMESITE', apiEnv('SESSION_COOKIE_SAMESITE', 'Lax'));
define('UPLOAD_PUBLIC_DIR', apiEnv('UPLOAD_PUBLIC_DIR', dirname(__DIR__, 2) . '/uploads'));
define('UPLOAD_PRIVATE_DIR', apiEnv('UPLOAD_PRIVATE_DIR', dirname(__DIR__, 2) . '/storage/private'));
define('UPLOAD_MAX_PDF_BYTES', 10 * 1024 * 1024);   // 10 MB
define('UPLOAD_MAX_IMG_BYTES', 5 * 1024 * 1024);    // 5 MB

// Nunca exibir erros PHP diretamente em resposta JSON
ini_set('display_errors', '0');
ini_set('log_errors', '1');
error_reporting(E_ALL);

function isHttpsRequest(): bool
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if ((string)($_SERVER['SERVER_PORT'] ?? '') === '443') {
        return true;
    }
    $fwdProto = strtolower(trim((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')));
    if ($fwdProto === 'https') {
        return true;
    }
    $fwdSsl = strtolower(trim((string)($_SERVER['HTTP_X_FORWARDED_SSL'] ?? '')));
    return $fwdSsl === 'on';
}

function isOriginAllowed(string $origin): bool
{
    if ($origin === '') {
        return false;
    }
    $allowedRaw = apiEnv('CORS_ALLOWED_ORIGINS');
    $allowed = array_filter(array_map('trim', explode(',', $allowedRaw)));
    if (in_array($origin, $allowed, true)) {
        return true;
    }
    $host = $_SERVER['HTTP_HOST'] ?? '';
    if ($host === '') {
        return false;
    }
    $originHost = (string)(parse_url($origin, PHP_URL_HOST) ?: '');
    $originPort = parse_url($origin, PHP_URL_PORT);
    $originHostPort = $originPort ? "{$originHost}:{$originPort}" : $originHost;
    if (strcasecmp($originHostPort, $host) === 0) {
        return true;
    }
    // Em desenvolvimento local, permite comunicação entre portas loopback (ex.: Vite :3000 -> XAMPP :80)
    if (APP_ENV === 'development') {
        $loopbackHosts = ['localhost', '127.0.0.1', '[::1]'];
        $serverHostOnly = strtolower((string)preg_replace('/:\d+$/', '', $host));
        if (in_array(strtolower($originHost), $loopbackHosts, true) && in_array($serverHostOnly, $loopbackHosts, true)) {
            return true;
        }
    }
    return false;
}

// Cabeçalhos de segurança e CORS restrito com suporte a credentials (sem wildcard '*')
function applyApiHeaders(): void
{
    if (php_sapi_name() === 'cli') {
        return;
    }

    header('Content-Type: application/json; charset=UTF-8');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('Cache-Control: no-store');

    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && isOriginAllowed($origin)) {
        header("Access-Control-Allow-Origin: {$origin}");
        header('Access-Control-Allow-Credentials: true');
        header('Vary: Origin');
        header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-CSRF-Token');
        header('Access-Control-Max-Age: 600');
    }

    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

applyApiHeaders();

