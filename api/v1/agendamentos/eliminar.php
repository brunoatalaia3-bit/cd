<?php
/**
 * CANCELAR / ARQUIVAR AGENDAMENTO (OPERAÇÃO NÃO DESTRUTIVA)
 * POST/DELETE /api/v1/agendamentos/eliminar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'DELETE']);
$user = authenticateRequest(true);
requirePermission($user, 'protocolos', 'eliminar');

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id'])
    ? (int)$input['id']
    : (isset($_GET['id']) && is_numeric($_GET['id']) ? (int)$_GET['id'] : 0);
if ($id <= 0) {
    sendJsonResponse(false, 'ID do agendamento inválido.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();
    $db->beginTransaction();

    $curStmt = $db->prepare('SELECT id, codigo_agendamento, direcao_id FROM agendamentos WHERE id = :id LIMIT 1 FOR UPDATE');
    $curStmt->execute([':id' => $id]);
    $current = $curStmt->fetch();
    if (!$current) {
        $db->rollBack();
        sendJsonResponse(false, 'Agendamento não encontrado.', null, 404);
    }

    if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao') {
        enforceDirectionScope($user, $current['direcao_id'] !== null ? (int)$current['direcao_id'] : null);
    }

    $upd = $db->prepare("UPDATE agendamentos SET estado = 'cancelado', atualizado_em = :at WHERE id = :id");
    $upd->execute([':at' => $agora, ':id' => $id]);

    logAudit($db, $user['id'], 'AGENDAMENTO_CANCELADO', 'protocolos', 'agendamentos', $id, "Agendamento cancelado logicamente: {$current['codigo_agendamento']}");
    $db->commit();

    sendJsonResponse(true, 'Agendamento cancelado com sucesso.');
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao cancelar agendamento.');
}
