<?php
/**
 * ELIMINAÇÃO LÓGICA (SOFT DELETE) DE PROGRAMA SETORIAL
 * POST/DELETE /api/v1/programas/eliminar.php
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
    sendJsonResponse(false, 'ID do programa inválido.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();
    $db->beginTransaction();

    $chk = $db->prepare('SELECT id, titulo, direcao_id FROM programas_setoriais WHERE id = :id AND eliminado_em IS NULL LIMIT 1 FOR UPDATE');
    $chk->execute([':id' => $id]);
    $row = $chk->fetch();
    if (!$row) {
        $db->rollBack();
        sendJsonResponse(false, 'Programa setorial não encontrado.', null, 404);
    }
    if (!isMunicipalWideUser($user)) {
        enforceDirectionScope($user, (int)$row['direcao_id']);
    }

    $upd = $db->prepare('UPDATE programas_setoriais SET eliminado_em = :elim, atualizado_em = :at WHERE id = :id');
    $upd->execute([':elim' => $agora, ':at' => $agora, ':id' => $id]);

    logAudit($db, $user['id'], 'PROGRAMA_ELIMINADO_LOGICO', 'direcoes', 'programas_setoriais', $id, "Programa arquivado: {$row['titulo']}");
    $db->commit();

    sendJsonResponse(true, 'Programa setorial eliminado com sucesso.');
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao eliminar programa setorial.');
}
