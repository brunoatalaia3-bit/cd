<?php
/**
 * CRIAR OU EDITAR AVISO SETORIAL
 * POST/PUT /api/v1/avisos/salvar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT', 'PATCH']);
$user = authenticateRequest(true);

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id']) && (int)$input['id'] > 0 ? (int)$input['id'] : 0;
requirePermission($user, 'direcoes', $id > 0 ? 'editar' : 'criar');

$titulo = trim((string)($input['titulo'] ?? ''));
$conteudo = trim((string)($input['conteudo'] ?? ''));
$prioridade = trim((string)($input['prioridade'] ?? 'normal'));
$estado = trim((string)($input['estado'] ?? 'rascunho'));
$visibilidade = trim((string)($input['visibilidade'] ?? 'publico'));
$direcaoId = isset($input['direcao_id']) && is_numeric($input['direcao_id']) && (int)$input['direcao_id'] > 0
    ? (int)$input['direcao_id']
    : ($user['direcao_id'] ?? null);

if ($id === 0 && ($titulo === '' || $conteudo === '')) {
    sendJsonResponse(false, 'Título e conteúdo do aviso são obrigatórios.', null, 422);
}
if (!in_array($prioridade, ['normal', 'alta', 'urgente'], true)) {
    $prioridade = 'normal';
}
if (!in_array($estado, ['rascunho', 'publicado', 'expirado'], true)) {
    sendJsonResponse(false, 'Estado inválido para aviso setorial.', null, 422);
}
if (!in_array($visibilidade, ['publico', 'interno'], true)) {
    $visibilidade = 'publico';
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();

    if ($id > 0) {
        $chk = $db->prepare('SELECT id, direcao_id FROM avisos_setoriais WHERE id = :id LIMIT 1');
        $chk->execute([':id' => $id]);
        $existing = $chk->fetch();
        if (!$existing) {
            sendJsonResponse(false, 'Aviso setorial não encontrado.', null, 404);
        }
        if (!isMunicipalWideUser($user)) {
            enforceDirectionScope($user, (int)$existing['direcao_id']);
        }
        $upd = $db->prepare(
            'UPDATE avisos_setoriais
             SET titulo = :titulo, conteudo = :cont, prioridade = :prio, estado = :est,
                 visibilidade = :vis, publicar_em = COALESCE(publicar_em, :pub), atualizado_em = :at
             WHERE id = :id'
        );
        $upd->execute([
            ':titulo' => mb_substr($titulo !== '' ? $titulo : 'Aviso Setorial', 0, 200),
            ':cont'   => mb_substr($conteudo, 0, 5000),
            ':prio'   => $prioridade,
            ':est'    => $estado,
            ':vis'    => $visibilidade,
            ':pub'    => $estado === 'publicado' ? $agora : null,
            ':at'     => $agora,
            ':id'     => $id,
        ]);
        logAudit($db, $user['id'], 'AVISO_EDITADO', 'direcoes', 'avisos_setoriais', $id, "Aviso setorial atualizado: {$titulo}");
        sendJsonResponse(true, 'Aviso setorial atualizado com sucesso.', ['id' => $id]);
    }

    if ($direcaoId === null || $direcaoId <= 0) {
        sendJsonResponse(false, 'direcao_id é obrigatório.', null, 422);
    }
    if (!isMunicipalWideUser($user)) {
        enforceDirectionScope($user, $direcaoId);
    }

    $ins = $db->prepare(
        'INSERT INTO avisos_setoriais
            (codigo_legado, direcao_id, titulo, conteudo, prioridade, estado, visibilidade,
             publicar_em, criado_por_id, criado_em, atualizado_em)
         VALUES
            (:leg, :dir, :titulo, :cont, :prio, :est, :vis, :pub, :uid, :criado, :at)'
    );
    $ins->execute([
        ':leg'    => !empty($input['codigo_legado']) ? mb_substr(trim((string)$input['codigo_legado']), 0, 120) : null,
        ':dir'    => $direcaoId,
        ':titulo' => mb_substr($titulo, 0, 200),
        ':cont'   => mb_substr($conteudo, 0, 5000),
        ':prio'   => $prioridade,
        ':est'    => $estado,
        ':vis'    => $visibilidade,
        ':pub'    => $estado === 'publicado' ? $agora : null,
        ':uid'    => $user['id'],
        ':criado' => $agora,
        ':at'     => $agora,
    ]);
    $newId = (int)$db->lastInsertId();

    logAudit($db, $user['id'], 'AVISO_CRIADO', 'direcoes', 'avisos_setoriais', $newId, "Aviso setorial criado: {$titulo}");
    sendJsonResponse(true, 'Aviso setorial criado com sucesso.', ['id' => $newId], 201);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao guardar aviso setorial.');
}
