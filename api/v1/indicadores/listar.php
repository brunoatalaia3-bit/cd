<?php
/**
 * LISTAR INDICADORES MUNICIPAIS E SETORIAIS
 * GET /api/v1/indicadores/listar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(false);

$escopo = trim((string)($_GET['escopo'] ?? ''));
$direcaoId = isset($_GET['direcao_id']) && is_numeric($_GET['direcao_id']) && (int)$_GET['direcao_id'] > 0 ? (int)$_GET['direcao_id'] : null;
$periodo = trim((string)($_GET['periodo_referencia'] ?? ''));

try {
    $db = getDatabaseConnection();
    $where = [];
    $params = [];

    if ($user === null) {
        $where[] = "i.visibilidade = 'publico'";
    } elseif (!hasPermission($user, 'configuracoes', 'visualizar')) {
        requirePermission($user, 'direcoes', 'visualizar');
        if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao') {
            if ($user['direcao_id'] === null) {
                $where[] = '1 = 0';
            } else {
                $where[] = "i.escopo = 'direcao' AND i.direcao_id = :sc_dir";
                $params[':sc_dir'] = (int)$user['direcao_id'];
            }
        }
    }
    if ($escopo !== '' && in_array($escopo, ['global_portal', 'direcao'], true)) {
        $where[] = 'i.escopo = :escopo';
        $params[':escopo'] = $escopo;
    }
    if ($direcaoId !== null) {
        $where[] = 'i.direcao_id = :dir';
        $params[':dir'] = $direcaoId;
    }
    if ($periodo !== '') {
        $where[] = 'i.periodo_referencia = :per';
        $params[':per'] = mb_substr($periodo, 0, 20);
    }

    $whereSql = !empty($where) ? 'WHERE ' . implode(' AND ', $where) : '';
    $stmt = $db->prepare(
        "SELECT i.*, d.nome AS direcao_nome, d.codigo AS direcao_codigo
         FROM indicadores_municipais i
         LEFT JOIN direcoes d ON d.id = i.direcao_id
         {$whereSql}
         ORDER BY i.ordem ASC, i.chave ASC"
    );
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$r) {
        $r['id'] = (int)$r['id'];
        $r['valor_base'] = (float)$r['valor_base'];
        $r['auto_sync'] = (int)$r['auto_sync'] === 1;
        $r['ordem'] = (int)$r['ordem'];
    }
    unset($r);

    sendJsonResponse(true, 'Indicadores municipais carregados.', $rows, 200, ['total' => count($rows)]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar indicadores municipais.');
}
