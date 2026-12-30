<?php
/**
 * LISTAR PROGRAMAS SETORIAIS (EDUCAÇÃO, SAÚDE, AGRICULTURA, AÇÃO SOCIAL, ETC.)
 * GET /api/v1/programas/listar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(false);

$direcaoId = isset($_GET['direcao_id']) && is_numeric($_GET['direcao_id']) && (int)$_GET['direcao_id'] > 0 ? (int)$_GET['direcao_id'] : null;
$area = trim((string)($_GET['area_tematica'] ?? ''));
$estado = trim((string)($_GET['estado'] ?? ''));

try {
    $db = getDatabaseConnection();
    $pag = getPaginationParams(30, 100);
    $where = ['p.eliminado_em IS NULL'];
    $params = [];

    if ($user === null) {
        $where[] = "p.visibilidade = 'publico'";
    } else {
        requirePermission($user, 'direcoes', 'visualizar');
        if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao') {
            if ($user['direcao_id'] === null) {
                $where[] = '1 = 0';
            } else {
                $where[] = 'p.direcao_id = :sc_dir';
                $params[':sc_dir'] = (int)$user['direcao_id'];
            }
        }
    }

    if ($direcaoId !== null) {
        $where[] = 'p.direcao_id = :dir';
        $params[':dir'] = $direcaoId;
    }
    if ($area !== '') {
        $where[] = 'p.area_tematica = :area';
        $params[':area'] = mb_substr($area, 0, 60);
    }
    if ($estado !== '' && in_array($estado, ['planeado', 'ativo', 'concluido', 'suspenso'], true)) {
        $where[] = 'p.estado = :est';
        $params[':est'] = $estado;
    }

    $whereSql = implode(' AND ', $where);
    $countStmt = $db->prepare("SELECT COUNT(*) FROM programas_setoriais p WHERE {$whereSql}");
    $countStmt->execute($params);
    $total = (int)$countStmt->fetchColumn();

    $stmt = $db->prepare(
        "SELECT p.*, d.nome AS direcao_nome, d.codigo AS direcao_codigo, dt.nome AS distrito_nome
         FROM programas_setoriais p
         LEFT JOIN direcoes d ON d.id = p.direcao_id
         LEFT JOIN distritos dt ON dt.id = p.distrito_id
         WHERE {$whereSql}
         ORDER BY p.id DESC
         LIMIT :lim OFFSET :off"
    );
    foreach ($params as $k => $v) {
        $stmt->bindValue($k, $v, is_int($v) ? PDO::PARAM_INT : PDO::PARAM_STR);
    }
    $stmt->bindValue(':lim', $pag['limit'], PDO::PARAM_INT);
    $stmt->bindValue(':off', $pag['offset'], PDO::PARAM_INT);
    $stmt->execute();

    $rows = $stmt->fetchAll();
    foreach ($rows as &$r) {
        $r['id'] = (int)$r['id'];
        $r['direcao_id'] = (int)$r['direcao_id'];
        $r['distrito_id'] = $r['distrito_id'] !== null ? (int)$r['distrito_id'] : null;
        $r['orcamento_kz'] = $r['orcamento_kz'] !== null ? (float)$r['orcamento_kz'] : null;
        $r['beneficiarios_previstos'] = $r['beneficiarios_previstos'] !== null ? (int)$r['beneficiarios_previstos'] : null;
    }
    unset($r);

    sendJsonResponse(true, 'Programas setoriais carregados.', $rows, 200, [
        'page' => $pag['page'],
        'limit' => $pag['limit'],
        'total' => $total,
    ]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar programas setoriais.');
}
