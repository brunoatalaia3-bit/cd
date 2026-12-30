<?php
/**
 * AUTENTICAÇÃO DE UTILIZADOR — API v1
 * POST /api/v1/auth/login.php
 * Sem backdoors de senha. Gera token aleatório armazenado apenas como SHA-256 em utilizador_sessoes.
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST']);

$input = getJsonInput();
$email = strtolower(trim((string)($input['email'] ?? '')));
$senha = (string)($input['senha'] ?? $input['password'] ?? '');

if ($email === '' || $senha === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    sendJsonResponse(false, 'Forneça um e-mail válido e a palavra-passe.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $clientIp = getRequestIp() ?? '0.0.0.0';

    if (isLoginRateLimited($db, $email, $clientIp)) {
        sendJsonResponse(false, 'Demasiadas tentativas falhadas. Aguarde 15 minutos antes de tentar novamente.', null, 429);
    }

    $stmt = $db->prepare(
        "SELECT
            u.id, u.perfil_id, u.ambito, u.direcao_id, u.departamento_id, u.instituicao_id,
            u.nome_completo, u.nome_utilizador, u.email, u.telefone, u.cargo, u.foto_doc_id, u.senha_hash,
            u.must_change_password, u.estado,
            p.codigo AS perfil_codigo, p.nome AS perfil_nome, p.ativo AS perfil_ativo,
            ica.instituicao_id AS coordenador_instituicao_ativa_id,
            i.id AS instituicao_valida_id,
            df.uuid_publico AS foto_uuid, df.url_externa_legada AS foto_legada
         FROM utilizadores u
         JOIN perfis_acesso p ON p.id = u.perfil_id
         LEFT JOIN instituicao_coordenador_ativo ica ON ica.utilizador_id = u.id
         LEFT JOIN instituicoes i ON i.id = COALESCE(ica.instituicao_id, u.instituicao_id) AND i.eliminado_em IS NULL
         LEFT JOIN documentos df ON df.id = u.foto_doc_id AND df.eliminado_em IS NULL
         WHERE LOWER(u.email) = :email AND u.eliminado_em IS NULL
         LIMIT 1"
    );
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($senha, (string)$user['senha_hash'])) {
        recordLoginAttempt($db, $email, $clientIp, false);
        logAudit($db, $user ? (int)$user['id'] : null, 'LOGIN_FALHA', 'auth', 'utilizadores', $user ? (int)$user['id'] : null, 'Tentativa de autenticação falhada.');
        sendJsonResponse(false, 'Credenciais inválidas.', null, 401);
    }

    if ($user['estado'] !== 'ativo' || (int)$user['perfil_ativo'] !== 1) {
        logAudit($db, (int)$user['id'], 'LOGIN_BLOQUEADO', 'auth', 'utilizadores', (int)$user['id'], 'Tentativa de acesso com conta não ativa.');
        sendJsonResponse(false, 'Esta conta não está ativa ou aguarda associação/ativação pelo Administrador Geral.', null, 403);
    }

    if (($user['perfil_codigo'] === 'coordenador_instituicao' || $user['ambito'] === 'instituicao') && empty($user['instituicao_valida_id'])) {
        logAudit($db, (int)$user['id'], 'LOGIN_BLOQUEADO_SEM_INSTITUICAO', 'auth', 'utilizadores', (int)$user['id'], 'Tentativa de acesso de coordenador sem instituição válida e ativa.');
        sendJsonResponse(false, 'Esta conta de coordenador não está vinculada a nenhuma escola ou instituição ativa.', null, 403);
    }

    clearFailedLoginAttempts($db, $email, $clientIp);
    recordLoginAttempt($db, $email, $clientIp, true);

    $rawToken = generateSessionToken();
    $tokenHash = hashSessionToken($rawToken);
    $agora = utcNow();
    $expiraTs = time() + (SESSION_TTL_HOURS * 3600);
    $expiraEm = gmdate('Y-m-d H:i:s', $expiraTs);

    $db->beginTransaction();

    $sessStmt = $db->prepare(
        'INSERT INTO utilizador_sessoes (utilizador_id, token_hash, ip_origem, user_agent, expira_em, criado_em)
         VALUES (:uid, :th, :ip, :ua, :exp, :agora)'
    );
    $sessStmt->execute([
        ':uid'   => (int)$user['id'],
        ':th'    => $tokenHash,
        ':ip'    => getRequestIp(),
        ':ua'    => substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255),
        ':exp'   => $expiraEm,
        ':agora' => $agora,
    ]);

    $upStmt = $db->prepare('UPDATE utilizadores SET ultimo_acesso_em = :agora WHERE id = :id');
    $upStmt->execute([':agora' => $agora, ':id' => (int)$user['id']]);

    logAudit($db, (int)$user['id'], 'LOGIN_SUCESSO', 'auth', 'utilizadores', (int)$user['id'], 'Sessão iniciada com sucesso.');
    $db->commit();

    $csrfToken = issueSessionCookies($rawToken, $expiraTs);
    $permissoes = loadUserPermissions($db, (int)$user['id'], (int)$user['perfil_id']);

    sendJsonResponse(true, 'Autenticação realizada com sucesso.', [
        'token'     => $rawToken,
        'csrfToken' => $csrfToken,
        'authMode'  => 'cookie_and_bearer_transition',
        'expiraEm'  => $expiraEm,
        'user'      => [
            'id'                           => (int)$user['id'],
            'nome'                         => $user['nome_completo'],
            'email'                        => $user['email'],
            'telefone'                     => $user['telefone'] ?? '',
            'cargo'                        => $user['cargo'],
            'fotoDocId'                    => $user['foto_doc_id'] !== null ? (int)$user['foto_doc_id'] : null,
            'fotoUrl'                      => !empty($user['foto_uuid'])
                ? ('/api/v1/documentos/download.php?uuid=' . urlencode($user['foto_uuid']) . '&inline=1')
                : ($user['foto_legada'] ?? ''),
            'perfil'                       => $user['perfil_codigo'],
            'perfilNome'                   => $user['perfil_nome'],
            'ambito'                       => $user['ambito'],
            'direcaoId'                    => $user['direcao_id'] !== null ? (int)$user['direcao_id'] : null,
            'departamentoId'               => $user['departamento_id'] !== null ? (int)$user['departamento_id'] : null,
            'instituicaoId'                => $user['instituicao_id'] !== null ? (int)$user['instituicao_id'] : null,
            'coordenadorInstituicaoAtivaId'=> $user['coordenador_instituicao_ativa_id'] !== null ? (int)$user['coordenador_instituicao_ativa_id'] : null,
            'mustChangePassword'           => (int)$user['must_change_password'] === 1,
            'permissoes'                   => $permissoes,
        ],
    ]);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao processar autenticação.');
}
