<?php
/**
 * CRIAR OU EDITAR OPERAÇÃO SETORIAL
 * POST/PUT /api/v1/operacoes/salvar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT', 'PATCH']);
$user = authenticateRequest(true);

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id']) && (int)$input['id'] > 0 ? (int)$input['id'] : 0;
requirePermission($user, 'direcoes', $id > 0 ? 'editar' : 'criar');

$tiposValidos = ['fiscalizacao', 'apoio_agricola', 'atividade_social', 'projeto_obra', 'manutencao_energia_agua', 'acao_ambiental', 'inspecao', 'outra'];
$titulo = trim((string)($input['titulo'] ?? ''));
$tipo = trim((string)($input['tipo_operacao'] ?? 'outra'));
$estado = trim((string)($input['estado'] ?? 'agendada'));
$visibilidade = trim((string)($input['visibilidade'] ?? 'publico'));
$progresso = isset($input['progresso_pct']) && is_numeric($input['progresso_pct'])
    ? max(0, min(100, (int)$input['progresso_pct']))
    : 0;
$direcaoId = isset($input['direcao_id']) && is_numeric($input['direcao_id']) && (int)$input['direcao_id'] > 0
    ? (int)$input['direcao_id']
    : ($user['direcao_id'] ?? null);

if ($id === 0 && $titulo === '') {
    sendJsonResponse(false, 'O título da operação é obrigatório.', null, 422);
}
if (!in_array($tipo, $tiposValidos, true)) {
    sendJsonResponse(false, 'tipo_operacao inválido.', null, 422);
}
if (!in_array($estado, ['agendada', 'em_curso', 'concluida', 'cancelada'], true)) {
    sendJsonResponse(false, 'Estado inválido para operação setorial.', null, 422);
}
if (!in_array($visibilidade, ['publico', 'interno', 'restrito'], true)) {
    $visibilidade = 'publico';
}

$dataInicio = trim((string)($input['data_inicio'] ?? ''));
$dataFim = trim((string)($input['data_fim'] ?? ''));
if ($dataInicio !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dataInicio)) {
    sendJsonResponse(false, 'data_inicio inválida (use YYYY-MM-DD).', null, 422);
}
if ($dataFim !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dataFim)) {
    sendJsonResponse(false, 'data_fim inválida (use YYYY-MM-DD).', null, 422);
}

$programaId = isset($input['programa_id']) && is_numeric($input['programa_id']) && (int)$input['programa_id'] > 0 ? (int)$input['programa_id'] : null;
$distritoId = isset($input['distrito_id']) && is_numeric($input['distrito_id']) && (int)$input['distrito_id'] > 0 ? (int)$input['distrito_id'] : null;
$bairroId = isset($input['bairro_id']) && is_numeric($input['bairro_id']) && (int)$input['bairro_id'] > 0 ? (int)$input['bairro_id'] : null;
$instituicaoId = isset($input['instituicao_id']) && is_numeric($input['instituicao_id']) && (int)$input['instituicao_id'] > 0 ? (int)$input['instituicao_id'] : null;
$cadastramentoId = isset($input['cadastramento_id']) && is_numeric($input['cadastramento_id']) && (int)$input['cadastramento_id'] > 0 ? (int)$input['cadastramento_id'] : null;

try {
    $db = getDatabaseConnection();
    $agora = utcNow();

    if ($id > 0) {
        $chk = $db->prepare('SELECT id, direcao_id FROM acoes_operacoes_setoriais WHERE id = :id AND eliminado_em IS NULL LIMIT 1');
        $chk->execute([':id' => $id]);
        $existing = $chk->fetch();
        if (!$existing) {
            sendJsonResponse(false, 'Operação setorial não encontrada.', null, 404);
        }
        if (!isMunicipalWideUser($user)) {
            enforceDirectionScope($user, (int)$existing['direcao_id']);
        }
        $targetDir = $direcaoId ?? (int)$existing['direcao_id'];
        if (!isMunicipalWideUser($user)) {
            enforceDirectionScope($user, $targetDir);
        }

        $upd = $db->prepare(
            'UPDATE acoes_operacoes_setoriais
             SET direcao_id = :dir, programa_id = :prog, tipo_operacao = :tipo, titulo = :titulo,
                 descricao = :desc, distrito_id = :dist, bairro_id = :bai, instituicao_id = :inst,
                 cadastramento_id = :cad, local_detalhe = :loc, data_inicio = :dini, data_fim = :dfim,
                 progresso_pct = :pct, resultado = :res, estado = :est, visibilidade = :vis, atualizado_em = :at
             WHERE id = :id'
        );
        $upd->execute([
            ':dir'    => $targetDir,
            ':prog'   => $programaId,
            ':tipo'   => $tipo,
            ':titulo' => mb_substr($titulo !== '' ? $titulo : 'Operação Setorial', 0, 200),
            ':desc'   => isset($input['descricao']) ? mb_substr(trim((string)$input['descricao']), 0, 5000) : null,
            ':dist'   => $distritoId,
            ':bai'    => $bairroId,
            ':inst'   => $instituicaoId,
            ':cad'    => $cadastramentoId,
            ':loc'    => isset($input['local_detalhe']) ? mb_substr(trim((string)$input['local_detalhe']), 0, 255) : null,
            ':dini'   => $dataInicio !== '' ? $dataInicio : null,
            ':dfim'   => $dataFim !== '' ? $dataFim : null,
            ':pct'    => $progresso,
            ':res'    => isset($input['resultado']) ? mb_substr(trim((string)$input['resultado']), 0, 4000) : null,
            ':est'    => $estado,
            ':vis'    => $visibilidade,
            ':at'     => $agora,
            ':id'     => $id,
        ]);

        logAudit($db, $user['id'], 'OPERACAO_EDITADA', 'direcoes', 'acoes_operacoes_setoriais', $id, "Operação setorial atualizada: {$titulo}");
        sendJsonResponse(true, 'Operação setorial atualizada com sucesso.', ['id' => $id]);
    }

    if ($direcaoId === null || $direcaoId <= 0) {
        sendJsonResponse(false, 'direcao_id é obrigatório.', null, 422);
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
        'INSERT INTO acoes_operacoes_setoriais
            (codigo_legado, direcao_id, programa_id, tipo_operacao, titulo, descricao,
             distrito_id, bairro_id, instituicao_id, cadastramento_id, local_detalhe,
             data_inicio, data_fim, progresso_pct, resultado, estado, visibilidade,
             responsavel_id, criado_em, atualizado_em)
         VALUES
            (:leg, :dir, :prog, :tipo, :titulo, :desc,
             :dist, :bai, :inst, :cad, :loc,
             :dini, :dfim, :pct, :res, :est, :vis,
             :resp, :criado, :at)'
    );
    $ins->execute([
        ':leg'    => !empty($input['codigo_legado']) ? mb_substr(trim((string)$input['codigo_legado']), 0, 120) : null,
        ':dir'    => $direcaoId,
        ':prog'   => $programaId,
        ':tipo'   => $tipo,
        ':titulo' => mb_substr($titulo, 0, 200),
        ':desc'   => isset($input['descricao']) ? mb_substr(trim((string)$input['descricao']), 0, 5000) : null,
        ':dist'   => $distritoId,
        ':bai'    => $bairroId,
        ':inst'   => $instituicaoId,
        ':cad'    => $cadastramentoId,
        ':loc'    => isset($input['local_detalhe']) ? mb_substr(trim((string)$input['local_detalhe']), 0, 255) : null,
        ':dini'   => $dataInicio !== '' ? $dataInicio : null,
        ':dfim'   => $dataFim !== '' ? $dataFim : null,
        ':pct'    => $progresso,
        ':res'    => isset($input['resultado']) ? mb_substr(trim((string)$input['resultado']), 0, 4000) : null,
        ':est'    => $estado,
        ':vis'    => $visibilidade,
        ':resp'   => $user['id'],
        ':criado' => $agora,
        ':at'     => $agora,
    ]);
    $newId = (int)$db->lastInsertId();

    logAudit($db, $user['id'], 'OPERACAO_CRIADA', 'direcoes', 'acoes_operacoes_setoriais', $newId, "Operação setorial criada ({$tipo}): {$titulo}");
    sendJsonResponse(true, 'Operação setorial criada com sucesso.', ['id' => $newId], 201);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao guardar operação setorial.');
}
