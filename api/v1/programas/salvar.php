<?php
/**
 * CRIAR OU EDITAR PROGRAMA SETORIAL
 * POST/PUT /api/v1/programas/salvar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT', 'PATCH']);
$user = authenticateRequest(true);

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id']) && (int)$input['id'] > 0 ? (int)$input['id'] : 0;
requirePermission($user, 'direcoes', $id > 0 ? 'editar' : 'criar');

$titulo = trim((string)($input['titulo'] ?? ''));
$area = trim((string)($input['area_tematica'] ?? 'geral'));
$direcaoId = isset($input['direcao_id']) && is_numeric($input['direcao_id']) && (int)$input['direcao_id'] > 0
    ? (int)$input['direcao_id']
    : ($user['direcao_id'] ?? null);
$estado = trim((string)($input['estado'] ?? 'planeado'));
$visibilidade = trim((string)($input['visibilidade'] ?? 'publico'));

if ($id === 0 && $titulo === '') {
    sendJsonResponse(false, 'O título do programa é obrigatório.', null, 422);
}
if (!in_array($estado, ['planeado', 'ativo', 'concluido', 'suspenso'], true)) {
    sendJsonResponse(false, 'Estado inválido para programa setorial.', null, 422);
}
if (!in_array($visibilidade, ['publico', 'interno', 'restrito'], true)) {
    $visibilidade = 'publico';
}

$distritoId = isset($input['distrito_id']) && is_numeric($input['distrito_id']) && (int)$input['distrito_id'] > 0 ? (int)$input['distrito_id'] : null;
$orcamento = isset($input['orcamento_kz']) && is_numeric($input['orcamento_kz']) ? (float)$input['orcamento_kz'] : null;
$benef = isset($input['beneficiarios_previstos']) && is_numeric($input['beneficiarios_previstos']) ? max(0, (int)$input['beneficiarios_previstos']) : null;
$dataInicio = trim((string)($input['data_inicio'] ?? ''));
$dataFim = trim((string)($input['data_fim'] ?? ''));
if ($dataInicio !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dataInicio)) {
    sendJsonResponse(false, 'data_inicio inválida (use YYYY-MM-DD).', null, 422);
}
if ($dataFim !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dataFim)) {
    sendJsonResponse(false, 'data_fim inválida (use YYYY-MM-DD).', null, 422);
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();

    if ($id > 0) {
        $chk = $db->prepare('SELECT id, direcao_id FROM programas_setoriais WHERE id = :id AND eliminado_em IS NULL LIMIT 1');
        $chk->execute([':id' => $id]);
        $existing = $chk->fetch();
        if (!$existing) {
            sendJsonResponse(false, 'Programa setorial não encontrado.', null, 404);
        }
        if (!isMunicipalWideUser($user)) {
            enforceDirectionScope($user, (int)$existing['direcao_id']);
        }
        $targetDir = $direcaoId ?? (int)$existing['direcao_id'];
        if (!isMunicipalWideUser($user)) {
            enforceDirectionScope($user, $targetDir);
        }

        $stmt = $db->prepare(
            'UPDATE programas_setoriais
             SET direcao_id = :dir, area_tematica = :area, titulo = :titulo, descricao = :desc,
                 publico_alvo = :pub, orcamento_kz = :orc, beneficiarios_previstos = :ben,
                 distrito_id = :dist, data_inicio = :dini, data_fim = :dfim,
                 estado = :est, visibilidade = :vis, atualizado_em = :at
             WHERE id = :id'
        );
        $stmt->execute([
            ':dir'    => $targetDir,
            ':area'   => mb_substr($area !== '' ? $area : 'geral', 0, 60),
            ':titulo' => mb_substr($titulo !== '' ? $titulo : 'Programa Setorial', 0, 200),
            ':desc'   => isset($input['descricao']) ? mb_substr(trim((string)$input['descricao']), 0, 5000) : null,
            ':pub'    => isset($input['publico_alvo']) ? mb_substr(trim((string)$input['publico_alvo']), 0, 200) : null,
            ':orc'    => $orcamento,
            ':ben'    => $benef,
            ':dist'   => $distritoId,
            ':dini'   => $dataInicio !== '' ? $dataInicio : null,
            ':dfim'   => $dataFim !== '' ? $dataFim : null,
            ':est'    => $estado,
            ':vis'    => $visibilidade,
            ':at'     => $agora,
            ':id'     => $id,
        ]);

        logAudit($db, $user['id'], 'PROGRAMA_EDITADO', 'direcoes', 'programas_setoriais', $id, "Programa setorial atualizado: {$titulo}");
        sendJsonResponse(true, 'Programa setorial atualizado com sucesso.', ['id' => $id]);
    }

    if ($direcaoId === null || $direcaoId <= 0) {
        sendJsonResponse(false, 'direcao_id é obrigatório para criar um programa setorial.', null, 422);
    }
    if (!isMunicipalWideUser($user)) {
        enforceDirectionScope($user, $direcaoId);
    }
    $chkDir = $db->prepare('SELECT id FROM direcoes WHERE id = :did AND ativo = 1 AND eliminado_em IS NULL LIMIT 1');
    $chkDir->execute([':did' => $direcaoId]);
    if (!$chkDir->fetch()) {
        sendJsonResponse(false, 'Direção municipal indicada não existe.', null, 422);
    }

    $ins = $db->prepare(
        'INSERT INTO programas_setoriais
            (codigo_legado, direcao_id, area_tematica, titulo, descricao, publico_alvo,
             orcamento_kz, beneficiarios_previstos, distrito_id, data_inicio, data_fim,
             estado, visibilidade, responsavel_id, criado_em, atualizado_em)
         VALUES
            (:leg, :dir, :area, :titulo, :desc, :pub,
             :orc, :ben, :dist, :dini, :dfim,
             :est, :vis, :resp, :criado, :at)'
    );
    $ins->execute([
        ':leg'    => !empty($input['codigo_legado']) ? mb_substr(trim((string)$input['codigo_legado']), 0, 120) : null,
        ':dir'    => $direcaoId,
        ':area'   => mb_substr($area !== '' ? $area : 'geral', 0, 60),
        ':titulo' => mb_substr($titulo, 0, 200),
        ':desc'   => isset($input['descricao']) ? mb_substr(trim((string)$input['descricao']), 0, 5000) : null,
        ':pub'    => isset($input['publico_alvo']) ? mb_substr(trim((string)$input['publico_alvo']), 0, 200) : null,
        ':orc'    => $orcamento,
        ':ben'    => $benef,
        ':dist'   => $distritoId,
        ':dini'   => $dataInicio !== '' ? $dataInicio : null,
        ':dfim'   => $dataFim !== '' ? $dataFim : null,
        ':est'    => $estado,
        ':vis'    => $visibilidade,
        ':resp'   => $user['id'],
        ':criado' => $agora,
        ':at'     => $agora,
    ]);
    $newId = (int)$db->lastInsertId();

    logAudit($db, $user['id'], 'PROGRAMA_CRIADO', 'direcoes', 'programas_setoriais', $newId, "Programa setorial criado: {$titulo}");
    sendJsonResponse(true, 'Programa setorial criado com sucesso.', ['id' => $newId], 201);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao guardar programa setorial.');
}
