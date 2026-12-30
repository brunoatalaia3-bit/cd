<?php
/**
 * MIDDLEWARE DE AUTENTICAÇÃO E RBAC NO SERVIDOR — API v1 (Cacuaco ITTTIC)
 * Valida Bearer token ou cookie HttpOnly contra hash SHA-256 em utilizador_sessoes
 * e aplica teto máximo do perfil, troca obrigatória de senha e âmbito territorial.
 */

if (PHP_SAPI !== 'cli' && isset($_SERVER['SCRIPT_FILENAME']) && realpath(__FILE__) === realpath((string)$_SERVER['SCRIPT_FILENAME'])) {
    http_response_code(403);
    exit('Acesso negado.');
}

require_once __DIR__ . '/db.php';

function extractBearerToken(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ($header === '' && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        $header = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    }
    if ($header === '' || !preg_match('/^Bearer\s+(\S+)$/i', trim($header), $matches)) {
        return null;
    }
    return trim($matches[1]);
}

function extractSessionCredential(): array
{
    $bearer = extractBearerToken();
    if ($bearer !== null) {
        return ['token' => $bearer, 'source' => 'bearer'];
    }
    $cookieToken = trim((string)($_COOKIE[SESSION_COOKIE_NAME] ?? ''));
    if ($cookieToken !== '' && preg_match('/^[a-f0-9]{64}$/i', $cookieToken)) {
        return ['token' => $cookieToken, 'source' => 'cookie'];
    }
    return ['token' => null, 'source' => null];
}

function resolveCookieSecurityOptions(int $expiresTimestamp, bool $httpOnly): array
{
    $isSecure = isHttpsRequest();
    $requestedSameSite = ucfirst(strtolower(trim((string)SESSION_COOKIE_SAMESITE)));
    if (!in_array($requestedSameSite, ['Lax', 'Strict', 'None'], true)) {
        $requestedSameSite = 'Lax';
    }
    // Browsers rejeitam SameSite=None sem Secure; faz fallback seguro para Lax em HTTP local
    if ($requestedSameSite === 'None' && !$isSecure) {
        $requestedSameSite = 'Lax';
    }

    $opts = [
        'expires'  => $expiresTimestamp,
        'path'     => '/',
        'secure'   => $isSecure,
        'httponly' => $httpOnly,
        'samesite' => $requestedSameSite,
    ];
    if (SESSION_COOKIE_DOMAIN !== '') {
        $opts['domain'] = SESSION_COOKIE_DOMAIN;
    }
    return $opts;
}

function issueSessionCookies(string $rawToken, int $expiresTimestamp): string
{
    $csrfToken = bin2hex(random_bytes(24));
    if (php_sapi_name() !== 'cli' && !headers_sent()) {
        setcookie(SESSION_COOKIE_NAME, $rawToken, resolveCookieSecurityOptions($expiresTimestamp, true));
        setcookie(CSRF_COOKIE_NAME, $csrfToken, resolveCookieSecurityOptions($expiresTimestamp, false));
    }
    return $csrfToken;
}

function clearSessionCookies(): void
{
    if (php_sapi_name() !== 'cli' && !headers_sent()) {
        $past = time() - 3600;
        setcookie(SESSION_COOKIE_NAME, '', resolveCookieSecurityOptions($past, true));
        setcookie(CSRF_COOKIE_NAME, '', resolveCookieSecurityOptions($past, false));
    }
}

function enforceCookieCsrfProtection(): void
{
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if (!in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
        return;
    }

    $origin = trim((string)($_SERVER['HTTP_ORIGIN'] ?? ''));
    if ($origin !== '' && !isOriginAllowed($origin)) {
        sendJsonResponse(false, 'Pedido bloqueado pela política de origem (CSRF).', null, 403);
    }
    if ($origin === '' && !empty($_SERVER['HTTP_REFERER'])) {
        $refParts = parse_url((string)$_SERVER['HTTP_REFERER']);
        if (!empty($refParts['scheme']) && !empty($refParts['host'])) {
            $refOrigin = $refParts['scheme'] . '://' . $refParts['host'] . (!empty($refParts['port']) ? ':' . $refParts['port'] : '');
            if (!isOriginAllowed($refOrigin)) {
                sendJsonResponse(false, 'Origem referer não autorizada (CSRF).', null, 403);
            }
        }
    }

    $csrfCookie = trim((string)($_COOKIE[CSRF_COOKIE_NAME] ?? ''));
    $csrfHeader = trim((string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''));
    if ($csrfCookie !== '') {
        if ($csrfHeader === '' || !hash_equals($csrfCookie, $csrfHeader)) {
            sendJsonResponse(false, 'Token CSRF ausente ou inválido.', null, 403);
        }
        return;
    }

    $xrw = strtolower(trim((string)($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '')));
    if ($xrw !== 'xmlhttprequest') {
        sendJsonResponse(false, 'Cabeçalho de proteção CSRF obrigatório para sessão por cookie.', null, 403);
    }
}

