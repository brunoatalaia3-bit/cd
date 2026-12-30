<?php
/**
 * DECIDIR PEDIDO DO FLUXO DE APROVAÇÕES (aprovar, devolver ou rejeitar)
 * POST /api/v1/aprovacoes/decidir.php
 * Atualiza fluxo_aprovacoes e sincroniza o estado da entidade alvo numa transação PDO atómica.
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST']);
$user = authenticateRequest(true);
$input = getJsonInput();

$id = isset($input['id']) && is_numeric($input['id']) ? (int)$input['id'] : 0;
$decisao = strtolower(trim((string)($input['decisao'] ?? $input['estado'] ?? '')));
$nota = trim((string)($input['nota_revisao'] ?? $input['observacao'] ?? ''));

$mapDecisao = [
    'aprovar'   => 'aprovado',
    'aprovado'  => 'aprovado',
    'devolver'  => 'devolvido',
    'devolvido' => 'devolvido',
    'rejeitar'  => 'rejeitado',
    'rejeitado' => 'rejeitado',
];

if ($id <= 0 || !isset($mapDecisao[$decisao])) {
    sendJsonResponse(false, 'Informe o id e uma decisão válida (aprovado, devolvido ou rejeitado).', null, 400);
}
$novoEstado = $mapDecisao[$decisao];

if (in_array($novoEstado, ['devolvido', 'rejeitado'], true) && $nota === '') {
    sendJsonResponse(false, 'A nota de revisão é obrigatória ao devolver ou rejeitar um item.', null, 400);
}

$moduloPorEntidade = [
    'noticia'            => 'noticias',
    'evento'             => 'eventos',
    'galeria_item'       => 'galeria',
    'instituicao'        => 'instituicoes',
    'protocolo_entidade' => 'protocolos',
    'aviso_setorial'     => 'direcoes',
];

try {
    $db = getDatabaseConnection();
    $db->beginTransaction();

    $stmt = $db->prepare('SELECT * FROM fluxo_aprovacoes WHERE id = :id LIMIT 1 FOR UPDATE');
    $stmt->execute([':id' => $id]);
    $item = $stmt->fetch();

    if (!$item) {
        $db->rollBack();
        sendJsonResponse(false, 'Pedido de aprovação não encontrado.', null, 404);
    }

    $entidadeTipo = (string)$item['entidade_tipo'];
    $entidadeId = (int)$item['entidade_id'];
    $moduloAlvo = $moduloPorEntidade[$entidadeTipo] ?? 'configuracoes';

    if ($entidadeTipo === 'aviso_setorial') {
        if (!hasPermission($user, 'direcoes', 'editar') && !hasPermission($user, 'noticias', 'aprovar')) {
            $db->rollBack();
            sendJsonResponse(false, 'Sem permissão para aprovar avisos setoriais.', null, 403);
        }
    } elseif (!hasPermission($user, $moduloAlvo, 'aprovar')) {
        $db->rollBack();
        sendJsonResponse(false, 'Sem permissão de aprovação para este módulo.', null, 403);
    }

    enforceDirectionScope($user, $item['direcao_origem_id'] !== null ? (int)$item['direcao_origem_id'] : null);

    $agora = utcNow();
    $upd = $db->prepare(
        'UPDATE fluxo_aprovacoes
         SET estado = :est, revisado_por_id = :rev, nota_revisao = :nota, revisado_em = :rem
         WHERE id = :id'
    );
    $upd->execute([
        ':est'  => $novoEstado,
        ':rev'  => (int)$user['id'],
        ':nota' => $nota !== '' ? $nota : null,
        ':rem'  => $agora,
        ':id'   => $id,
    ]);

    // Sincronizar o estado da entidade alvo conforme o esquema real MySQL v2
    if ($entidadeTipo === 'noticia') {
        $targetEstado = $novoEstado === 'aprovado' ? 'publicado' : 'rascunho';
        $db->prepare(
            'UPDATE noticias SET estado = :est, aprovado_por_id = :aprov,
             data_publicacao = CASE WHEN :est_pub = \'publicado\' AND data_publicacao IS NULL THEN :dp ELSE data_publicacao END
             WHERE id = :eid AND eliminado_em IS NULL'
        )->execute([
            ':est'     => $targetEstado,
            ':est_pub' => $targetEstado,
            ':aprov'   => (int)$user['id'],
            ':dp'      => $agora,
            ':eid'     => $entidadeId,
        ]);
    } elseif ($entidadeTipo === 'evento') {
        $targetEstado = $novoEstado === 'aprovado' ? 'publicado' : 'rascunho';
        $db->prepare(
            'UPDATE eventos SET estado = :est, aprovado_por_id = :aprov, nota_devolucao = :nota
             WHERE id = :eid AND eliminado_em IS NULL'
        )->execute([
            ':est'   => $targetEstado,
            ':aprov' => (int)$user['id'],
            ':nota'  => $nota !== '' ? $nota : null,
            ':eid'   => $entidadeId,
        ]);
    } elseif ($entidadeTipo === 'galeria_item') {
        $targetEstado = $novoEstado === 'aprovado' ? 'publicado' : 'rejeitado';
        $db->prepare(
            'UPDATE galeria_itens SET estado = :est, aprovado_por_id = :aprov
             WHERE id = :eid AND eliminado_em IS NULL'
        )->execute([
            ':est'   => $targetEstado,
            ':aprov' => (int)$user['id'],
            ':eid'   => $entidadeId,
        ]);
    } elseif ($entidadeTipo === 'instituicao') {
        $targetEstado = $novoEstado === 'aprovado' ? 'publicada' : ($novoEstado === 'devolvido' ? 'em_revisao' : 'rejeitada');
        $db->prepare(
            'UPDATE instituicoes SET estado_aprovacao = :est, aprovado_por_id = :aprov, aprovado_em = :aem
             WHERE id = :eid AND eliminado_em IS NULL'
        )->execute([
            ':est'   => $targetEstado,
            ':aprov' => (int)$user['id'],
            ':aem'   => $novoEstado === 'aprovado' ? $agora : null,
            ':eid'   => $entidadeId,
        ]);
    } elseif ($entidadeTipo === 'aviso_setorial') {
        $targetEstado = $novoEstado === 'aprovado' ? 'publicado' : 'rascunho';
        $db->prepare('UPDATE avisos_setoriais SET estado = :est WHERE id = :eid')
            ->execute([':est' => $targetEstado, ':eid' => $entidadeId]);
    }

    // Notificar o autor da submissão
    if (!empty($item['submetido_por_id'])) {
        $tituloNotif = $novoEstado === 'aprovado'
            ? 'Submissão aprovada e publicada'
            : ($novoEstado === 'devolvido' ? 'Submissão devolvida para revisão' : 'Submissão rejeitada');
        $msgNotif = "O item ({$entidadeTipo} #{$entidadeId}) foi marcado como '{$novoEstado}'."
            . ($nota !== '' ? " Observação: {$nota}" : '');
        $nivelNotif = $novoEstado === 'aprovado' ? 'sucesso' : ($novoEstado === 'devolvido' ? 'aviso' : 'critico');
        $db->prepare(
            'INSERT INTO notificacoes (utilizador_id, titulo, mensagem, nivel, entidade_tipo, entidade_id, criado_em)
             VALUES (:uid, :tit, :msg, :niv, :etipo, :eid, :cri)'
        )->execute([
            ':uid'   => (int)$item['submetido_por_id'],
            ':tit'   => $tituloNotif,
            ':msg'   => mb_substr($msgNotif, 0, 500),
            ':niv'   => $nivelNotif,
            ':etipo' => $entidadeTipo,
            ':eid'   => $entidadeId,
            ':cri'   => $agora,
        ]);
    }

    logAudit(
        $db,
        (int)$user['id'],
        'APROVACAO_' . strtoupper($novoEstado),
        $moduloAlvo,
        'fluxo_aprovacoes',
        $id,
        "Entidade {$entidadeTipo} #{$entidadeId} -> {$novoEstado}" . ($nota !== '' ? " | Nota: {$nota}" : '')
    );

    $db->commit();

    sendJsonResponse(true, 'Decisão de aprovação registada com sucesso.', [
        'id'            => $id,
        'estado'        => $novoEstado,
        'entidade_tipo' => $entidadeTipo,
        'entidade_id'   => $entidadeId,
        'revisado_em'   => $agora,
    ]);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao registar decisão de aprovação.');
}
