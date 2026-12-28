<?php
/**
 * CRIAR OU ATUALIZAR PERGUNTA FREQUENTE (FAQ)
 * POST/PUT /api/v1/faqs/salvar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT']);
$user = authenticateRequest(true);
if (!hasPermission($user, 'configuracoes', 'editar') && !hasPermission($user, 'configuracoes', 'criar') && !hasPermission($user, 'configuracoes', 'administrar')) {
    sendJsonResponse(false, 'Sem permissão para gerir FAQs.', null, 403);
}

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id']) ? (int)$input['id'] : 0;
$pergunta = trim((string)($input['pergunta'] ?? $input['question'] ?? ''));
$resposta = trim((string)($input['resposta'] ?? $input['answer'] ?? ''));
$categoria = trim((string)($input['categoria'] ?? $input['category'] ?? 'Geral'));
$direcaoId = isset($input['direcao_id']) && is_numeric($input['direcao_id']) && (int)$input['direcao_id'] > 0 ? (int)$input['direcao_id'] : null;
$estadoRaw = strtolower(trim((string)($input['estado'] ?? $input['status'] ?? 'publicado')));
$estado = $estadoRaw === 'rascunho' ? 'rascunho' : 'publicado';
$ordem = isset($input['ordem']) && is_numeric($input['ordem']) ? max(0, (int)$input['ordem']) : 0;

if ($pergunta === '' || $resposta === '') {
    sendJsonResponse(false, 'Pergunta e resposta são obrigatórias.', null, 422);
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();

    if ($direcaoId !== null) {
        $chkDir = $db->prepare('SELECT id FROM direcoes WHERE id = :did AND ativo = 1 AND eliminado_em IS NULL LIMIT 1');
        $chkDir->execute([':did' => $direcaoId]);
        if (!$chkDir->fetch()) {
            $direcaoId = null;
        }
    }

    $db->beginTransaction();

    if ($id > 0) {
        $chk = $db->prepare('SELECT id FROM faqs WHERE id = :id AND eliminado_em IS NULL LIMIT 1');
        $chk->execute([':id' => $id]);
        if (!$chk->fetch()) {
            $db->rollBack();
            sendJsonResponse(false, 'FAQ não encontrada.', null, 404);
        }
        $upd = $db->prepare(
            'UPDATE faqs
             SET pergunta = :perg, resposta = :resp, categoria = :cat,
                 direcao_id = :dir_id, estado = :estado, ordem = :ordem,
                 atualizado_por_id = :uid, atualizado_em = :at
             WHERE id = :id'
        );
        $upd->execute([
            ':perg'   => mb_substr($pergunta, 0, 255),
            ':resp'   => $resposta,
            ':cat'    => mb_substr($categoria !== '' ? $categoria : 'Geral', 0, 80),
            ':dir_id' => $direcaoId,
            ':estado' => $estado,
            ':ordem'  => $ordem,
            ':uid'    => $user['id'],
            ':at'     => $agora,
            ':id'     => $id,
        ]);
        $faqId = $id;
        $acao = 'FAQ_EDITADA';
    } else {
        $ins = $db->prepare(
            'INSERT INTO faqs
                (pergunta, resposta, categoria, direcao_id, estado, ordem, atualizado_por_id, criado_em, atualizado_em)
             VALUES
                (:perg, :resp, :cat, :dir_id, :estado, :ordem, :uid, :criado, :at)'
        );
        $ins->execute([
            ':perg'   => mb_substr($pergunta, 0, 255),
            ':resp'   => $resposta,
            ':cat'    => mb_substr($categoria !== '' ? $categoria : 'Geral', 0, 80),
            ':dir_id' => $direcaoId,
            ':estado' => $estado,
            ':ordem'  => $ordem,
            ':uid'    => $user['id'],
            ':criado' => $agora,
            ':at'     => $agora,
        ]);
        $faqId = (int)$db->lastInsertId();
        $acao = 'FAQ_CRIADA';
    }

    logAudit($db, $user['id'], $acao, 'configuracoes', 'faqs', $faqId, 'FAQ guardada: ' . mb_substr($pergunta, 0, 120));
    $db->commit();

    sendJsonResponse(true, 'Pergunta Frequente guardada com sucesso.', ['id' => $faqId], $id > 0 ? 200 : 201);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao guardar Pergunta Frequente.');
}
