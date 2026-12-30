<?php
/**
 * ELIMINAÇÃO LÓGICA (SOFT DELETE) DE PEDIDO DE TRANSPORTE
 * POST/DELETE /api/v1/transportes/eliminar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'DELETE']);
$user = authenticateRequest(true);
requirePermission($user, 'transportes', 'eliminar');

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id'])
    ? (int)$input['id']
    : (isset($_GET['id']) && is_numeric($_GET['id']) ? (int)$_GET['id'] : 0);
if ($id <= 0) {
    sendJsonResponse(false, 'ID do pedido de transporte inválido.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();
    $db->beginTransaction();

    $curStmt = $db->prepare('SELECT id, numero_pedido, direcao_responsavel_id FROM pedidos_transporte WHERE id = :id AND eliminado_em IS NULL LIMIT 1 FOR UPDATE');
    $curStmt->execute([':id' => $id]);
    $current = $curStmt->fetch();
    if (!$current) {
        $db->rollBack();
        sendJsonResponse(false, 'Pedido de transporte não encontrado.', null, 404);
    }

    if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao' && $current['direcao_responsavel_id'] !== null) {
        enforceDirectionScope($user, (int)$current['direcao_responsavel_id']);
    }

    $upd = $db->prepare('UPDATE pedidos_transporte SET eliminado_em = :elim, atualizado_em = :at WHERE id = :id');
    $upd->execute([':elim' => $agora, ':at' => $agora, ':id' => $id]);

    logAudit($db, $user['id'], 'TRANSPORTE_ELIMINADO_LOGICO', 'transportes', 'pedidos_transporte', $id, "Pedido de transporte arquivado: {$current['numero_pedido']}");
    $db->commit();

    sendJsonResponse(true, 'Pedido de transporte eliminado logicamente com sucesso.');
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao eliminar pedido de transporte.');
}
