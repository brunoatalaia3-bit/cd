<?php
/**
 * ELIMINAÇÃO LÓGICA (SOFT DELETE) DE OCORRÊNCIA DE CONSELHO
 * POST/DELETE /api/v1/conselhos/eliminar.php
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
    sendJsonResponse(false, 'ID da ocorrência inválido.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();
    $db->beginTransaction();

    $chk = $db->prepare('SELECT id, titulo, direcao_tutela_id FROM conselhos_ocorrencias WHERE id = :id AND eliminado_em IS NULL LIMIT 1 FOR UPDATE');
    $chk->execute([':id' => $id]);
    $row = $chk->fetch();
    if (!$row) {
        $db->rollBack();
        sendJsonResponse(false, 'Ocorrência não encontrada.', null, 404);
    }
    if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao') {
        enforceDirectionScope($user, $row['direcao_tutela_id'] !== null ? (int)$row['direcao_tutela_id'] : null);
    }

    $upd = $db->prepare('UPDATE conselhos_ocorrencias SET eliminado_em = :elim, atualizado_em = :at WHERE id = :id');
    $upd->execute([':elim' => $agora, ':at' => $agora, ':id' => $id]);

    logAudit($db, $user['id'], 'CONSELHO_OCORRENCIA_ELIMINADA', 'protocolos', 'conselhos_ocorrencias', $id, "Ocorrência arquivada: {$row['titulo']}");
    $db->commit();

    sendJsonResponse(true, 'Ocorrência eliminada logicamente com sucesso.');
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao eliminar ocorrência.');
}