function hashSessionToken(string $rawToken): string
{
    return hash('sha256', $rawToken);
}

function generateSessionToken(): string
{
    return bin2hex(random_bytes(32));
}

function loadUserPermissions(PDO $db, int $userId, int $perfilId): array
{
    // Permissões base do perfil
    $stmtBase = $db->prepare(
        'SELECT m.codigo AS modulo, pp.acao, pp.permitido
         FROM perfil_permissoes pp
         JOIN modulos_sistema m ON m.id = pp.modulo_id
         WHERE pp.perfil_id = :pid AND m.ativo = 1'
    );
    $stmtBase->execute([':pid' => $perfilId]);
    $matrix = [];
    foreach ($stmtBase->fetchAll() as $row) {
        if ((int)$row['permitido'] === 1) {
            $matrix[$row['modulo']][$row['acao']] = true;
        }
    }

    // Overrides: regra de teto — um override NUNCA pode conceder acima do perfil
    $stmtOvr = $db->prepare(
        'SELECT m.codigo AS modulo, uo.acao, uo.permitido
         FROM utilizador_permissoes_override uo
         JOIN modulos_sistema m ON m.id = uo.modulo_id
         WHERE uo.utilizador_id = :uid AND m.ativo = 1'
    );
    $stmtOvr->execute([':uid' => $userId]);
    foreach ($stmtOvr->fetchAll() as $row) {
        if ((int)$row['permitido'] === 0) {
            unset($matrix[$row['modulo']][$row['acao']]);
        }
    }

    return $matrix;
}

