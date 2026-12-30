<?php
/**
 * ELIMINAÇÃO LÓGICA (SOFT DELETE) DE DOCUMENTO
 * POST/DELETE /api/v1/documentos/eliminar.php
 * Mantém o ficheiro físico intacto para recuperação/auditoria; remove apenas da listagem ativa.
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'DELETE']);
$user = authenticateRequest(true);
requirePermission($user, 'documentos', 'eliminar');

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id'])
    ? (int)$input['id']
    : (isset($_GET['id']) && is_numeric($_GET['id']) ? (int)$_GET['id'] : 0);
$uuid = trim((string)($input['uuid'] ?? $_GET['uuid'] ?? ''));

if ($id <= 0 && $uuid === '') {
    sendJsonResponse(false, 'Informe o id ou uuid do documento.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $db->beginTransaction();

    if ($id > 0) {
        $stmt = $db->prepare('SELECT id, uuid_publico, nome_original, enviado_por_id FROM documentos WHERE id = :id AND eliminado_em IS NULL LIMIT 1 FOR UPDATE');
        $stmt->execute([':id' => $id]);
    } else {
        $stmt = $db->prepare('SELECT id, uuid_publico, nome_original, enviado_por_id FROM documentos WHERE uuid_publico = :uuid AND eliminado_em IS NULL LIMIT 1 FOR UPDATE');
        $stmt->execute([':uuid' => $uuid]);
    }
    $doc = $stmt->fetch();
    if (!$doc) {
        $db->rollBack();
        sendJsonResponse(false, 'Documento não encontrado.', null, 404);
    }

    if (!isMunicipalWideUser($user) && (int)($doc['enviado_por_id'] ?? 0) !== (int)$user['id']) {
        $db->rollBack();
        sendJsonResponse(false, 'Apenas o autor ou administradores municipais podem remover este documento.', null, 403);
    }

    $agora = utcNow();
    $upd = $db->prepare("UPDATE documentos SET estado = 'arquivado', eliminado_em = :elim WHERE id = :id");
    $upd->execute([':elim' => $agora, ':id' => (int)$doc['id']]);

    logAudit($db, $user['id'], 'DOCUMENTO_ELIMINADO_LOGICO', 'documentos', 'documentos', (int)$doc['id'], "Documento removido logicamente: {$doc['nome_original']}");
    $db->commit();

    sendJsonResponse(true, 'Documento removido logicamente com sucesso.');
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao eliminar documento.');
}
