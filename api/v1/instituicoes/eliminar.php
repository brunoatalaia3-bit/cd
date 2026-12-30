<?php
/**
 * ELIMINAÇÃO LÓGICA (SOFT DELETE) DE INSTITUIÇÃO
 * POST/DELETE /api/v1/instituicoes/eliminar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'DELETE']);
$user = authenticateRequest(true);
requirePermission($user, 'instituicoes', 'eliminar');

$input = getJsonInput();
$id = (int)($input['id'] ?? $_GET['id'] ?? 0);
if ($id <= 0) {
    sendJsonResponse(false, 'ID da instituição é obrigatório.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();

    $db->beginTransaction();
    $curStmt = $db->prepare('SELECT id, direcao_id FROM instituicoes WHERE id = :id AND eliminado_em IS NULL LIMIT 1 FOR UPDATE');
    $curStmt->execute([':id' => $id]);
    $current = $curStmt->fetch();
    if (!$current) {
        $db->rollBack();
        sendJsonResponse(false, 'Instituição não encontrada.', null, 404);
    }

    if (!isMunicipalWideUser($user)) {
        enforceDirectionScope($user, $current['direcao_id'] !== null ? (int)$current['direcao_id'] : null);
    }

    $stmt = $db->prepare(
        "UPDATE instituicoes
         SET ativo = 0, estado_aprovacao = 'arquivada', eliminado_em = :elim, atualizado_por_id = :actor, atualizado_em = :atualizado
         WHERE id = :id AND eliminado_em IS NULL"
    );
    $stmt->execute([':elim' => $agora, ':actor' => $user['id'], ':atualizado' => $agora, ':id' => $id]);

    // Encontra todos os coordenadores vinculados à instituição antes de remover o vínculo 1:1
    $coordStmt = $db->prepare(
        "SELECT DISTINCT u.id
         FROM utilizadores u
         JOIN perfis_acesso p ON p.id = u.perfil_id
         LEFT JOIN instituicao_coordenador_ativo ica ON ica.utilizador_id = u.id
         WHERE u.eliminado_em IS NULL
           AND (p.codigo = 'coordenador_instituicao' OR u.ambito = 'instituicao')
           AND (u.instituicao_id = :inst OR ica.instituicao_id = :inst2)"
    );
    $coordStmt->execute([':inst' => $id, ':inst2' => $id]);
    $affectedCoordIds = array_map('intval', $coordStmt->fetchAll(PDO::FETCH_COLUMN));

    $delCoord = $db->prepare('DELETE FROM instituicao_coordenador_ativo WHERE instituicao_id = :inst');
    $delCoord->execute([':inst' => $id]);

    foreach ($affectedCoordIds as $coordId) {
        $inactStmt = $db->prepare("UPDATE utilizadores SET estado = 'inativo', instituicao_id = NULL, atualizado_por_id = :actor, atualizado_em = :agora WHERE id = :uid");
        $inactStmt->execute([':actor' => $user['id'], ':agora' => $agora, ':uid' => $coordId]);
        revokeAllUserSessions($db, $coordId);
        logAudit($db, $user['id'], 'COORDENADOR_DESATIVADO_POR_ARQUIVO', 'utilizadores', 'utilizadores', $coordId, "Conta desativada automaticamente porque a instituição ID {$id} foi arquivada.");
    }

    logAudit($db, $user['id'], 'INSTITUICAO_ELIMINADA_LOGICO', 'instituicoes', 'instituicoes', $id, 'Instituição arquivada logicamente (soft delete).');
    $db->commit();

    sendJsonResponse(true, 'Instituição removida logicamente com sucesso.');
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao remover instituição.');
}
