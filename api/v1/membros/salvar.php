<?php
/**
 * CRIAR OU ATUALIZAR MEMBRO DO GOVERNO / ÓRGÃO DE DIREÇÃO EXECUTIVA
 * POST/PUT /api/v1/membros/salvar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT']);
$user = authenticateRequest(true);
if (!hasPermission($user, 'configuracoes', 'editar') && !hasPermission($user, 'configuracoes', 'administrar')) {
    sendJsonResponse(false, 'Sem permissão para gerir membros do governo municipal.', null, 403);
}

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id']) ? (int)$input['id'] : 0;
$nome = trim((string)($input['nome'] ?? $input['name'] ?? ''));
$cargo = trim((string)($input['cargo'] ?? $input['role'] ?? ''));
$categoriaCargo = trim((string)($input['categoria_cargo'] ?? 'executivo'));
$biografia = trim((string)($input['biografia'] ?? $input['bio'] ?? ''));
$email = trim((string)($input['email'] ?? ''));
$telefone = trim((string)($input['telefone'] ?? ''));
$direcaoId = isset($input['direcao_id']) && is_numeric($input['direcao_id']) && (int)$input['direcao_id'] > 0 ? (int)$input['direcao_id'] : null;
$fotoDocId = isset($input['foto_doc_id']) && is_numeric($input['foto_doc_id']) && (int)$input['foto_doc_id'] > 0 ? (int)$input['foto_doc_id'] : null;
$ordem = isset($input['ordem']) && is_numeric($input['ordem']) ? max(0, (int)$input['ordem']) : 0;
$ativo = array_key_exists('ativo', $input) ? (!empty($input['ativo']) ? 1 : 0) : 1;

if ($nome === '' || $cargo === '') {
    sendJsonResponse(false, 'Nome e cargo são obrigatórios.', null, 422);
}

try {
    $db = getDatabaseConnection();
    if ($fotoDocId !== null) {
        $chkDoc = $db->prepare('SELECT id FROM documentos WHERE id = :did AND eliminado_em IS NULL LIMIT 1');
        $chkDoc->execute([':did' => $fotoDocId]);
        if (!$chkDoc->fetch()) {
            sendJsonResponse(false, 'Documento de fotografia indicado não existe.', null, 422);
        }
    }
    if ($direcaoId !== null) {
        $chkDir = $db->prepare('SELECT id FROM direcoes WHERE id = :did AND ativo = 1 AND eliminado_em IS NULL LIMIT 1');
        $chkDir->execute([':did' => $direcaoId]);
        if (!$chkDir->fetch()) {
            $direcaoId = null;
        }
    }

    $agora = utcNow();
    $db->beginTransaction();

    if ($id > 0) {
        $chk = $db->prepare('SELECT id FROM membros_governo WHERE id = :id AND eliminado_em IS NULL LIMIT 1');
        $chk->execute([':id' => $id]);
        if (!$chk->fetch()) {
            $db->rollBack();
            sendJsonResponse(false, 'Membro não encontrado.', null, 404);
        }
        $upd = $db->prepare(
            'UPDATE membros_governo
             SET nome = :nome, cargo = :cargo, categoria_cargo = :cat,
                 biografia = :bio, email = :email, telefone = :tel,
                 direcao_id = :dir_id, foto_doc_id = :foto_id,
                 ordem = :ordem, ativo = :ativo, atualizado_em = :at
             WHERE id = :id'
        );
        $upd->execute([
            ':nome'    => mb_substr($nome, 0, 160),
            ':cargo'   => mb_substr($cargo, 0, 140),
            ':cat'     => mb_substr($categoriaCargo !== '' ? $categoriaCargo : 'executivo', 0, 60),
            ':bio'     => $biografia !== '' ? $biografia : null,
            ':email'   => $email !== '' ? mb_substr($email, 0, 191) : null,
            ':tel'     => $telefone !== '' ? mb_substr($telefone, 0, 40) : null,
            ':dir_id'  => $direcaoId,
            ':foto_id' => $fotoDocId,
            ':ordem'   => $ordem,
            ':ativo'   => $ativo,
            ':at'      => $agora,
            ':id'      => $id,
        ]);
        $membroId = $id;
        $acao = 'MEMBRO_GOVERNO_EDITADO';
    } else {
        $ins = $db->prepare(
            'INSERT INTO membros_governo
                (nome, cargo, categoria_cargo, biografia, email, telefone, direcao_id, foto_doc_id, ordem, ativo, criado_em, atualizado_em)
             VALUES
                (:nome, :cargo, :cat, :bio, :email, :tel, :dir_id, :foto_id, :ordem, :ativo, :criado, :at)'
        );
        $ins->execute([
            ':nome'    => mb_substr($nome, 0, 160),
            ':cargo'   => mb_substr($cargo, 0, 140),
            ':cat'     => mb_substr($categoriaCargo !== '' ? $categoriaCargo : 'executivo', 0, 60),
            ':bio'     => $biografia !== '' ? $biografia : null,
            ':email'   => $email !== '' ? mb_substr($email, 0, 191) : null,
            ':tel'     => $telefone !== '' ? mb_substr($telefone, 0, 40) : null,
            ':dir_id'  => $direcaoId,
            ':foto_id' => $fotoDocId,
            ':ordem'   => $ordem,
            ':ativo'   => $ativo,
            ':criado'  => $agora,
            ':at'      => $agora,
        ]);
        $membroId = (int)$db->lastInsertId();
        $acao = 'MEMBRO_GOVERNO_CRIADO';
    }

    logAudit($db, $user['id'], $acao, 'configuracoes', 'membros_governo', $membroId, "Membro guardado: {$nome} ({$cargo}).");
    $db->commit();

    sendJsonResponse(true, 'Membro do governo guardado com sucesso.', ['id' => $membroId], $id > 0 ? 200 : 201);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao guardar membro do governo municipal.');
}
