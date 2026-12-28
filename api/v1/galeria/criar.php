<?php
/**
 * CRIAR ITEM NA GALERIA MUNICIPAL (RESPEITA APROVAÇÃO EDITORIAL E ÂMBITO)
 * POST /api/v1/galeria/criar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST']);
$user = authenticateRequest(true);
requirePermission($user, 'galeria', 'criar');

$input = getJsonInput();
$titulo = trim((string)($input['titulo'] ?? ''));
$categoria = trim((string)($input['categoria'] ?? 'Geral'));
$origemTexto = trim((string)($input['origem_texto'] ?? $input['origem'] ?? ''));
$imagemDocId = isset($input['imagem_doc_id']) && is_numeric($input['imagem_doc_id']) ? (int)$input['imagem_doc_id'] : 0;
$direcaoOrigemId = isset($input['direcao_origem_id']) && is_numeric($input['direcao_origem_id']) && (int)$input['direcao_origem_id'] > 0
    ? (int)$input['direcao_origem_id']
    : ($user['direcao_id'] ?? null);
$dataRegisto = trim((string)($input['data_registo'] ?? gmdate('Y-m-d')));
$estadoSolicitado = trim((string)($input['estado'] ?? 'pendente_revisao'));

if ($titulo === '') {
    sendJsonResponse(false, 'O título da fotografia é obrigatório.', null, 422);
}
if ($imagemDocId <= 0) {
    sendJsonResponse(false, 'imagem_doc_id válido (obtido via documentos/upload.php) é obrigatório.', null, 422);
}
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dataRegisto)) {
    $dataRegisto = gmdate('Y-m-d');
}

if (!in_array($estadoSolicitado, ['pendente_revisao', 'publicado'], true)) {
    $estadoSolicitado = 'pendente_revisao';
}
$podeAprovar = hasPermission($user, 'galeria', 'aprovar');
$estadoFinal = ($estadoSolicitado === 'publicado' && $podeAprovar) ? 'publicado' : 'pendente_revisao';

if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao') {
    $direcaoOrigemId = $user['direcao_id'];
}

try {
    $db = getDatabaseConnection();

    $chkDoc = $db->prepare('SELECT id, uuid_publico FROM documentos WHERE id = :did AND eliminado_em IS NULL LIMIT 1');
    $chkDoc->execute([':did' => $imagemDocId]);
    $docRow = $chkDoc->fetch();
    if (!$docRow) {
        sendJsonResponse(false, 'Documento de imagem indicado não existe.', null, 422);
    }

    if ($direcaoOrigemId !== null) {
        $chkDir = $db->prepare('SELECT id FROM direcoes WHERE id = :dir AND ativo = 1 AND eliminado_em IS NULL LIMIT 1');
        $chkDir->execute([':dir' => $direcaoOrigemId]);
        if (!$chkDir->fetch()) {
            $direcaoOrigemId = null;
        }
    }

    $agora = utcNow();
    $db->beginTransaction();

    $ins = $db->prepare(
        'INSERT INTO galeria_itens
            (titulo, categoria, origem_texto, imagem_doc_id, direcao_origem_id,
             submetido_por_id, aprovado_por_id, estado, data_registo, criado_em)
         VALUES
            (:titulo, :cat, :origem, :doc_id, :dir_id,
             :subm, :aprov, :estado, :dreg, :criado)'
    );
    $ins->execute([
        ':titulo' => mb_substr($titulo, 0, 200),
        ':cat'    => mb_substr($categoria !== '' ? $categoria : 'Geral', 0, 80),
        ':origem' => $origemTexto !== '' ? mb_substr($origemTexto, 0, 160) : null,
        ':doc_id' => $imagemDocId,
        ':dir_id' => $direcaoOrigemId,
        ':subm'   => $user['id'],
        ':aprov'  => $estadoFinal === 'publicado' ? $user['id'] : null,
        ':estado' => $estadoFinal,
        ':dreg'   => $dataRegisto,
        ':criado' => $agora,
    ]);
    $newId = (int)$db->lastInsertId();

    $vinc = $db->prepare(
        "INSERT INTO documento_vinculos
            (documento_id, entidade_tipo, entidade_id, papel_anexo, vinculado_por_id, criado_em)
         VALUES
            (:did, 'galeria_itens', :eid, 'imagem_principal', :uid, :criado)
         ON DUPLICATE KEY UPDATE vinculado_por_id = VALUES(vinculado_por_id)"
    );
    $vinc->execute([
        ':did'    => $imagemDocId,
        ':eid'    => $newId,
        ':uid'    => $user['id'],
        ':criado' => $agora,
    ]);

    logAudit($db, $user['id'], 'GALERIA_CRIADA', 'galeria', 'galeria_itens', $newId, "Item de galeria registado ({$estadoFinal}): {$titulo}");
    $db->commit();

    sendJsonResponse(true, 'Fotografia registada na galeria com sucesso.', [
        'id'         => $newId,
        'estado'     => $estadoFinal,
        'imagem_url' => '/api/v1/documentos/download.php?uuid=' . urlencode($docRow['uuid_publico']) . '&inline=1',
    ], 201);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao criar item na galeria municipal.');
}
