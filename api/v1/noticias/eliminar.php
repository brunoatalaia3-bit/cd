<?php
/**
 * ELIMINAÇÃO LÓGICA (SOFT DELETE) DE NOTÍCIA
 * POST/DELETE /api/v1/noticias/eliminar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'DELETE']);
$user = authenticateRequest(true);
requirePermission($user, 'noticias', 'eliminar');

$input = getJsonInput();
$id = (int)($input['id'] ?? $_GET['id'] ?? 0);
if ($id <= 0) {
    sendJsonResponse(false, 'ID da notícia é obrigatório.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();
    $db->beginTransaction();
    $curStmt = $db->prepare('SELECT id, direcao_origem_id FROM noticias WHERE id = :id AND eliminado_em IS NULL LIMIT 1 FOR UPDATE');
    $curStmt->execute([':id' => $id]);
    $current = $curStmt->fetch();
    if (!$current) {
        $db->rollBack();
        sendJsonResponse(false, 'Notícia não encontrada.', null, 404);
    }
    if (!isMunicipalWideUser($user)) {
        enforceDirectionScope($user, $current['direcao_origem_id'] !== null ? (int)$current['direcao_origem_id'] : null);
    }
    $stmt = $db->prepare("UPDATE noticias SET estado = 'arquivado', eliminado_em = :elim, atualizado_em = :atualizado WHERE id = :id AND eliminado_em IS NULL");
    $stmt->execute([':elim' => $agora, ':atualizado' => $agora, ':id' => $id]);
    logAudit($db, $user['id'], 'NOTICIA_ELIMINADA_LOGICO', 'noticias', 'noticias', $id, 'Notícia arquivada logicamente.');
    $db->commit();
    sendJsonResponse(true, 'Notícia removida logicamente com sucesso.');
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao remover notícia.');
}
