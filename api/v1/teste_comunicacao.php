<?php
/**
 * TESTE ISOLADO DE COMUNICAÇÃO React -> PHP -> PDO -> MySQL -> PHP -> React
 * Opera EXCLUSIVAMENTE na tabela isolada `teste_comunicacao_fase2`.
 * GET / POST / PUT / DELETE /api/v1/teste_comunicacao.php
 * Requer utilizador autenticado com permissão configuracoes:administrar.
 */

require_once __DIR__ . '/auth_middleware.php';

requireHttpMethod(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
$actor = authenticateRequest(true);
requirePermission($actor, 'configuracoes', 'administrar');

try {
    $db = getDatabaseConnection();
    $chkTable = $db->query("SHOW TABLES LIKE 'teste_comunicacao_fase2'")->fetchColumn();
    if ($chkTable === false) {
        sendJsonResponse(
            false,
            'Tabela isolada teste_comunicacao_fase2 ainda não existe. Execute sql/v2/10_tabela_teste_isolada.sql.',
            null,
            409
        );
    }

    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

    if ($method === 'GET') {
        $codigo = trim((string)($_GET['codigo'] ?? ''));
        $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;

        if ($id > 0) {
            $stmt = $db->prepare('SELECT * FROM teste_comunicacao_fase2 WHERE id = :id LIMIT 1');
            $stmt->execute([':id' => $id]);
            $row = $stmt->fetch();
            if (!$row) {
                sendJsonResponse(false, 'Registo de teste não encontrado.', null, 404);
            }
            sendJsonResponse(true, 'Registo de teste consultado.', $row);
        }

        if ($codigo !== '') {
            $stmt = $db->prepare('SELECT * FROM teste_comunicacao_fase2 WHERE codigo = :cod LIMIT 1');
            $stmt->execute([':cod' => $codigo]);
            $row = $stmt->fetch();
            if (!$row) {
                sendJsonResponse(false, 'Registo de teste não encontrado.', null, 404);
            }
            sendJsonResponse(true, 'Registo de teste consultado.', $row);
        }

        $rows = $db->query('SELECT * FROM teste_comunicacao_fase2 ORDER BY id DESC LIMIT 20')->fetchAll();
        sendJsonResponse(true, 'Registos isolados de teste listados.', $rows, 200, ['total' => count($rows)]);
    }

    $input = getJsonInput();

    if ($method === 'POST') {
        $modo = trim((string)($input['modo'] ?? 'criar'));
        if ($modo === 'roundtrip') {
            $codigo = 'TEST-F2-' . strtoupper(bin2hex(random_bytes(4)));
            $tituloInicial = trim((string)($input['titulo'] ?? 'Teste Isolado Fase 2 (INSERT)'));
            $tituloAtualizado = 'Teste Isolado Fase 2 (UPDATE OK)';
            $payload = json_encode(['origem' => 'fase2_roundtrip', 'uid' => $actor['id']], JSON_UNESCAPED_UNICODE);

            // 1. INSERT
            $ins = $db->prepare(
                "INSERT INTO teste_comunicacao_fase2 (codigo, titulo, estado, payload_json, criado_por_id)
                 VALUES (:cod, :tit, 'ativo', :pay, :uid)"
            );
            $ins->execute([
                ':cod' => $codigo,
                ':tit' => mb_substr($tituloInicial, 0, 180),
                ':pay' => $payload,
                ':uid' => $actor['id'],
            ]);
            $newId = (int)$db->lastInsertId();

            // 2. SELECT
            $sel1 = $db->prepare('SELECT id, codigo, titulo, estado FROM teste_comunicacao_fase2 WHERE id = :id LIMIT 1');
            $sel1->execute([':id' => $newId]);
            $insertedRow = $sel1->fetch();

            // 3. UPDATE
            $upd = $db->prepare("UPDATE teste_comunicacao_fase2 SET titulo = :tit, estado = 'atualizado' WHERE id = :id");
            $upd->execute([':tit' => $tituloAtualizado, ':id' => $newId]);

            $sel2 = $db->prepare('SELECT id, codigo, titulo, estado FROM teste_comunicacao_fase2 WHERE id = :id LIMIT 1');
            $sel2->execute([':id' => $newId]);
            $updatedRow = $sel2->fetch();

            // 4. DELETE
            $del = $db->prepare('DELETE FROM teste_comunicacao_fase2 WHERE id = :id');
            $del->execute([':id' => $newId]);

            $sel3 = $db->prepare('SELECT COUNT(*) FROM teste_comunicacao_fase2 WHERE id = :id');
            $sel3->execute([':id' => $newId]);
            $remaining = (int)$sel3->fetchColumn();

            sendJsonResponse(true, 'Ciclo isolado INSERT -> SELECT -> UPDATE -> DELETE concluído com sucesso.', [
                'insert'  => $insertedRow,
                'update'  => $updatedRow,
                'deleted' => $remaining === 0,
            ], 200);
        }

        $codigo = trim((string)($input['codigo'] ?? ('TEST-' . strtoupper(bin2hex(random_bytes(4))))));
        $titulo = trim((string)($input['titulo'] ?? ''));
        if ($titulo === '') {
            sendJsonResponse(false, 'O título do registo de teste é obrigatório.', null, 422);
        }
        $payloadJson = array_key_exists('payload', $input)
            ? json_encode($input['payload'], JSON_UNESCAPED_UNICODE)
            : null;

        $ins = $db->prepare(
            "INSERT INTO teste_comunicacao_fase2 (codigo, titulo, estado, payload_json, criado_por_id)
             VALUES (:cod, :tit, 'ativo', :pay, :uid)"
        );
        $ins->execute([
            ':cod' => mb_substr($codigo, 0, 64),
            ':tit' => mb_substr($titulo, 0, 180),
            ':pay' => $payloadJson,
            ':uid' => $actor['id'],
        ]);
        $id = (int)$db->lastInsertId();

        sendJsonResponse(true, 'Registo de teste inserido com sucesso.', ['id' => $id, 'codigo' => $codigo], 201);
    }

    if ($method === 'PUT' || $method === 'PATCH') {
        $id = (int)($input['id'] ?? 0);
        $titulo = trim((string)($input['titulo'] ?? ''));
        $estado = trim((string)($input['estado'] ?? 'atualizado'));
        if ($id <= 0 || $titulo === '') {
            sendJsonResponse(false, 'ID e título são obrigatórios para atualização.', null, 422);
        }
        if (!in_array($estado, ['ativo', 'atualizado', 'arquivado'], true)) {
            $estado = 'atualizado';
        }

        $upd = $db->prepare('UPDATE teste_comunicacao_fase2 SET titulo = :tit, estado = :est WHERE id = :id');
        $upd->execute([':tit' => mb_substr($titulo, 0, 180), ':est' => $estado, ':id' => $id]);
        if ($upd->rowCount() === 0) {
            sendJsonResponse(false, 'Registo de teste não encontrado ou inalterado.', null, 404);
        }
        sendJsonResponse(true, 'Registo de teste atualizado com sucesso.', ['id' => $id, 'estado' => $estado]);
    }

    if ($method === 'DELETE') {
        $id = (int)($input['id'] ?? $_GET['id'] ?? 0);
        if ($id <= 0) {
            sendJsonResponse(false, 'ID inválido para eliminação.', null, 400);
        }
        $del = $db->prepare('DELETE FROM teste_comunicacao_fase2 WHERE id = :id');
        $del->execute([':id' => $id]);
        if ($del->rowCount() === 0) {
            sendJsonResponse(false, 'Registo de teste não encontrado.', null, 404);
        }
        sendJsonResponse(true, 'Registo de teste eliminado com sucesso.', ['id' => $id]);
    }
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao executar teste isolado de comunicação.');
}
