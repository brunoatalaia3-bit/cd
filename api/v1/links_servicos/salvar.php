<?php
/**
 * CRIAR OU ATUALIZAR LINK DE SERVIÇO DIGITAL
 * POST/PUT /api/v1/links_servicos/salvar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT', 'PATCH']);
$user = authenticateRequest(true);
requirePermission($user, 'configuracoes', 'editar');

$input = getJsonInput();
$codigo = trim((string)($input['codigo'] ?? ''));
$grupo = trim((string)($input['grupo'] ?? 'secretaria_geral'));
$titulo = trim((string)($input['titulo'] ?? ''));
$descricao = isset($input['descricao']) ? mb_substr(trim((string)$input['descricao']), 0, 255) : null;
$urlDestino = trim((string)($input['url_destino'] ?? ''));
$tipoCartao = trim((string)($input['tipo_cartao'] ?? 'link_externo'));
$icone = isset($input['icone_nome']) ? mb_substr(trim((string)$input['icone_nome']), 0, 60) : null;
$direcaoId = isset($input['direcao_id']) && is_numeric($input['direcao_id']) && (int)$input['direcao_id'] > 0 ? (int)$input['direcao_id'] : null;
$ordem = isset($input['ordem']) && is_numeric($input['ordem']) ? max(0, (int)$input['ordem']) : 0;
$ativo = array_key_exists('ativo', $input) ? (!empty($input['ativo']) ? 1 : 0) : 1;

if ($codigo === '' || !preg_match('/^[a-zA-Z0-9_.-]+$/', $codigo)) {
    sendJsonResponse(false, 'codigo inválido.', null, 422);
}
if ($titulo === '' || $urlDestino === '') {
    sendJsonResponse(false, 'titulo e url_destino são obrigatórios.', null, 422);
}
if (preg_match('/^\s*(javascript|data|vbscript):/i', $urlDestino)) {
    sendJsonResponse(false, 'URL de destino não permitida.', null, 422);
}
if (!in_array($tipoCartao, ['link_externo', 'aviso_informativo'], true)) {
    $tipoCartao = 'link_externo';
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();

    $stmt = $db->prepare(
        'INSERT INTO links_servicos_digitais
            (codigo, grupo, titulo, descricao, url_destino, tipo_cartao, icone_nome,
             direcao_id, ordem, ativo, atualizado_por_id, atualizado_em)
         VALUES
            (:cod, :grp, :tit, :desc, :url, :tipo, :ico,
             :dir, :ord, :ativo, :uid, :at)
         ON DUPLICATE KEY UPDATE
            grupo = VALUES(grupo),
            titulo = VALUES(titulo),
            descricao = VALUES(descricao),
            url_destino = VALUES(url_destino),
            tipo_cartao = VALUES(tipo_cartao),
            icone_nome = VALUES(icone_nome),
            direcao_id = VALUES(direcao_id),
            ordem = VALUES(ordem),
            ativo = VALUES(ativo),
            atualizado_por_id = VALUES(atualizado_por_id),
            atualizado_em = VALUES(atualizado_em)'
    );
    $stmt->execute([
        ':cod'   => mb_substr($codigo, 0, 60),
        ':grp'   => mb_substr($grupo !== '' ? $grupo : 'secretaria_geral', 0, 60),
        ':tit'   => mb_substr($titulo, 0, 140),
        ':desc'  => $descricao !== '' ? $descricao : null,
        ':url'   => mb_substr($urlDestino, 0, 500),
        ':tipo'  => $tipoCartao,
        ':ico'   => $icone !== '' ? $icone : null,
        ':dir'   => $direcaoId,
        ':ord'   => $ordem,
        ':ativo' => $ativo,
        ':uid'   => $user['id'],
        ':at'    => $agora,
    ]);

    logAudit($db, $user['id'], 'LINK_SERVICO_SALVO', 'configuracoes', 'links_servicos_digitais', null, "Link de serviço guardado: {$codigo}");
    sendJsonResponse(true, 'Link de serviço digital guardado com sucesso.');
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao guardar link de serviço digital.');
}