function authenticateRequest(bool $required = true): ?array
{
    $cred = extractSessionCredential();
    $rawToken = $cred['token'];
    if ($rawToken === null) {
        if ($required) {
            sendJsonResponse(false, 'Autenticação obrigatória (sessão cookie ou Bearer token).', null, 401);
        }
        return null;
    }

    if ($cred['source'] === 'cookie') {
        enforceCookieCsrfProtection();
    }

    $db = getDatabaseConnection();
    $tokenHash = hashSessionToken($rawToken);

    $stmt = $db->prepare(
        "SELECT
            s.id AS sessao_id,
            s.expira_em,
            u.id,
            u.nome_completo,
            u.nome_utilizador,
            u.email,
            u.telefone,
            u.cargo,
            u.foto_doc_id,
            u.ambito,
            u.direcao_id,
            u.departamento_id,
            u.instituicao_id,
            u.estado,
            u.must_change_password,
            u.perfil_id,
            p.codigo AS perfil_codigo,
            p.nome AS perfil_nome,
            p.nivel_hierarquia,
            ica.instituicao_id AS coordenador_instituicao_ativa_id,
            i.id AS instituicao_valida_id,
            df.uuid_publico AS foto_uuid,
            df.url_externa_legada AS foto_legada
         FROM utilizador_sessoes s
         JOIN utilizadores u ON u.id = s.utilizador_id
         JOIN perfis_acesso p ON p.id = u.perfil_id
         LEFT JOIN instituicao_coordenador_ativo ica ON ica.utilizador_id = u.id
         LEFT JOIN instituicoes i ON i.id = COALESCE(ica.instituicao_id, u.instituicao_id) AND i.eliminado_em IS NULL
         LEFT JOIN documentos df ON df.id = u.foto_doc_id AND df.eliminado_em IS NULL
         WHERE s.token_hash = :th
           AND s.revogada_em IS NULL
           AND s.expira_em > UTC_TIMESTAMP()
           AND u.estado = 'ativo'
           AND u.eliminado_em IS NULL
           AND p.ativo = 1
         LIMIT 1"
    );
    $stmt->execute([':th' => $tokenHash]);
    $user = $stmt->fetch();

    if (!$user) {
        if ($cred['source'] === 'cookie') {
            clearSessionCookies();
        }
        if ($required) {
            sendJsonResponse(false, 'Sessão inválida, expirada ou revogada.', null, 401);
        }
        return null;
    }

    if (($user['perfil_codigo'] === 'coordenador_instituicao' || $user['ambito'] === 'instituicao') && empty($user['instituicao_valida_id'])) {
        revokeAllUserSessions($db, (int)$user['id']);
        if ($cred['source'] === 'cookie') {
            clearSessionCookies();
        }
        if ($required) {
            sendJsonResponse(false, 'Sessão encerrada: esta conta de coordenador não está vinculada a uma instituição ativa.', null, 403);
        }
        return null;
    }
    unset($user['instituicao_valida_id']);

    $user['id'] = (int)$user['id'];
    $user['sessao_id'] = (int)$user['sessao_id'];
    $user['perfil_id'] = (int)$user['perfil_id'];
    $user['foto_doc_id'] = $user['foto_doc_id'] !== null ? (int)$user['foto_doc_id'] : null;
    $user['foto_url'] = !empty($user['foto_uuid'])
        ? ('/api/v1/documentos/download.php?uuid=' . urlencode($user['foto_uuid']) . '&inline=1')
        : ($user['foto_legada'] ?? '');
    unset($user['foto_uuid'], $user['foto_legada']);
    $user['direcao_id'] = $user['direcao_id'] !== null ? (int)$user['direcao_id'] : null;
    $user['departamento_id'] = $user['departamento_id'] !== null ? (int)$user['departamento_id'] : null;
    $user['instituicao_id'] = $user['instituicao_id'] !== null ? (int)$user['instituicao_id'] : null;
    $user['coordenador_instituicao_ativa_id'] = $user['coordenador_instituicao_ativa_id'] !== null
        ? (int)$user['coordenador_instituicao_ativa_id']
        : null;
    $user['must_change_password'] = (int)$user['must_change_password'] === 1;
    $user['permissoes'] = loadUserPermissions($db, $user['id'], $user['perfil_id']);
    $user['token_hash'] = $tokenHash;
    $user['auth_source'] = $cred['source'];

    // Bloqueia operações autenticadas até que a palavra-passe inicial seja alterada
    if ($user['must_change_password'] && PHP_SAPI !== 'cli') {
        $scriptName = basename((string)($_SERVER['SCRIPT_NAME'] ?? ''));
        $allowedWhilePending = ['alterar_senha.php', 'me.php', 'logout.php'];
        if (!in_array($scriptName, $allowedWhilePending, true)) {
            sendJsonResponse(false, 'Por segurança, altere a palavra-passe inicial antes de utilizar a plataforma.', ['code' => 'PASSWORD_CHANGE_REQUIRED', 'mustChangePassword' => true], 428);
        }
    }

    return $user;
}

function tableExistsSafe(PDO $db, string $tableName): bool
{
    static $cache = [];
    if (array_key_exists($tableName, $cache)) {
        return $cache[$tableName];
    }
    try {
        $stmt = $db->prepare('SHOW TABLES LIKE :tbl');
        $stmt->execute([':tbl' => $tableName]);
        $cache[$tableName] = $stmt->fetchColumn() !== false;
    } catch (Throwable $e) {
        $cache[$tableName] = false;
    }
    return $cache[$tableName];
}

function buildLoginThrottleKey(string $email, string $ip): string
{
    return hash('sha256', strtolower(trim($email)) . '|' . trim($ip));
}

function isLoginRateLimited(PDO $db, string $email, string $ip, int $maxPerEmailIp = 5, int $maxPerIp = 20, int $windowMinutes = 15): bool
{
    if (!tableExistsSafe($db, 'login_tentativas')) {
        return false;
    }
    $cutoff = gmdate('Y-m-d H:i:s', time() - ($windowMinutes * 60));
    $key = buildLoginThrottleKey($email, $ip);

    $stmtKey = $db->prepare(
        'SELECT COUNT(*) FROM login_tentativas
         WHERE chave_hash = :key AND sucesso = 0 AND criado_em >= :cutoff'
    );
    $stmtKey->execute([':key' => $key, ':cutoff' => $cutoff]);
    if ((int)$stmtKey->fetchColumn() >= $maxPerEmailIp) {
        return true;
    }

    $stmtIp = $db->prepare(
        'SELECT COUNT(*) FROM login_tentativas
         WHERE ip_origem = :ip AND sucesso = 0 AND criado_em >= :cutoff'
    );
    $stmtIp->execute([':ip' => substr($ip, 0, 45), ':cutoff' => $cutoff]);
    return (int)$stmtIp->fetchColumn() >= $maxPerIp;
}

