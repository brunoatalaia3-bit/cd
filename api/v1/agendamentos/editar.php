<?php
/**
 * EDITAR / ATUALIZAR ESTADO DE AGENDAMENTO
 * POST/PUT/PATCH /api/v1/agendamentos/editar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT', 'PATCH']);
$user = authenticateRequest(true);
requirePermission($user, 'protocolos', 'editar');

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id']) ? (int)$input['id'] : 0;
if ($id <= 0) {
    sendJsonResponse(false, 'ID do agendamento é obrigatório.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $curStmt = $db->prepare('SELECT id, codigo_agendamento, direcao_id, estado FROM agendamentos WHERE id = :id LIMIT 1');
    $curStmt->execute([':id' => $id]);
    $current = $curStmt->fetch();
    if (!$current) {
        sendJsonResponse(false, 'Agendamento não encontrado.', null, 404);
    }

    if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao') {
        enforceDirectionScope($user, $current['direcao_id'] !== null ? (int)$current['direcao_id'] : null);
    }

    $updates = [];
    $params = [':id' => $id, ':atualizado' => utcNow()];

    if (array_key_exists('data_agendada', $input)) {
        $dt = trim((string)$input['data_agendada']);
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dt)) {
            sendJsonResponse(false, 'data_agendada inválida (use YYYY-MM-DD).', null, 422);
        }
        $updates[] = 'data_agendada = :dt';
        $params[':dt'] = $dt;
    }

    if (array_key_exists('hora_agendada', $input)) {
        $hr = trim((string)$input['hora_agendada']);
        if (!preg_match('/^\d{2}:\d{2}(:\d{2})?$/', $hr)) {
            sendJsonResponse(false, 'hora_agendada inválida (use HH:MM).', null, 422);
        }
        if (strlen($hr) === 5) {
            $hr .= ':00';
        }
        $updates[] = 'hora_agendada = :hr';
        $params[':hr'] = $hr;
    }

    if (array_key_exists('assunto', $input)) {
        $assunto = trim((string)$input['assunto']);
        if ($assunto === '') {
            sendJsonResponse(false, 'O assunto não pode ficar vazio.', null, 422);
        }
        $updates[] = 'assunto = :assunto';
        $params[':assunto'] = mb_substr($assunto, 0, 2000);
    }

    if (array_key_exists('direcao_id', $input)) {
        $dirId = is_numeric($input['direcao_id']) && (int)$input['direcao_id'] > 0 ? (int)$input['direcao_id'] : null;
        if ($dirId !== null) {
            $chkDir = $db->prepare('SELECT id FROM direcoes WHERE id = :did AND ativo = 1 AND eliminado_em IS NULL LIMIT 1');
            $chkDir->execute([':did' => $dirId]);
            if (!$chkDir->fetch()) {
                sendJsonResponse(false, 'Direção municipal indicada não existe.', null, 422);
            }
        }
        $updates[] = 'direcao_id = :dir_id';
        $params[':dir_id'] = $dirId;
    }

    if (array_key_exists('estado', $input)) {
        $novoEstado = trim((string)$input['estado']);
        if (!in_array($novoEstado, ['pendente', 'confirmado', 'atendido', 'cancelado', 'faltou'], true)) {
            sendJsonResponse(false, 'Estado inválido para agendamento.', null, 422);
        }
        $updates[] = 'estado = :estado';
        $params[':estado'] = $novoEstado;
        if ($novoEstado === 'atendido') {
            $updates[] = 'atendido_por_id = :atendido_por';
            $params[':atendido_por'] = $user['id'];
        }
    }

    if (empty($updates)) {
        sendJsonResponse(false, 'Nenhum campo válido fornecido para atualização.', null, 400);
    }

    $updates[] = 'atualizado_em = :atualizado';
    $db->beginTransaction();
    $stmt = $db->prepare('UPDATE agendamentos SET ' . implode(', ', $updates) . ' WHERE id = :id');
    $stmt->execute($params);

    logAudit($db, $user['id'], 'AGENDAMENTO_EDITADO', 'protocolos', 'agendamentos', $id, "Agendamento atualizado: {$current['codigo_agendamento']}");
    $db->commit();

    sendJsonResponse(true, 'Agendamento atualizado com sucesso.', ['id' => $id]);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao atualizar agendamento.');
}
