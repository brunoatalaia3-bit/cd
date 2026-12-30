<?php
/**
 * ELIMINAÇÃO LÓGICA (SOFT DELETE) DE MEMBRO DO GOVERNO MUNICIPAL
 * POST/DELETE /api/v1/membros/eliminar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'DELETE']);
$user = authenticateRequest(true);
requirePermission($user, 'configuracoes', 'eliminar');

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id'])
    ? (int)$input['id']
    : (isset($_GET['id']) && is_numeric($_GET['id']) ? (int)$_GET['id'] : 0);
if ($id <= 0) {
    sendJsonResponse(false, 'ID do membro é obrigatório.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();
    $db->beginTransaction();

    $chk = $db->prepare('SELECT id, nome FROM membros_governo WHERE id = :id AND eliminado_em IS NULL LIMIT 1 FOR UPDATE');
    $chk->execute([':id' => $id]);
    $row = $chk->fetch();
    if (!$row) {
        $db->rollBack();
        sendJsonResponse(false, 'Membro não encontrado.', null, 404);
    }

    $upd = $db->prepare('UPDATE membros_governo SET ativo = 0, eliminado_em = :elim, atualizado_em = :at WHERE id = :id');
    $upd->execute([':elim' => $agora, ':at' => $agora, ':id' => $id]);

    logAudit($db, $user['id'], 'MEMBRO_ELIMINADO_LOGICO', 'configuracoes', 'membros_governo', $id, "Membro desativado logicamente: {$row['nome']}");
    $db->commit();

    sendJsonResponse(true, 'Membro removido logicamente com sucesso.');
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao remover membro.');
}
