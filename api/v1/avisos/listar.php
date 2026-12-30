<?php
/**
 * LISTAR AVISOS SETORIAIS
 * GET /api/v1/avisos/listar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(false);

$direcaoId = isset($_GET['direcao_id']) && is_numeric($_GET['direcao_id']) && (int)$_GET['direcao_id'] > 0 ? (int)$_GET['direcao_id'] : null;

try {
    $db = getDatabaseConnection();
    $where = [];
    $params = [];

    if ($user === null) {
        $where[] = "a.visibilidade = 'publico' AND a.estado = 'publicado'";
    } else {
        requirePermission($user, 'direcoes', 'visualizar');
        if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao') {
            if ($user['direcao_id'] === null) {
                $where[] = '1 = 0';
            } else {
                $where[] = 'a.direcao_id = :sc_dir';
                $params[':sc_dir'] = (int)$user['direcao_id'];
            }
        }
    }

    if ($direcaoId !== null) {
        $where[] = 'a.direcao_id = :dir';
        $params[':dir'] = $direcaoId;
    }

    $whereSql = !empty($where) ? 'WHERE ' . implode(' AND ', $where) : '';
    $stmt = $db->prepare(
        "SELECT a.*, d.nome AS direcao_nome, d.codigo AS direcao_codigo
         FROM avisos_setoriais a
         LEFT JOIN direcoes d ON d.id = a.direcao_id
         {$whereSql}
         ORDER BY a.id DESC
         LIMIT 100"
    );
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    sendJsonResponse(true, 'Avisos setoriais carregados.', $rows, 200, ['total' => count($rows)]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar avisos setoriais.');
}
