<?php
/**
 * CRIAR OU ATUALIZAR INDICADOR MUNICIPAL (UPSERT IDEMPOTENTE)
 * POST/PUT /api/v1/indicadores/salvar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT', 'PATCH']);
$user = authenticateRequest(true);
requirePermission($user, 'configuracoes', 'editar');

$input = getJsonInput();
$escopo = trim((string)($input['escopo'] ?? 'direcao'));
$chave = trim((string)($input['chave'] ?? ''));
$rotulo = trim((string)($input['rotulo'] ?? ''));
$periodo = trim((string)($input['periodo_referencia'] ?? 'atual'));
$valorBase = isset($input['valor_base']) && is_numeric($input['valor_base']) ? (float)$input['valor_base'] : 0.0;
$unidade = isset($input['unidade']) ? mb_substr(trim((string)$input['unidade']), 0, 40) : null;
$visibilidade = trim((string)($input['visibilidade'] ?? 'publico'));
$autoSync = array_key_exists('auto_sync', $input) ? (!empty($input['auto_sync']) ? 1 : 0) : 1;
$ordem = isset($input['ordem']) && is_numeric($input['ordem']) ? max(0, (int)$input['ordem']) : 0;
$direcaoId = isset($input['direcao_id']) && is_numeric($input['direcao_id']) && (int)$input['direcao_id'] > 0 ? (int)$input['direcao_id'] : null;

if (!in_array($escopo, ['global_portal', 'direcao'], true)) {
    sendJsonResponse(false, 'escopo inválido.', null, 422);
}
if ($chave === '' || !preg_match('/^[a-zA-Z0-9_.-]+$/', $chave)) {
    sendJsonResponse(false, 'chave inválida (use apenas letras, números, _, . ou -).', null, 422);
}
if ($rotulo === '') {
    sendJsonResponse(false, 'O rótulo do indicador é obrigatório.', null, 422);
}
if (!in_array($visibilidade, ['publico', 'interno'], true)) {
    $visibilidade = 'publico';
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();

    $stmt = $db->prepare(
        'INSERT INTO indicadores_municipais
            (escopo, direcao_id, chave, rotulo, valor_base, unidade, auto_sync, periodo_referencia,
             visibilidade, ordem, atualizado_por_id, atualizado_em)
         VALUES
            (:escopo, :dir, :chave, :rotulo, :val, :uni, :sync, :per,
             :vis, :ord, :uid, :at)
         ON DUPLICATE KEY UPDATE
            direcao_id = VALUES(direcao_id),
            rotulo = VALUES(rotulo),
            valor_base = VALUES(valor_base),
            unidade = VALUES(unidade),
            auto_sync = VALUES(auto_sync),
            visibilidade = VALUES(visibilidade),
            ordem = VALUES(ordem),
            atualizado_por_id = VALUES(atualizado_por_id),
            atualizado_em = VALUES(atualizado_em)'
    );
    $stmt->execute([
        ':escopo' => $escopo,
        ':dir'    => $direcaoId,
        ':chave'  => mb_substr($chave, 0, 80),
        ':rotulo' => mb_substr($rotulo, 0, 140),
        ':val'    => $valorBase,
        ':uni'    => $unidade !== '' ? $unidade : null,
        ':sync'   => $autoSync,
        ':per'    => mb_substr($periodo !== '' ? $periodo : 'atual', 0, 20),
        ':vis'    => $visibilidade,
        ':ord'    => $ordem,
        ':uid'    => $user['id'],
        ':at'     => $agora,
    ]);

    logAudit($db, $user['id'], 'INDICADOR_SALVO', 'configuracoes', 'indicadores_municipais', null, "Indicador salvo: {$escopo}/{$chave} ({$periodo})");
    sendJsonResponse(true, 'Indicador municipal guardado com sucesso.');
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao guardar indicador municipal.');
}
