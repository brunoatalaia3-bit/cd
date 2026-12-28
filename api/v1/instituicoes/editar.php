<?php
/**
 * EDITAR INSTITUIÇÃO MUNICIPAL (RESPEITA ÂMBITO DE DIREÇÃO OU COORDENADOR)
 * POST/PUT /api/v1/instituicoes/editar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST', 'PUT', 'PATCH']);
$user = authenticateRequest(true);
requirePermission($user, 'instituicoes', 'editar');

$input = getJsonInput();
$id = (int)($input['id'] ?? 0);
if ($id <= 0) {
    sendJsonResponse(false, 'ID da instituição é obrigatório.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $curStmt = $db->prepare('SELECT id, direcao_id, distrito_id, bairro_id, estado_aprovacao FROM instituicoes WHERE id = :id AND eliminado_em IS NULL LIMIT 1');
    $curStmt->execute([':id' => $id]);
    $current = $curStmt->fetch();
    if (!$current) {
        sendJsonResponse(false, 'Instituição não encontrada.', null, 404);
    }

    enforceInstitutionScope($user, (int)$current['id'], (int)$current['direcao_id']);

    $allowedFields = [
        'nome', 'sigla', 'endereco', 'telefone', 'email',
        'horario_funcionamento', 'nivel_ensino_ou_especialidade', 'area_setorial',
        'descricao', 'observacoes', 'director_nome', 'director_cargo',
        'director_telefone', 'director_email', 'codigo_oficial', 'nif',
        'estado_operacional', 'visibilidade'
    ];
    $updates = [];
    $params = [':id' => $id, ':actor' => $user['id'], ':agora' => utcNow()];

    foreach ($allowedFields as $field) {
        if (array_key_exists($field, $input)) {
            $val = trim((string)$input[$field]);
            $updates[] = "`{$field}` = :f_{$field}";
            $params[":f_{$field}"] = $val !== '' ? $val : null;
        }
    }

    if (array_key_exists('tipo_gestao', $input)) {
        $tipoGestao = trim((string)$input['tipo_gestao']);
        if (!in_array($tipoGestao, ['publica', 'comparticipada', 'privada', 'comunitaria'], true)) {
            sendJsonResponse(false, 'tipo_gestao inválido.', null, 422);
        }
        $updates[] = 'tipo_gestao = :f_tipo_gestao';
        $params[':f_tipo_gestao'] = $tipoGestao;
    }

    if (array_key_exists('categoria_id', $input)) {
        $catId = (int)$input['categoria_id'];
        if ($catId <= 0) {
            sendJsonResponse(false, 'categoria_id inválido.', null, 422);
        }
        $chkCat = $db->prepare('SELECT id FROM categorias_instituicao WHERE id = :cid AND ativo = 1 LIMIT 1');
        $chkCat->execute([':cid' => $catId]);
        if (!$chkCat->fetch()) {
            sendJsonResponse(false, 'Categoria de instituição não encontrada.', null, 422);
        }
        $updates[] = 'categoria_id = :f_categoria_id';
        $params[':f_categoria_id'] = $catId;
    }

    if (array_key_exists('direcao_id', $input)) {
        $dirId = (int)$input['direcao_id'];
        if ($dirId <= 0) {
            sendJsonResponse(false, 'direcao_id inválido.', null, 422);
        }
        $chkDir = $db->prepare('SELECT id FROM direcoes WHERE id = :did AND ativo = 1 AND eliminado_em IS NULL LIMIT 1');
        $chkDir->execute([':did' => $dirId]);
        if (!$chkDir->fetch()) {
            sendJsonResponse(false, 'Direção municipal não encontrada.', null, 422);
        }
        if ($dirId !== (int)$current['direcao_id']) {
            enforceDirectionScope($user, $dirId);
        }
        $updates[] = 'direcao_id = :f_direcao_id';
        $params[':f_direcao_id'] = $dirId;
    }

    $distritoFinal = (int)$current['distrito_id'];
    if (array_key_exists('distrito_id', $input)) {
        $distId = (int)$input['distrito_id'];
        if ($distId <= 0) {
            sendJsonResponse(false, 'distrito_id inválido.', null, 422);
        }
        $chkDist = $db->prepare('SELECT id FROM distritos WHERE id = :dtid AND ativo = 1 LIMIT 1');
        $chkDist->execute([':dtid' => $distId]);
        if (!$chkDist->fetch()) {
            sendJsonResponse(false, 'Distrito não encontrado.', null, 422);
        }
        $distritoFinal = $distId;
        $updates[] = 'distrito_id = :f_distrito_id';
        $params[':f_distrito_id'] = $distId;
    }

    if (array_key_exists('bairro_id', $input)) {
        $bairroVal = $input['bairro_id'];
        $bairroId = ($bairroVal !== null && $bairroVal !== '' && is_numeric($bairroVal) && (int)$bairroVal > 0) ? (int)$bairroVal : null;
        if ($bairroId !== null) {
            $chkBairro = $db->prepare('SELECT distrito_id FROM bairros WHERE id = :bid AND ativo = 1 LIMIT 1');
            $chkBairro->execute([':bid' => $bairroId]);
            $bairroDist = $chkBairro->fetchColumn();
            if ($bairroDist === false || (int)$bairroDist !== $distritoFinal) {
                sendJsonResponse(false, 'O bairro informado não pertence ao distrito selecionado.', null, 422);
            }
        }
        $updates[] = 'bairro_id = :f_bairro_id';
        $params[':f_bairro_id'] = $bairroId;
    } elseif ($distritoFinal !== (int)$current['distrito_id'] && $current['bairro_id'] !== null) {
        // Limpa bairro antigo caso o distrito mude e o cliente não envie novo bairro_id compatível
        $chkOldBairro = $db->prepare('SELECT distrito_id FROM bairros WHERE id = :bid LIMIT 1');
        $chkOldBairro->execute([':bid' => (int)$current['bairro_id']]);
        if ((int)$chkOldBairro->fetchColumn() !== $distritoFinal) {
            $updates[] = 'bairro_id = NULL';
        }
    }

    foreach (['foto_fachada_doc_id', 'foto_director_doc_id'] as $docField) {
        if (array_key_exists($docField, $input)) {
            $docVal = $input[$docField];
            $docId = ($docVal !== null && $docVal !== '' && is_numeric($docVal) && (int)$docVal > 0) ? (int)$docVal : null;
            if ($docId !== null) {
                $chkDoc = $db->prepare('SELECT id FROM documentos WHERE id = :did AND eliminado_em IS NULL LIMIT 1');
                $chkDoc->execute([':did' => $docId]);
                if (!$chkDoc->fetch()) {
                    sendJsonResponse(false, "Documento indicado em {$docField} não encontrado.", null, 422);
                }
            }
            $updates[] = "`{$docField}` = :f_{$docField}";
            $params[":f_{$docField}"] = $docId;
        }
    }

    if (array_key_exists('estado_aprovacao', $input)) {
        $novoAprov = trim((string)$input['estado_aprovacao']);
        if (!in_array($novoAprov, ['rascunho','pendente_aprovacao','em_revisao','aprovada','publicada','rejeitada','arquivada'], true)) {
            sendJsonResponse(false, 'estado_aprovacao inválido.', null, 400);
        }
        if (in_array($novoAprov, ['aprovada', 'publicada'], true)) {
            requirePermission($user, 'instituicoes', 'aprovar');
            $updates[] = 'aprovado_por_id = :aprov_uid';
            $updates[] = 'aprovado_em = :aprov_em';
            $params[':aprov_uid'] = $user['id'];
            $params[':aprov_em'] = utcNow();
        }
        $updates[] = 'estado_aprovacao = :aprov_est';
        $params[':aprov_est'] = $novoAprov;
    }

    $detalhesEducacao = is_array($input['detalhes_educacao'] ?? null) ? $input['detalhes_educacao'] : null;
    $detalhesSaude = is_array($input['detalhes_saude'] ?? null) ? $input['detalhes_saude'] : null;
    $documentoVinculos = is_array($input['documento_vinculos'] ?? null) ? $input['documento_vinculos'] : null;

    if (empty($updates) && $detalhesEducacao === null && $detalhesSaude === null && $documentoVinculos === null) {
        sendJsonResponse(false, 'Nenhum campo válido fornecido para atualização.', null, 400);
    }

    $db->beginTransaction();

    if (!empty($updates)) {
        $updates[] = 'atualizado_por_id = :actor';
        $updates[] = 'atualizado_em = :agora';
        $stmt = $db->prepare('UPDATE instituicoes SET ' . implode(', ', $updates) . ' WHERE id = :id');
        $stmt->execute($params);
    } else {
        $touch = $db->prepare('UPDATE instituicoes SET atualizado_por_id = :actor, atualizado_em = :agora WHERE id = :id');
        $touch->execute([':actor' => $user['id'], ':agora' => utcNow(), ':id' => $id]);
    }

    if ($detalhesEducacao !== null) {
        $eduStmt = $db->prepare(
            'INSERT INTO instituicao_detalhes_educacao
                (instituicao_id, nivel_ensino, total_salas, total_turmas, total_alunos, total_professores, turnos, ano_letivo, taxa_aprovacao_pct)
             VALUES
                (:iid, :nivel, :salas, :turmas, :alunos, :profs, :turnos, :ano, :taxa)
             ON DUPLICATE KEY UPDATE
                nivel_ensino = VALUES(nivel_ensino),
                total_salas = VALUES(total_salas),
                total_turmas = VALUES(total_turmas),
                total_alunos = VALUES(total_alunos),
                total_professores = VALUES(total_professores),
                turnos = VALUES(turnos),
                ano_letivo = VALUES(ano_letivo),
                taxa_aprovacao_pct = VALUES(taxa_aprovacao_pct)'
        );
        $taxa = array_key_exists('taxa_aprovacao_pct', $detalhesEducacao) && is_numeric($detalhesEducacao['taxa_aprovacao_pct'])
            ? (float)$detalhesEducacao['taxa_aprovacao_pct']
            : null;
        $eduStmt->execute([
            ':iid'    => $id,
            ':nivel'  => isset($detalhesEducacao['nivel_ensino']) ? mb_substr(trim((string)$detalhesEducacao['nivel_ensino']), 0, 80) : null,
            ':salas'  => max(0, (int)($detalhesEducacao['total_salas'] ?? 0)),
            ':turmas' => max(0, (int)($detalhesEducacao['total_turmas'] ?? 0)),
            ':alunos' => max(0, (int)($detalhesEducacao['total_alunos'] ?? 0)),
            ':profs'  => max(0, (int)($detalhesEducacao['total_professores'] ?? 0)),
            ':turnos' => isset($detalhesEducacao['turnos']) ? mb_substr(trim((string)$detalhesEducacao['turnos']), 0, 80) : null,
            ':ano'    => isset($detalhesEducacao['ano_letivo']) ? mb_substr(trim((string)$detalhesEducacao['ano_letivo']), 0, 20) : null,
            ':taxa'   => $taxa,
        ]);
    }

    if ($detalhesSaude !== null) {
        $sauStmt = $db->prepare(
            'INSERT INTO instituicao_detalhes_saude
                (instituicao_id, tipologia_saude, atendimento_24h, tem_maternidade, tem_laboratorio, tem_urgencia, total_camas, total_medicos, total_enfermeiros, capacidade_diaria)
             VALUES
                (:iid, :tipo, :a24, :mat, :lab, :urg, :camas, :med, :enf, :cap)
             ON DUPLICATE KEY UPDATE
                tipologia_saude = VALUES(tipologia_saude),
                atendimento_24h = VALUES(atendimento_24h),
                tem_maternidade = VALUES(tem_maternidade),
                tem_laboratorio = VALUES(tem_laboratorio),
                tem_urgencia = VALUES(tem_urgencia),
                total_camas = VALUES(total_camas),
                total_medicos = VALUES(total_medicos),
                total_enfermeiros = VALUES(total_enfermeiros),
                capacidade_diaria = VALUES(capacidade_diaria)'
        );
        $sauStmt->execute([
            ':iid'   => $id,
            ':tipo'  => isset($detalhesSaude['tipologia_saude']) ? mb_substr(trim((string)$detalhesSaude['tipologia_saude']), 0, 80) : null,
            ':a24'   => !empty($detalhesSaude['atendimento_24h']) ? 1 : 0,
            ':mat'   => !empty($detalhesSaude['tem_maternidade']) ? 1 : 0,
            ':lab'   => !empty($detalhesSaude['tem_laboratorio']) ? 1 : 0,
            ':urg'   => !empty($detalhesSaude['tem_urgencia']) ? 1 : 0,
            ':camas' => max(0, (int)($detalhesSaude['total_camas'] ?? 0)),
            ':med'   => max(0, (int)($detalhesSaude['total_medicos'] ?? 0)),
            ':enf'   => max(0, (int)($detalhesSaude['total_enfermeiros'] ?? 0)),
            ':cap'   => max(0, (int)($detalhesSaude['capacidade_diaria'] ?? 0)),
        ]);
    }

    if ($documentoVinculos !== null) {
        $chkDoc = $db->prepare('SELECT id FROM documentos WHERE id = :did AND eliminado_em IS NULL LIMIT 1');
        $vincStmt = $db->prepare(
            'INSERT INTO documento_vinculos
                (documento_id, entidade_tipo, entidade_id, papel_anexo, legenda, ordem, vinculado_por_id, criado_em)
             VALUES
                (:did, :etipo, :eid, :papel, :legenda, :ordem, :uid, :criado)
             ON DUPLICATE KEY UPDATE
                legenda = VALUES(legenda),
                ordem = VALUES(ordem),
                vinculado_por_id = VALUES(vinculado_por_id)'
        );
        foreach ($documentoVinculos as $idx => $v) {
            if (!is_array($v)) {
                continue;
            }
            $docId = (int)($v['documento_id'] ?? 0);
            if ($docId <= 0) {
                continue;
            }
            $chkDoc->execute([':did' => $docId]);
            if (!$chkDoc->fetch()) {
                $db->rollBack();
                sendJsonResponse(false, "Documento vinculado #{$docId} não existe.", null, 422);
            }
            $papel = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($v['papel_anexo'] ?? 'anexo')) ?: 'anexo';
            $vincStmt->execute([
                ':did'     => $docId,
                ':etipo'   => 'instituicoes',
                ':eid'     => $id,
                ':papel'   => mb_substr($papel, 0, 60),
                ':legenda' => isset($v['legenda']) ? mb_substr(trim((string)$v['legenda']), 0, 255) : null,
                ':ordem'   => max(0, (int)($v['ordem'] ?? $idx)),
                ':uid'     => $user['id'],
                ':criado'  => utcNow(),
            ]);
        }
    }

    logAudit($db, $user['id'], 'INSTITUICAO_EDITADA', 'instituicoes', 'instituicoes', $id, 'Dados da instituição atualizados.');
    $db->commit();

    sendJsonResponse(true, 'Instituição atualizada com sucesso.', ['id' => $id]);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao atualizar instituição.');
}
