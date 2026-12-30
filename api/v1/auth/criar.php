<?php
/**
 * CRIAR UTILIZADOR (COM GARANTIA 1:1 ATIVO PARA coordenador_instituicao)
 * POST /api/v1/auth/criar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST']);
$actor = authenticateRequest(true);
requirePermission($actor, 'utilizadores', 'criar');

$input = getJsonInput();
$nome = trim((string)($input['nome'] ?? $input['nome_completo'] ?? ''));
$email = strtolower(trim((string)($input['email'] ?? '')));
$senha = (string)($input['senha'] ?? '');
$telefone = trim((string)($input['telefone'] ?? ''));
$cargo = trim((string)($input['cargo'] ?? ''));
$perfilCodigoRaw = strtolower(trim((string)($input['perfil'] ?? $input['perfil_codigo'] ?? '')));
$perfilCodigo = ($perfilCodigoRaw === 'admin_auxiliar' || $perfilCodigoRaw === 'admin_adjunto') ? 'admin_tecnico' : $perfilCodigoRaw;
$ambito = trim((string)($input['ambito'] ?? ''));
$direcaoId = isset($input['direcao_id']) && $input['direcao_id'] !== '' ? (int)$input['direcao_id'] : null;
$departamentoId = isset($input['departamento_id']) && $input['departamento_id'] !== '' ? (int)$input['departamento_id'] : null;
$instituicaoId = isset($input['instituicao_id']) && $input['instituicao_id'] !== '' ? (int)$input['instituicao_id'] : null;
$estado = trim((string)($input['estado'] ?? 'ativo'));

if ($nome === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    sendJsonResponse(false, 'Nome e e-mail válido são obrigatórios.', null, 400);
}
if (strlen($senha) < 8) {
    sendJsonResponse(false, 'A palavra-passe inicial deve ter pelo menos 8 caracteres.', null, 400);
}
if (!in_array($estado, ['pendente', 'ativo', 'suspenso', 'inativo'], true)) {
    sendJsonResponse(false, 'Estado de utilizador inválido.', null, 400);
}

try {
    $db = getDatabaseConnection();

    $pStmt = $db->prepare('SELECT id, codigo, ambito_padrao, nivel_hierarquia FROM perfis_acesso WHERE codigo = :cod AND ativo = 1 LIMIT 1');
    $pStmt->execute([':cod' => $perfilCodigo]);
    $perfil = $pStmt->fetch();
    if (!$perfil) {
        sendJsonResponse(false, 'Perfil de acesso inválido.', null, 400);
    }

    // Impede criação de perfil admin_geral por perfis inferiores; admin_tecnico pode criar secretaria_geral e níveis operacionais
    $targetHier = (int)$perfil['nivel_hierarquia'];
    $actorHier = (int)$actor['nivel_hierarquia'];
    $isAdminTecnicoCreatingPeer = ($actor['perfil_codigo'] === 'admin_tecnico' && $perfil['codigo'] !== 'admin_geral' && $perfil['codigo'] !== 'admin_tecnico' && $targetHier > 1);
    if ($actor['perfil_codigo'] !== 'admin_geral' && !$isAdminTecnicoCreatingPeer && $targetHier <= $actorHier) {
        sendJsonResponse(false, 'Não pode criar um utilizador com perfil igual ou superior ao seu.', null, 403);
    }

    $ambitoFinal = in_array($ambito, ['municipio', 'direcao', 'instituicao'], true) ? $ambito : $perfil['ambito_padrao'];

    if ($perfil['codigo'] === 'coordenador_instituicao' || $ambitoFinal === 'instituicao') {
        $ambitoFinal = 'instituicao';
        if ($instituicaoId === null || $instituicaoId <= 0) {
            sendJsonResponse(false, 'Não é permitido criar um coordenador de instituição sem associá-lo a uma escola ou instituição válida.', null, 422);
        }
    }
    if ($perfil['codigo'] === 'gestor_direcao' && $estado === 'ativo' && ($direcaoId === null || $direcaoId <= 0)) {
        sendJsonResponse(false, 'Para ativar um gestor de direção é obrigatório associar uma direção municipal válida (ou crie como pendente).', null, 422);
    }

    if ($direcaoId !== null && $direcaoId > 0) {
        $chkDir = $db->prepare('SELECT id FROM direcoes WHERE id = :did AND ativo = 1 AND eliminado_em IS NULL LIMIT 1');
        $chkDir->execute([':did' => $direcaoId]);
        if (!$chkDir->fetch()) {
            sendJsonResponse(false, 'Direção municipal indicada não encontrada.', null, 422);
        }
    }
    if ($instituicaoId !== null && $instituicaoId > 0) {
        $chkInst = $db->prepare('SELECT id, direcao_id FROM instituicoes WHERE id = :iid AND eliminado_em IS NULL LIMIT 1');
        $chkInst->execute([':iid' => $instituicaoId]);
        $instRow = $chkInst->fetch();
        if (!$instRow) {
            sendJsonResponse(false, 'Instituição indicada não encontrada ou arquivada.', null, 422);
        }
        $instDirecaoId = (int)$instRow['direcao_id'];
        if ($direcaoId !== null && $direcaoId !== $instDirecaoId) {
            sendJsonResponse(false, 'A direção municipal selecionada não corresponde à direção da instituição indicada.', null, 422);
        }
        $direcaoId = $instDirecaoId;
        if ($perfil['codigo'] === 'coordenador_instituicao' && $estado === 'ativo') {
            $chkCoord = $db->prepare('SELECT utilizador_id FROM instituicao_coordenador_ativo WHERE instituicao_id = :iid LIMIT 1');
            $chkCoord->execute([':iid' => $instituicaoId]);
            if ($chkCoord->fetchColumn() !== false) {
                sendJsonResponse(false, 'Esta instituição já possui um coordenador ativo. Substitua-o pela edição da instituição ou utilizador.', null, 409);
            }
        }
    }

    $hash = password_hash($senha, PASSWORD_DEFAULT);
    $agora = utcNow();

    $db->beginTransaction();

    $ins = $db->prepare(
        'INSERT INTO utilizadores
            (perfil_id, ambito, direcao_id, departamento_id, instituicao_id, nome_completo, email, telefone, cargo, senha_hash, must_change_password, estado, criado_por_id, criado_em, atualizado_em)
         VALUES
            (:pid, :ambito, :dir, :dept, :inst, :nome, :email, :tel, :cargo, :hash, 1, :estado, :criador, :criado, :atualizado)'
    );
    $ins->execute([
        ':pid'        => (int)$perfil['id'],
        ':ambito'     => $ambitoFinal,
        ':dir'        => $direcaoId,
        ':dept'       => $departamentoId,
        ':inst'       => $instituicaoId,
        ':nome'       => $nome,
        ':email'      => $email,
        ':tel'        => $telefone !== '' ? $telefone : null,
        ':cargo'      => $cargo !== '' ? $cargo : null,
        ':hash'       => $hash,
        ':estado'     => $estado,
        ':criador'    => $actor['id'],
        ':criado'     => $agora,
        ':atualizado' => $agora,
    ]);
    $newId = (int)$db->lastInsertId();

    if ($perfil['codigo'] === 'coordenador_instituicao' && $estado === 'ativo' && $instituicaoId !== null && $instituicaoId > 0) {
        $coordStmt = $db->prepare(
            'INSERT INTO instituicao_coordenador_ativo (instituicao_id, utilizador_id, atribuido_por_id, atribuido_em)
             VALUES (:inst, :uid, :actor, :agora)'
        );
        $coordStmt->execute([
            ':inst'  => $instituicaoId,
            ':uid'   => $newId,
            ':actor' => $actor['id'],
            ':agora' => $agora,
        ]);
    }

    logAudit($db, $actor['id'], 'UTILIZADOR_CRIADO', 'utilizadores', 'utilizadores', $newId, "Conta criada para {$email} ({$perfil['codigo']}).");
    $db->commit();

    sendJsonResponse(true, 'Utilizador criado com sucesso.', [
        'id'            => $newId,
        'nome'          => $nome,
        'email'         => $email,
        'perfil'        => $perfil['codigo'],
        'ambito'        => $ambitoFinal,
        'direcaoId'     => $direcaoId,
        'instituicaoId' => $instituicaoId,
        'estado'        => $estado,
    ], 201);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao criar utilizador.');
}
