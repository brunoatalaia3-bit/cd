<?php
/**
 * ELIMINAR PERGUNTA FREQUENTE (SOFT DELETE)
 * POST/DELETE /api/v1/faqs/eliminar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'DELETE']);
$user = authenticateRequest(true);
if (!hasPermission($user, 'configuracoes', 'eliminar') && !hasPermission($user, 'configuracoes', 'editar') && !hasPermission($user, 'configuracoes', 'administrar')) {
    sendJsonResponse(false, 'Sem permissão para eliminar FAQs.', null, 403);
}

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id'])
    ? (int)$input['id']
    : (isset($_GET['id']) && is_numeric($_GET['id']) ? (int)$_GET['id'] : 0);
if ($id <= 0) {
    sendJsonResponse(false, 'ID da FAQ inválido.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $chk = $db->prepare('SELECT id, pergunta FROM faqs WHERE id = :id AND eliminado_em IS NULL LIMIT 1');
    $chk->execute([':id' => $id]);
    $row = $chk->fetch();
    if (!$row) {
        sendJsonResponse(false, 'FAQ não encontrada.', null, 404);
    }

    $db->beginTransaction();
    $upd = $db->prepare('UPDATE faqs SET eliminado_em = :agora, atualizado_por_id = :uid, atualizado_em = :at WHERE id = :id');
    $upd->execute([':agora' => utcNow(), ':uid' => $user['id'], ':at' => utcNow(), ':id' => $id]);

    logAudit($db, $user['id'], 'FAQ_ELIMINADA', 'configuracoes', 'faqs', $id, 'FAQ eliminada: ' . mb_substr($row['pergunta'], 0, 120));
    $db->commit();

    sendJsonResponse(true, 'Pergunta Frequente eliminada com sucesso.');
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao eliminar Pergunta Frequente.');
}
