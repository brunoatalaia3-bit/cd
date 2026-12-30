<?php
/**
 * EXPIRAR / ARQUIVAR AVISO SETORIAL (OPERAÇÃO NÃO DESTRUTIVA)
 * POST/DELETE /api/v1/avisos/eliminar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'DELETE']);
$user = authenticateRequest(true);
requirePermission($user, 'direcoes', 'eliminar');

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id'])
    ? (int)$input['id']
    : (isset($_GET['id']) && is_numeric($_GET['id']) ? (int)$_GET['id'] : 0);
if ($id <= 0) {
    sendJsonResponse(false, 'ID do aviso inválido.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();
    $db->beginTransaction();

    $chk = $db->prepare('SELECT id, titulo, direcao_id FROM avisos_setoriais WHERE id = :id LIMIT 1 FOR UPDATE');
    $chk->execute([':id' => $id]);
    $row = $chk->fetch();
    if (!$row) {
        $db->rollBack();
        sendJsonResponse(false, 'Aviso setorial não encontrado.', null, 404);
    }
    if (!isMunicipalWideUser($user)) {
        enforceDirectionScope($user, (int)$row['direcao_id']);
    }

    $upd = $db->prepare("UPDATE avisos_setoriais SET estado = 'expirado', expira_em = :exp, atualizado_em = :at WHERE id = :id");
    $upd->execute([':exp' => $agora, ':at' => $agora, ':id' => $id]);

    logAudit($db, $user['id'], 'AVISO_ARQUIVADO', 'direcoes', 'avisos_setoriais', $id, "Aviso expirado logicamente: {$row['titulo']}");
    $db->commit();

    sendJsonResponse(true, 'Aviso setorial arquivado com sucesso.');
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao arquivar aviso setorial.');
}
