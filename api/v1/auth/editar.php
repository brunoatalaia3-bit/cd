<?php
/**
 * EDITAR UTILIZADOR (REVOGA SESSÕES EM SUSPENSÃO OU MUDANÇA DE PERFIL)
 * POST/PUT /api/v1/auth/editar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT', 'PATCH']);
$actor = authenticateRequest(true);
requirePermission($actor, 'utilizadores', 'editar');

$input = getJsonInput();
$id = (int)($input['id'] ?? 0);
if ($id <= 0) {
    sendJsonResponse(false, 'ID do utilizador é obrigatório.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $curStmt = $db->prepare(
        'SELECT u.*, p.codigo AS perfil_codigo, p.nivel_hierarquia
         FROM utilizadores u
         JOIN perfis_acesso p ON p.id = u.perfil_id
         WHERE u.id = :id AND u.eliminado_em IS NULL
         LIMIT 1'
    );
    $curStmt->execute([':id' => $id]);
    $current = $curStmt->fetch();
    if (!$current) {
        sendJsonResponse(false, 'Utilizador não encontrado.', null, 404);
    }

    if ($actor['perfil_codigo'] !== 'admin_geral' && (int)$current['nivel_hierarquia'] <= (int)$actor['nivel_hierarquia']) {
        sendJsonResponse(false, 'Sem permissão para alterar este utilizador.', null, 403);
    }

    $updates = [];
    $params = [':id' => $id, ':actor' => $actor['id'], ':agora' => utcNow()];
    $mustRevokeSessions = false;

    $newEstado = (string)$current['estado'];
    $newPerfilId = (int)$current['perfil_id'];
    $newPerfilCodigo = (string)$current['perfil_codigo'];
    $newAmbito = (string)$current['ambito'];
    $newDirecaoId = $current['direcao_id'] !== null ? (int)$current['direcao_id'] : null;
    $newDepartamentoId = $current['departamento_id'] !== null ? (int)$current['departamento_id'] : null;
    $newInstituicaoId = $current['instituicao_id'] !== null ? (int)$current['instituicao_id'] : null;

    if (isset($input['nome']) || isset($input['nome_completo'])) {
        $nome = trim((string)($input['nome'] ?? $input['nome_completo']));
        if ($nome !== '') {
            $updates[] = 'nome_completo = :nome';
            $params[':nome'] = mb_substr($nome, 0, 160);
        }
    }
    if (array_key_exists('telefone', $input)) {
        $tel = trim((string)$input['telefone']);
        $updates[] = 'telefone = :tel';
        $params[':tel'] = $tel !== '' ? mb_substr($tel, 0, 40) : null;
    }
    if (array_key_exists('cargo', $input)) {
        $cargo = trim((string)$input['cargo']);
        $updates[] = 'cargo = :cargo';
        $params[':cargo'] = $cargo !== '' ? mb_substr($cargo, 0, 120) : null;
    }

    if (array_key_exists('perfil_id', $input) || array_key_exists('perfil_codigo', $input) || array_key_exists('perfil', $input)) {
        $reqPerfilId = isset($input['perfil_id']) && is_numeric($input['perfil_id']) ? (int)$input['perfil_id'] : null;
        $reqPerfilCod = trim((string)($input['perfil_codigo'] ?? $input['perfil'] ?? ''));

        if ($reqPerfilId !== null && $reqPerfilId > 0) {
            $pStmt = $db->prepare('SELECT id, codigo, ambito_padrao, nivel_hierarquia FROM perfis_acesso WHERE id = :pid AND ativo = 1 LIMIT 1');
            $pStmt->execute([':pid' => $reqPerfilId]);
        } elseif ($reqPerfilCod !== '') {
            $pStmt = $db->prepare('SELECT id, codigo, ambito_padrao, nivel_hierarquia FROM perfis_acesso WHERE codigo = :cod AND ativo = 1 LIMIT 1');
            $pStmt->execute([':cod' => $reqPerfilCod]);
        } else {
            sendJsonResponse(false, 'Perfil de acesso inválido.', null, 422);
        }
        $perfilTarget = $pStmt->fetch();
        if (!$perfilTarget) {
            sendJsonResponse(false, 'Perfil de acesso não encontrado ou inativo.', null, 422);
        }
        if ($actor['perfil_codigo'] !== 'admin_geral' && (int)$perfilTarget['nivel_hierarquia'] <= (int)$actor['nivel_hierarquia']) {
            sendJsonResponse(false, 'Não pode atribuir um perfil igual ou superior ao seu.', null, 403);
        }
        if ((int)$perfilTarget['id'] !== $newPerfilId) {
            $newPerfilId = (int)$perfilTarget['id'];
            $newPerfilCodigo = (string)$perfilTarget['codigo'];
            $updates[] = 'perfil_id = :perfil_id';
            $params[':perfil_id'] = $newPerfilId;
            $mustRevokeSessions = true;

            if (!array_key_exists('ambito', $input)) {
                $newAmbito = (string)$perfilTarget['ambito_padrao'];
                $updates[] = 'ambito = :ambito';
                $params[':ambito'] = $newAmbito;
            }
        }
    }

    if (array_key_exists('ambito', $input)) {
        $ambitoReq = trim((string)$input['ambito']);
        if (!in_array($ambitoReq, ['municipio', 'direcao', 'instituicao'], true)) {
            sendJsonResponse(false, 'Âmbito inválido (use municipio, direcao ou instituicao).', null, 422);
        }
        if ($ambitoReq !== $newAmbito) {
            $newAmbito = $ambitoReq;
            $updates[] = 'ambito = :ambito';
            $params[':ambito'] = $newAmbito;
            $mustRevokeSessions = true;
        }
    }

    if (array_key_exists('direcao_id', $input)) {
        $dirVal = $input['direcao_id'];
        $dirReq = ($dirVal !== null && $dirVal !== '' && is_numeric($dirVal) && (int)$dirVal > 0) ? (int)$dirVal : null;
        if ($dirReq !== null) {
            $chkDir = $db->prepare('SELECT id FROM direcoes WHERE id = :did AND ativo = 1 AND eliminado_em IS NULL LIMIT 1');
            $chkDir->execute([':did' => $dirReq]);
            if (!$chkDir->fetch()) {
                sendJsonResponse(false, 'Direção municipal indicada não encontrada.', null, 422);
            }
        }
        if ($dirReq !== $newDirecaoId) {
            $newDirecaoId = $dirReq;
            $updates[] = 'direcao_id = :direcao_id';
            $params[':direcao_id'] = $newDirecaoId;
            $mustRevokeSessions = true;
        }
    }

    if (array_key_exists('departamento_id', $input)) {
        $deptVal = $input['departamento_id'];
        $deptReq = ($deptVal !== null && $deptVal !== '' && is_numeric($deptVal) && (int)$deptVal > 0) ? (int)$deptVal : null;
        if ($deptReq !== null) {
            $chkDept = $db->prepare('SELECT id, direcao_id FROM departamentos WHERE id = :dpid AND ativo = 1 LIMIT 1');
            $chkDept->execute([':dpid' => $deptReq]);
            $deptRow = $chkDept->fetch();
            if (!$deptRow) {
                sendJsonResponse(false, 'Departamento indicado não encontrado.', null, 422);
            }
            if ($newDirecaoId !== null && (int)$deptRow['direcao_id'] !== $newDirecaoId) {
                sendJsonResponse(false, 'O departamento indicado não pertence à direção atribuída.', null, 422);
            }
        }
        if ($deptReq !== $newDepartamentoId) {
            $newDepartamentoId = $deptReq;
            $updates[] = 'departamento_id = :departamento_id';
            $params[':departamento_id'] = $newDepartamentoId;
        }
    }

    if (array_key_exists('instituicao_id', $input)) {
        $instVal = $input['instituicao_id'];
        $instReq = ($instVal !== null && $instVal !== '' && is_numeric($instVal) && (int)$instVal > 0) ? (int)$instVal : null;
        if ($instReq !== null) {
            $chkInst = $db->prepare('SELECT id, direcao_id FROM instituicoes WHERE id = :iid AND eliminado_em IS NULL LIMIT 1');
            $chkInst->execute([':iid' => $instReq]);
            $instRow = $chkInst->fetch();
            if (!$instRow) {
                sendJsonResponse(false, 'Instituição indicada não encontrada.', null, 422);
            }
            if (!array_key_exists('direcao_id', $input) && $newDirecaoId === null) {
                $newDirecaoId = (int)$instRow['direcao_id'];
                $updates[] = 'direcao_id = :direcao_id';
                $params[':direcao_id'] = $newDirecaoId;
            }
        }
        if ($instReq !== $newInstituicaoId) {
            $newInstituicaoId = $instReq;
            $updates[] = 'instituicao_id = :instituicao_id';
            $params[':instituicao_id'] = $newInstituicaoId;
            $mustRevokeSessions = true;
        }
    }

    if (isset($input['estado'])) {
        $estado = trim((string)$input['estado']);
        if (!in_array($estado, ['pendente', 'ativo', 'suspenso', 'inativo'], true)) {
            sendJsonResponse(false, 'Estado inválido.', null, 400);
        }
        if ($estado !== $newEstado) {
            $updates[] = 'estado = :estado';
            $params[':estado'] = $estado;
            $newEstado = $estado;
            if ($estado !== 'ativo') {
                $mustRevokeSessions = true;
            }
        }
    }

    // Validação de coerência entre perfil e âmbito após composição dos novos valores
    if ($newPerfilCodigo === 'coordenador_instituicao') {
        if ($newAmbito !== 'instituicao') {
            $newAmbito = 'instituicao';
            $updates[] = 'ambito = :ambito';
            $params[':ambito'] = 'instituicao';
        }
        if ($newInstituicaoId === null || $newInstituicaoId <= 0) {
            sendJsonResponse(false, 'Um coordenador de instituição deve estar associado a uma instituição válida.', null, 422);
        }
    } elseif ($newPerfilCodigo === 'gestor_direcao' && ($newDirecaoId === null || $newDirecaoId <= 0)) {
        sendJsonResponse(false, 'Um gestor de direção deve estar associado a uma direção municipal válida.', null, 422);
    }

    if (empty($updates)) {
        sendJsonResponse(false, 'Nenhum campo válido ou alteração fornecida para atualização.', null, 400);
    }

    // Evitar duplicar parâmetros se `:ambito` ou `:direcao_id` foram adicionados de forma segura
    $updates = array_values(array_unique($updates));
    $updates[] = 'atualizado_por_id = :actor';
    $updates[] = 'atualizado_em = :agora';

    $db->beginTransaction();

    $sql = 'UPDATE utilizadores SET ' . implode(', ', $updates) . ' WHERE id = :id';
    $stmt = $db->prepare($sql);
    $stmt->execute($params);

    // Sincronização atómica 1:1 na tabela instituicao_coordenador_ativo
    if ($newEstado !== 'ativo' || $newPerfilCodigo !== 'coordenador_instituicao') {
        $delCoord = $db->prepare('DELETE FROM instituicao_coordenador_ativo WHERE utilizador_id = :uid');
        $delCoord->execute([':uid' => $id]);
    } elseif ($newInstituicaoId !== null && $newInstituicaoId > 0) {
        $delCoord = $db->prepare('DELETE FROM instituicao_coordenador_ativo WHERE utilizador_id = :uid OR instituicao_id = :iid');
        $delCoord->execute([':uid' => $id, ':iid' => $newInstituicaoId]);

        $insCoord = $db->prepare(
            'INSERT INTO instituicao_coordenador_ativo (instituicao_id, utilizador_id, atribuido_por_id, atribuido_em)
             VALUES (:iid, :uid, :actor, :agora)'
        );
        $insCoord->execute([
            ':iid'   => $newInstituicaoId,
            ':uid'   => $id,
            ':actor' => $actor['id'],
            ':agora' => utcNow(),
        ]);
    }

    if ($mustRevokeSessions) {
        revokeAllUserSessions($db, $id);
    }

    logAudit(
        $db,
        $actor['id'],
        'UTILIZADOR_EDITADO',
        'utilizadores',
        'utilizadores',
        $id,
        "Utilizador atualizado ({$newPerfilCodigo}, âmbito {$newAmbito}, estado {$newEstado}).",
        [
            'perfil' => $current['perfil_codigo'],
            'ambito' => $current['ambito'],
            'direcao_id' => $current['direcao_id'],
            'instituicao_id' => $current['instituicao_id'],
            'estado' => $current['estado'],
        ],
        [
            'perfil' => $newPerfilCodigo,
            'ambito' => $newAmbito,
            'direcao_id' => $newDirecaoId,
            'instituicao_id' => $newInstituicaoId,
            'estado' => $newEstado,
        ]
    );
    $db->commit();

    sendJsonResponse(true, 'Utilizador atualizado com sucesso.', [
        'id'             => $id,
        'perfil'         => $newPerfilCodigo,
        'ambito'         => $newAmbito,
        'direcaoId'      => $newDirecaoId,
        'instituicaoId'  => $newInstituicaoId,
        'estado'         => $newEstado,
        'sessoesRevogadas' => $mustRevokeSessions,
    ]);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao atualizar utilizador.');
}
