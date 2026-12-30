<?php
/**
 * ATUALIZAR PERFIL DO PRÓPRIO UTILIZADOR AUTENTICADO
 * POST/PUT /api/v1/auth/perfil.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT', 'PATCH']);
$user = authenticateRequest(true);

$input = getJsonInput();
$updates = [];
$params = [
    ':id' => $user['id'],
    ':actor' => $user['id'],
    ':agora' => utcNow(),
];

if (array_key_exists('nome', $input) || array_key_exists('nome_completo', $input)) {
    $nome = trim((string)($input['nome'] ?? $input['nome_completo'] ?? ''));
    if ($nome === '') {
        sendJsonResponse(false, 'O nome completo não pode ficar vazio.', null, 422);
    }
    $updates[] = 'nome_completo = :nome';
    $params[':nome'] = mb_substr($nome, 0, 160);
}

if (array_key_exists('cargo', $input)) {
    $cargo = trim((string)$input['cargo']);
    $updates[] = 'cargo = :cargo';
    $params[':cargo'] = $cargo !== '' ? mb_substr($cargo, 0, 120) : null;
}

if (array_key_exists('telefone', $input)) {
    $tel = trim((string)$input['telefone']);
    $updates[] = 'telefone = :tel';
    $params[':tel'] = $tel !== '' ? mb_substr($tel, 0, 40) : null;
}

try {
    $db = getDatabaseConnection();
    $newFotoUrl = $user['foto_url'] ?? '';
    $newFotoDocId = $user['foto_doc_id'] ?? null;

    if (array_key_exists('foto_doc_id', $input)) {
        $fotoVal = $input['foto_doc_id'];
        $fotoReq = ($fotoVal !== null && $fotoVal !== '' && is_numeric($fotoVal) && (int)$fotoVal > 0) ? (int)$fotoVal : null;
        if ($fotoReq !== null) {
            $chkFoto = $db->prepare('SELECT id, uuid_publico, url_externa_legada FROM documentos WHERE id = :fid AND eliminado_em IS NULL LIMIT 1');
            $chkFoto->execute([':fid' => $fotoReq]);
            $docRow = $chkFoto->fetch();
            if (!$docRow) {
                sendJsonResponse(false, 'Documento de fotografia indicado não encontrado.', null, 422);
            }
            $newFotoUrl = !empty($docRow['uuid_publico'])
                ? ('/api/v1/documentos/download.php?uuid=' . urlencode($docRow['uuid_publico']) . '&inline=1')
                : ($docRow['url_externa_legada'] ?? '');
        } else {
            $newFotoUrl = '';
        }
        $newFotoDocId = $fotoReq;
        $updates[] = 'foto_doc_id = :foto_doc_id';
        $params[':foto_doc_id'] = $fotoReq;
    }

    if (empty($updates)) {
        sendJsonResponse(false, 'Nenhum campo válido fornecido para atualização do perfil.', null, 400);
    }

    $updates[] = 'atualizado_por_id = :actor';
    $updates[] = 'atualizado_em = :agora';

    $db->beginTransaction();
    $sql = 'UPDATE utilizadores SET ' . implode(', ', $updates) . ' WHERE id = :id AND eliminado_em IS NULL';
    $stmt = $db->prepare($sql);
    $stmt->execute($params);

    logAudit(
        $db,
        $user['id'],
        'PERFIL_ATUALIZADO',
        'auth',
        'utilizadores',
        $user['id'],
        'Utilizador atualizou os próprios dados de perfil.'
    );
    $db->commit();

    sendJsonResponse(true, 'Perfil atualizado com sucesso.', [
        'id' => $user['id'],
        'nome' => $params[':nome'] ?? $user['nome_completo'],
        'cargo' => array_key_exists(':cargo', $params) ? $params[':cargo'] : $user['cargo'],
        'telefone' => array_key_exists(':tel', $params) ? $params[':tel'] : ($user['telefone'] ?? ''),
        'fotoDocId' => $newFotoDocId,
        'fotoUrl' => $newFotoUrl,
    ]);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao atualizar perfil do utilizador.');
}