function recordLoginAttempt(PDO $db, string $email, string $ip, bool $success): void
{
    if (!tableExistsSafe($db, 'login_tentativas')) {
        return;
    }
    try {
        $stmt = $db->prepare(
            'INSERT INTO login_tentativas (chave_hash, email, ip_origem, sucesso, criado_em)
             VALUES (:key, :email, :ip, :ok, :agora)'
        );
        $stmt->execute([
            ':key'   => buildLoginThrottleKey($email, $ip),
            ':email' => substr(strtolower(trim($email)), 0, 191),
            ':ip'    => substr(trim($ip), 0, 45),
            ':ok'    => $success ? 1 : 0,
            ':agora' => utcNow(),
        ]);
    } catch (Throwable $e) {
        error_log('[API v1] Falha ao registar login_tentativas: ' . $e->getMessage());
    }
}

function clearFailedLoginAttempts(PDO $db, string $email, string $ip): void
{
    if (!tableExistsSafe($db, 'login_tentativas')) {
        return;
    }
    try {
        $stmt = $db->prepare('DELETE FROM login_tentativas WHERE chave_hash = :key AND sucesso = 0');
        $stmt->execute([':key' => buildLoginThrottleKey($email, $ip)]);
    } catch (Throwable $e) {
        error_log('[API v1] Falha ao limpar login_tentativas: ' . $e->getMessage());
    }
}

function hasPermission(array $user, string $modulo, string $acao): bool
{
    if (($user['perfil_codigo'] ?? '') === 'admin_geral') {
        return true;
    }
    return !empty($user['permissoes'][$modulo][$acao]);
}

function requirePermission(array $user, string $modulo, string $acao): void
{
    if (!hasPermission($user, $modulo, $acao)) {
        sendJsonResponse(false, 'Sem permissão para executar esta operação.', null, 403);
    }
}

function isMunicipalWideUser(array $user): bool
{
    return ($user['ambito'] ?? '') === 'municipio'
        || in_array($user['perfil_codigo'] ?? '', ['admin_geral', 'admin_tecnico', 'admin_plataforma'], true);
}

function enforceDirectionScope(array $user, ?int $targetDirecaoId): void
{
    if (isMunicipalWideUser($user)) {
        return;
    }
    if (($user['ambito'] ?? '') === 'direcao') {
        if ($targetDirecaoId === null || $user['direcao_id'] !== $targetDirecaoId) {
            sendJsonResponse(false, 'Acesso restrito aos registos da sua direção municipal.', null, 403);
        }
        return;
    }
    sendJsonResponse(false, 'Acesso não autorizado para este âmbito.', null, 403);
}

function enforceInstitutionScope(array $user, ?int $targetInstituicaoId, ?int $targetDirecaoId = null): void
{
    if (isMunicipalWideUser($user)) {
        return;
    }
    if (($user['ambito'] ?? '') === 'direcao') {
        enforceDirectionScope($user, $targetDirecaoId);
        return;
    }
    if (($user['perfil_codigo'] ?? '') === 'coordenador_instituicao' || ($user['ambito'] ?? '') === 'instituicao') {
        $activeInstId = $user['coordenador_instituicao_ativa_id'] ?? $user['instituicao_id'];
        if ($activeInstId === null || $targetInstituicaoId === null || $activeInstId !== $targetInstituicaoId) {
            sendJsonResponse(false, 'Acesso restrito à instituição que coordena.', null, 403);
        }
        return;
    }
    sendJsonResponse(false, 'Acesso não autorizado para esta instituição.', null, 403);
}

function revokeAllUserSessions(PDO $db, int $userId, ?int $exceptSessionId = null): void
{
    if ($exceptSessionId !== null) {
        $stmt = $db->prepare(
            'UPDATE utilizador_sessoes SET revogada_em = :agora
             WHERE utilizador_id = :uid AND revogada_em IS NULL AND id <> :exc'
        );
        $stmt->execute([':agora' => utcNow(), ':uid' => $userId, ':exc' => $exceptSessionId]);
        return;
    }
    $stmt = $db->prepare(
        'UPDATE utilizador_sessoes SET revogada_em = :agora
         WHERE utilizador_id = :uid AND revogada_em IS NULL'
    );
    $stmt->execute([':agora' => utcNow(), ':uid' => $userId]);
}
