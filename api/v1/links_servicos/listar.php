<?php
/**
 * LISTAR LINKS DE SERVIÇOS DIGITAIS
 * GET /api/v1/links_servicos/listar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(false);
$verTodos = ($user !== null && hasPermission($user, 'configuracoes', 'visualizar'));
$grupo = trim((string)($_GET['grupo'] ?? ''));

try {
    $db = getDatabaseConnection();
    $where = [];
    $params = [];

    if (!$verTodos) {
        $where[] = 'l.ativo = 1';
    }
    if ($grupo !== '') {
        $where[] = 'l.grupo = :grp';
        $params[':grp'] = mb_substr($grupo, 0, 60);
    }

    $whereSql = !empty($where) ? 'WHERE ' . implode(' AND ', $where) : '';
    $stmt = $db->prepare(
        "SELECT l.*, d.nome AS direcao_nome
         FROM links_servicos_digitais l
         LEFT JOIN direcoes d ON d.id = l.direcao_id
         {$whereSql}
         ORDER BY l.ordem ASC, l.id ASC"
    );
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$r) {
        $r['id'] = (int)$r['id'];
        $r['ordem'] = (int)$r['ordem'];
        $r['ativo'] = (int)$r['ativo'] === 1;
    }
    unset($r);

    sendJsonResponse(true, 'Links de serviços digitais carregados.', $rows, 200, ['total' => count($rows)]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar links de serviços digitais.');
}
