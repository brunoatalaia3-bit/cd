<?php
/**
 * EDITAR OU APROVAR/REJEITAR ITEM DA GALERIA MUNICIPAL
 * POST/PUT /api/v1/galeria/editar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT', 'PATCH']);
$user = authenticateRequest(true);
requirePermission($user, 'galeria', 'editar');

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id']) ? (int)$input['id'] : 0;
if ($id <= 0) {
    sendJsonResponse(false, 'ID do item de galeria é obrigatório.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $curStmt = $db->prepare('SELECT * FROM galeria_itens WHERE id = :id AND eliminado_em IS NULL LIMIT 1');
    $curStmt->execute([':id' => $id]);
    $current = $curStmt->fetch();
    if (!$current) {
        sendJsonResponse(false, 'Item de galeria não encontrado.', null, 404);
    }

    if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao') {
        enforceDirectionScope($user, $current['direcao_origem_id'] !== null ? (int)$current['direcao_origem_id'] : null);
    }

    $updates = [];
    $params = [':id' => $id];

    if (array_key_exists('titulo', $input)) {
        $titulo = trim((string)$input['titulo']);
        if ($titulo === '') {
            sendJsonResponse(false, 'O título não pode ficar vazio.', null, 422);
        }
        $updates[] = 'titulo = :titulo';
        $params[':titulo'] = mb_substr($titulo, 0, 200);
    }
    if (array_key_exists('categoria', $input)) {
        $cat = trim((string)$input['categoria']);
        $updates[] = 'categoria = :cat';
        $params[':cat'] = mb_substr($cat !== '' ? $cat : 'Geral', 0, 80);
    }
    if (array_key_exists('origem_texto', $input) || array_key_exists('origem', $input)) {
        $orig = trim((string)($input['origem_texto'] ?? $input['origem']));
        $updates[] = 'origem_texto = :origem';
        $params[':origem'] = $orig !== '' ? mb_substr($orig, 0, 160) : null;
    }
    if (array_key_exists('data_registo', $input)) {
        $dreg = trim((string)$input['data_registo']);
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $dreg)) {
            $updates[] = 'data_registo = :dreg';
            $params[':dreg'] = $dreg;
        }
    }
    if (array_key_exists('imagem_doc_id', $input)) {
        $docId = is_numeric($input['imagem_doc_id']) ? (int)$input['imagem_doc_id'] : 0;
        if ($docId <= 0) {
            sendJsonResponse(false, 'imagem_doc_id inválido.', null, 422);
        }
        $chkDoc = $db->prepare('SELECT id FROM documentos WHERE id = :did AND eliminado_em IS NULL LIMIT 1');
        $chkDoc->execute([':did' => $docId]);
        if (!$chkDoc->fetch()) {
            sendJsonResponse(false, 'Documento de imagem indicado não existe.', null, 422);
        }
        $updates[] = 'imagem_doc_id = :doc_id';
        $params[':doc_id'] = $docId;
    }
    if (array_key_exists('estado', $input)) {
        $novoEstado = trim((string)$input['estado']);
        if (!in_array($novoEstado, ['pendente_revisao', 'publicado', 'rejeitado', 'arquivado'], true)) {
            sendJsonResponse(false, 'Estado inválido para galeria.', null, 422);
        }
        if (in_array($novoEstado, ['publicado', 'rejeitado'], true)) {
            requirePermission($user, 'galeria', 'aprovar');
            $updates[] = 'aprovado_por_id = :aprov_uid';
            $params[':aprov_uid'] = $user['id'];
        }
        $updates[] = 'estado = :estado';
        $params[':estado'] = $novoEstado;
    }

    if (empty($updates)) {
        sendJsonResponse(false, 'Nenhum campo válido fornecido para atualização.', null, 400);
    }

    $db->beginTransaction();
    $stmt = $db->prepare('UPDATE galeria_itens SET ' . implode(', ', $updates) . ' WHERE id = :id');
    $stmt->execute($params);

    logAudit($db, $user['id'], 'GALERIA_EDITADA', 'galeria', 'galeria_itens', $id, "Item de galeria #{$id} atualizado.");
    $db->commit();

    sendJsonResponse(true, 'Item da galeria atualizado com sucesso.', ['id' => $id]);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao atualizar item da galeria.');
}
