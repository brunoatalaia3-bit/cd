<?php
/**
 * REENCAMINHAMENTO TRANSACIONAL DE PROTOCOLO (PROTOCOLO + HISTÓRICO + COMUNICADO + NOTIFICAÇÃO)
 * POST/PUT /api/v1/protocolos/reencaminhar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT']);
$user = authenticateRequest(true);
requirePermission($user, 'protocolos', 'despachar');

$input = getJsonInput();
$id = isset($input['id']) && is_numeric($input['id']) ? (int)$input['id'] : 0;
$numero = trim((string)($input['numero_protocolo'] ?? $input['protocolo'] ?? ''));
$direcaoDestinoId = isset($input['direcao_destino_id']) && is_numeric($input['direcao_destino_id'])
    ? (int)$input['direcao_destino_id']
    : 0;
$estadoSolicitado = trim((string)($input['estado_destino'] ?? $input['estado'] ?? 'encaminhado'));
$observacao = trim((string)($input['observacao'] ?? $input['nota'] ?? ''));
$prioridade = trim((string)($input['prioridade'] ?? ''));
$visivelCidadao = array_key_exists('visivel_cidadao', $input) ? (!empty($input['visivel_cidadao']) ? 1 : 0) : 1;

if ($id <= 0 && $numero === '') {
    sendJsonResponse(false, 'ID ou número do protocolo é obrigatório.', null, 400);
}
if ($direcaoDestinoId <= 0) {
    sendJsonResponse(false, 'direcao_destino_id numérico válido é obrigatório.', null, 422);
}
if (!in_array($estadoSolicitado, ['encaminhado', 'encaminhado_secretaria_geral'], true)) {
    $estadoSolicitado = 'encaminhado';
}

try {
    $db = getDatabaseConnection();
    $db->beginTransaction();

    if ($id > 0) {
        $stmtProt = $db->prepare('SELECT * FROM protocolos WHERE id = :id AND eliminado_em IS NULL LIMIT 1 FOR UPDATE');
        $stmtProt->execute([':id' => $id]);
    } else {
        $stmtProt = $db->prepare('SELECT * FROM protocolos WHERE numero_protocolo = :num AND eliminado_em IS NULL LIMIT 1 FOR UPDATE');
        $stmtProt->execute([':num' => $numero]);
    }
    $prot = $stmtProt->fetch();
    if (!$prot) {
        $db->rollBack();
        sendJsonResponse(false, 'Protocolo não encontrado.', null, 404);
    }

    if (!isMunicipalWideUser($user)) {
        if ($user['ambito'] === 'direcao') {
            enforceDirectionScope($user, $prot['direcao_atual_id'] !== null ? (int)$prot['direcao_atual_id'] : null);
        } else {
            enforceInstitutionScope($user, $prot['instituicao_id'] !== null ? (int)$prot['instituicao_id'] : null);
        }
    }

    $stmtDir = $db->prepare('SELECT id, nome FROM direcoes WHERE id = :did AND ativo = 1 AND eliminado_em IS NULL LIMIT 1');
    $stmtDir->execute([':did' => $direcaoDestinoId]);
    $dirDestino = $stmtDir->fetch();
    if (!$dirDestino) {
        $db->rollBack();
        sendJsonResponse(false, 'Direção de destino não encontrada ou inativa.', null, 422);
    }

    $estadoAtual = (string)$prot['estado'];
    $forbiddenFrom = ['concluido', 'rejeitado', 'arquivado'];
    if (in_array($estadoAtual, $forbiddenFrom, true)) {
        $db->rollBack();
        sendJsonResponse(false, "Protocolos no estado '{$estadoAtual}' não podem ser reencaminhados.", null, 422);
    }

    $prioridadeFinal = in_array($prioridade, ['baixa', 'normal', 'alta', 'urgente'], true)
        ? $prioridade
        : (string)$prot['prioridade'];
    $agora = utcNow();
    $protId = (int)$prot['id'];
    $origDirId = $prot['direcao_atual_id'] !== null ? (int)$prot['direcao_atual_id'] : null;

    $upd = $db->prepare(
        'UPDATE protocolos
         SET estado = :estado,
             direcao_atual_id = :ddest,
             prioridade = :prio,
             data_ultima_movimentacao = :mov,
             atualizado_em = :at
         WHERE id = :id'
    );
    $upd->execute([
        ':estado' => $estadoSolicitado,
        ':ddest'  => $direcaoDestinoId,
        ':prio'   => $prioridadeFinal,
        ':mov'    => $agora,
        ':at'     => $agora,
        ':id'     => $protId,
    ]);

    $notaTexto = $observacao !== ''
        ? $observacao
        : "Protocolo reencaminhado para {$dirDestino['nome']}.";

    $hist = $db->prepare(
        'INSERT INTO protocolo_historico
            (protocolo_id, acao, estado_anterior, estado_novo, direcao_origem_id, direcao_destino_id, utilizador_id, nota, visivel_cidadao, criado_em)
         VALUES
            (:pid, :acao, :eant, :enovo, :dorig, :ddest, :uid, :nota, :vis, :criado)'
    );
    $hist->execute([
        ':pid'    => $protId,
        ':acao'   => 'REENCAMINHADO',
        ':eant'   => $estadoAtual,
        ':enovo'  => $estadoSolicitado,
        ':dorig'  => $origDirId,
        ':ddest'  => $direcaoDestinoId,
        ':uid'    => $user['id'],
        ':nota'   => $notaTexto,
        ':vis'    => $visivelCidadao,
        ':criado' => $agora,
    ]);

    $assuntoCom = "Encaminhamento de Protocolo: {$prot['numero_protocolo']}";
    $msgCom = "O protocolo {$prot['numero_protocolo']} ({$prot['assunto']}) foi encaminhado para {$dirDestino['nome']}. Nota: {$notaTexto}";
    $remInst = $user['coordenador_instituicao_ativa_id'] ?? $user['instituicao_id'];

    $insCom = $db->prepare(
        "INSERT INTO comunicados
            (assunto, mensagem, canal, tipo_comunicado, prioridade, estado,
             remetente_utilizador_id, remetente_direcao_id, remetente_instituicao_id,
             protocolo_relacionado_id, criado_em, atualizado_em)
         VALUES
            (:assunto, :msg, 'sms_interna', 'protocolo', :prio, 'enviado',
             :rusr, :rdir, :rinst,
             :pid, :criado, :at)"
    );
    $insCom->execute([
        ':assunto' => mb_substr($assuntoCom, 0, 255),
        ':msg'     => $msgCom,
        ':prio'    => $prioridadeFinal,
        ':rusr'    => $user['id'],
        ':rdir'    => $user['direcao_id'],
        ':rinst'   => $remInst,
        ':pid'     => $protId,
        ':criado'  => $agora,
        ':at'      => $agora,
    ]);
    $comunicadoId = (int)$db->lastInsertId();

    $insDest = $db->prepare(
        "INSERT INTO comunicado_destinatarios
            (comunicado_id, tipo_destino, direcao_id, estado_leitura)
         VALUES
            (:cid, 'direcao', :ddest, 'nao_lido')"
    );
    $insDest->execute([
        ':cid'   => $comunicadoId,
        ':ddest' => $direcaoDestinoId,
    ]);

    createNotification(
        $db,
        "Protocolo reencaminhado: {$prot['numero_protocolo']}",
        "Atribuído a {$dirDestino['nome']}.",
        'info',
        null,
        $direcaoDestinoId,
        null,
        'protocolos',
        $protId
    );

    logAudit(
        $db,
        $user['id'],
        'PROTOCOLO_REENCAMINHADO',
        'protocolos',
        'protocolos',
        $protId,
        "Protocolo {$prot['numero_protocolo']} reencaminhado para {$dirDestino['nome']}.",
        ['estado' => $estadoAtual, 'direcao_atual_id' => $origDirId],
        ['estado' => $estadoSolicitado, 'direcao_atual_id' => $direcaoDestinoId, 'comunicado_id' => $comunicadoId]
    );

    $db->commit();

    sendJsonResponse(true, 'Protocolo reencaminhado de forma transacional com sucesso.', [
        'id'               => $protId,
        'numero_protocolo' => $prot['numero_protocolo'],
        'estado'           => $estadoSolicitado,
        'direcao_atual_id' => $direcaoDestinoId,
        'direcao_nome'     => $dirDestino['nome'],
        'comunicado_id'    => $comunicadoId,
    ]);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao reencaminhar protocolo.');
}
