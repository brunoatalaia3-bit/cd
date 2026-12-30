<?php
/**
 * CRIAR OU EDITAR OCORRÊNCIA DE CONSELHO MUNICIPAL
 * POST/PUT /api/v1/conselhos/salvar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT', 'PATCH']);
$user = authenticateRequest(true);

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id']) && (int)$input['id'] > 0 ? (int)$input['id'] : 0;
requirePermission($user, 'protocolos', $id > 0 ? 'editar' : 'criar');

$titulo = trim((string)($input['titulo'] ?? $input['assunto'] ?? ''));
$descricao = trim((string)($input['descricao'] ?? ''));
$prioridade = strtolower(trim((string)($input['prioridade'] ?? 'media')));
if ($prioridade === 'urgente') {
    $prioridade = 'critica';
} elseif ($prioridade === 'média') {
    $prioridade = 'media';
}
if (!in_array($prioridade, ['baixa', 'media', 'alta', 'critica'], true)) {
    $prioridade = 'media';
}

$estado = strtolower(trim((string)($input['estado'] ?? 'auscultado_conselho')));
if (!in_array($estado, ['auscultado_conselho', 'deliberado', 'encaminhado_tutela', 'em_intervencao', 'resolvido'], true)) {
    sendJsonResponse(false, 'Estado inválido para ocorrência de conselho.', null, 422);
}

$conselhoId = isset($input['conselho_id']) && is_numeric($input['conselho_id']) && (int)$input['conselho_id'] > 0 ? (int)$input['conselho_id'] : 0;
$conselhoCodigo = trim((string)($input['conselho_codigo'] ?? ''));
$direcaoTutelaId = isset($input['direcao_tutela_id']) && is_numeric($input['direcao_tutela_id']) && (int)$input['direcao_tutela_id'] > 0 ? (int)$input['direcao_tutela_id'] : null;
$distritoId = isset($input['distrito_id']) && is_numeric($input['distrito_id']) && (int)$input['distrito_id'] > 0 ? (int)$input['distrito_id'] : null;
$bairroId = isset($input['bairro_id']) && is_numeric($input['bairro_id']) && (int)$input['bairro_id'] > 0 ? (int)$input['bairro_id'] : null;
$dataAusc = trim((string)($input['data_auscultacao'] ?? ''));
if ($dataAusc !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dataAusc)) {
    sendJsonResponse(false, 'data_auscultacao inválida (use YYYY-MM-DD).', null, 422);
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();

    if ($conselhoId <= 0 && $conselhoCodigo !== '') {
        $cStmt = $db->prepare('SELECT id FROM conselhos_municipais WHERE codigo = :cod LIMIT 1');
        $cStmt->execute([':cod' => strtoupper($conselhoCodigo)]);
        $conselhoId = (int)($cStmt->fetchColumn() ?: 0);
    }

    if ($id > 0) {
        $chk = $db->prepare('SELECT id, direcao_tutela_id FROM conselhos_ocorrencias WHERE id = :id AND eliminado_em IS NULL LIMIT 1');
        $chk->execute([':id' => $id]);
        $existing = $chk->fetch();
        if (!$existing) {
            sendJsonResponse(false, 'Ocorrência não encontrada.', null, 404);
        }
        if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao') {
            enforceDirectionScope($user, $existing['direcao_tutela_id'] !== null ? (int)$existing['direcao_tutela_id'] : null);
        }

        $upd = $db->prepare(
            'UPDATE conselhos_ocorrencias
             SET titulo = :titulo, descricao = :desc, prioridade = :prio, estado = :est,
                 direcao_tutela_id = COALESCE(:dir, direcao_tutela_id),
                 distrito_id = :dist, bairro_id = :bai,
                 parecer_deliberacao = :par, data_auscultacao = :dt, atualizado_em = :at
             WHERE id = :id'
        );
        $upd->execute([
            ':titulo' => mb_substr($titulo !== '' ? $titulo : 'Ocorrência', 0, 200),
            ':desc'   => mb_substr($descricao, 0, 5000),
            ':prio'   => $prioridade,
            ':est'    => $estado,
            ':dir'    => $direcaoTutelaId,
            ':dist'   => $distritoId,
            ':bai'    => $bairroId,
            ':par'    => isset($input['parecer_deliberacao']) ? mb_substr(trim((string)$input['parecer_deliberacao']), 0, 4000) : null,
            ':dt'     => $dataAusc !== '' ? $dataAusc : null,
            ':at'     => $agora,
            ':id'     => $id,
        ]);
        logAudit($db, $user['id'], 'CONSELHO_OCORRENCIA_EDITADA', 'protocolos', 'conselhos_ocorrencias', $id, "Ocorrência atualizada: {$titulo}");
        sendJsonResponse(true, 'Ocorrência atualizada com sucesso.', ['id' => $id]);
    }

    if ($titulo === '' || $descricao === '') {
        sendJsonResponse(false, 'Título e descrição da ocorrência são obrigatórios.', null, 422);
    }
    if ($conselhoId <= 0) {
        sendJsonResponse(false, 'conselho_id ou conselho_codigo válido é obrigatório.', null, 422);
    }

    $ins = $db->prepare(
        'INSERT INTO conselhos_ocorrencias
            (codigo_legado, conselho_id, titulo, descricao, prioridade, estado,
             direcao_tutela_id, distrito_id, bairro_id, parecer_deliberacao,
             responsavel_id, data_auscultacao, criado_em, atualizado_em)
         VALUES
            (:leg, :cid, :titulo, :desc, :prio, :est,
             :dir, :dist, :bai, :par,
             :resp, :dt, :criado, :at)'
    );
    $ins->execute([
        ':leg'    => !empty($input['codigo_legado']) ? mb_substr(trim((string)$input['codigo_legado']), 0, 120) : null,
        ':cid'    => $conselhoId,
        ':titulo' => mb_substr($titulo, 0, 200),
        ':desc'   => mb_substr($descricao, 0, 5000),
        ':prio'   => $prioridade,
        ':est'    => $estado,
        ':dir'    => $direcaoTutelaId,
        ':dist'   => $distritoId,
        ':bai'    => $bairroId,
        ':par'    => isset($input['parecer_deliberacao']) ? mb_substr(trim((string)$input['parecer_deliberacao']), 0, 4000) : null,
        ':resp'   => $user['id'],
        ':dt'     => $dataAusc !== '' ? $dataAusc : gmdate('Y-m-d'),
        ':criado' => $agora,
        ':at'     => $agora,
    ]);
    $newId = (int)$db->lastInsertId();

    logAudit($db, $user['id'], 'CONSELHO_OCORRENCIA_CRIADA', 'protocolos', 'conselhos_ocorrencias', $newId, "Ocorrência de conselho registada: {$titulo}");
    sendJsonResponse(true, 'Ocorrência registada com sucesso.', ['id' => $newId], 201);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao guardar ocorrência de conselho.');
}
