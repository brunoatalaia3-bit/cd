<?php
/**
 * EDITAR / ATUALIZAR PEDIDO DE TRANSPORTE
 * POST/PUT/PATCH /api/v1/transportes/editar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT', 'PATCH']);
$user = authenticateRequest(true);
requirePermission($user, 'transportes', 'editar');

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id']) ? (int)$input['id'] : 0;
if ($id <= 0) {
    sendJsonResponse(false, 'ID do pedido de transporte é obrigatório.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $curStmt = $db->prepare('SELECT id, estado, direcao_responsavel_id FROM pedidos_transporte WHERE id = :id AND eliminado_em IS NULL LIMIT 1');
    $curStmt->execute([':id' => $id]);
    $current = $curStmt->fetch();
    if (!$current) {
        sendJsonResponse(false, 'Pedido de transporte não encontrado.', null, 404);
    }

    if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao' && $current['direcao_responsavel_id'] !== null) {
        enforceDirectionScope($user, (int)$current['direcao_responsavel_id']);
    }

    $updates = [];
    $params = [':id' => $id, ':atualizado' => utcNow()];

    $textFields = [
        'tipo_pedido'          => 60,
        'solicitante_nome'     => 160,
        'solicitante_telefone' => 40,
        'origem'               => 255,
        'destino'              => 255,
        'descricao'            => 4000,
    ];
    foreach ($textFields as $field => $maxLen) {
        if (array_key_exists($field, $input)) {
            $val = trim((string)$input[$field]);
            $updates[] = "`{$field}` = :f_{$field}";
            $params[":f_{$field}"] = $val !== '' ? mb_substr($val, 0, $maxLen) : null;
        }
    }

    if (array_key_exists('data_prevista', $input)) {
        $dt = trim((string)$input['data_prevista']);
        if ($dt !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dt)) {
            sendJsonResponse(false, 'data_prevista inválida (use YYYY-MM-DD).', null, 422);
        }
        $updates[] = 'data_prevista = :data_prevista';
        $params[':data_prevista'] = $dt !== '' ? $dt : null;
    }

    if (array_key_exists('distrito_id', $input)) {
        $distId = is_numeric($input['distrito_id']) && (int)$input['distrito_id'] > 0 ? (int)$input['distrito_id'] : null;
        if ($distId !== null) {
            $chkDist = $db->prepare('SELECT id FROM distritos WHERE id = :did AND ativo = 1 LIMIT 1');
            $chkDist->execute([':did' => $distId]);
            if (!$chkDist->fetch()) {
                sendJsonResponse(false, 'Distrito indicado não existe.', null, 422);
            }
        }
        $updates[] = 'distrito_id = :distrito_id';
        $params[':distrito_id'] = $distId;
    }

    if (array_key_exists('direcao_responsavel_id', $input)) {
        $dirId = is_numeric($input['direcao_responsavel_id']) && (int)$input['direcao_responsavel_id'] > 0 ? (int)$input['direcao_responsavel_id'] : null;
        if ($dirId !== null) {
            $chkDir = $db->prepare('SELECT id FROM direcoes WHERE id = :did AND ativo = 1 AND eliminado_em IS NULL LIMIT 1');
            $chkDir->execute([':did' => $dirId]);
            if (!$chkDir->fetch()) {
                sendJsonResponse(false, 'Direção responsável indicada não existe.', null, 422);
            }
        }
        $updates[] = 'direcao_responsavel_id = :dir_resp';
        $params[':dir_resp'] = $dirId;
    }

    if (array_key_exists('responsavel_id', $input)) {
        $respId = is_numeric($input['responsavel_id']) && (int)$input['responsavel_id'] > 0 ? (int)$input['responsavel_id'] : null;
        $updates[] = 'responsavel_id = :resp_id';
        $params[':resp_id'] = $respId;
    }

    if (array_key_exists('estado', $input)) {
        $novoEstado = trim((string)$input['estado']);
        if (!in_array($novoEstado, ['recebido', 'em_analise', 'encaminhado', 'concluido', 'rejeitado'], true)) {
            sendJsonResponse(false, 'Estado inválido para pedido de transporte.', null, 422);
        }
        $updates[] = 'estado = :estado';
        $params[':estado'] = $novoEstado;
    }

    if (empty($updates)) {
        sendJsonResponse(false, 'Nenhum campo válido fornecido para atualização.', null, 400);
    }

    $updates[] = 'atualizado_em = :atualizado';
    $db->beginTransaction();
    $stmt = $db->prepare('UPDATE pedidos_transporte SET ' . implode(', ', $updates) . ' WHERE id = :id');
    $stmt->execute($params);

    logAudit($db, $user['id'], 'TRANSPORTE_EDITADO', 'transportes', 'pedidos_transporte', $id, 'Pedido de transporte atualizado.');
    $db->commit();

    sendJsonResponse(true, 'Pedido de transporte atualizado com sucesso.', ['id' => $id]);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao atualizar pedido de transporte.');
}
