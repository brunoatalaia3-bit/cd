<?php
/**
 * ELIMINAR ITEM DA GALERIA MUNICIPAL (SOFT DELETE)
 * POST/DELETE /api/v1/galeria/eliminar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'DELETE']);
$user = authenticateRequest(true);
requirePermission($user, 'galeria', 'eliminar');

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id'])
    ? (int)$input['id']
    : (isset($_GET['id']) && is_numeric($_GET['id']) ? (int)$_GET['id'] : 0);
if ($id <= 0) {
    sendJsonResponse(false, 'ID do item de galeria inválido.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $chk = $db->prepare('SELECT id, titulo, direcao_origem_id FROM galeria_itens WHERE id = :id AND eliminado_em IS NULL LIMIT 1');
    $chk->execute([':id' => $id]);
    $row = $chk->fetch();
    if (!$row) {
        sendJsonResponse(false, 'Item de galeria não encontrado.', null, 404);
    }

    if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao') {
        enforceDirectionScope($user, $row['direcao_origem_id'] !== null ? (int)$row['direcao_origem_id'] : null);
    }

    $db->beginTransaction();
    $upd = $db->prepare('UPDATE galeria_itens SET eliminado_em = :agora WHERE id = :id');
    $upd->execute([':agora' => utcNow(), ':id' => $id]);

    logAudit($db, $user['id'], 'GALERIA_ELIMINADA', 'galeria', 'galeria_itens', $id, "Item de galeria removido: {$row['titulo']}");
    $db->commit();

    sendJsonResponse(true, 'Fotografia removida da galeria com sucesso.');
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao eliminar item da galeria.');
}
