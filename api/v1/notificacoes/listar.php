<?php
/**
 * LISTAR NOTIFICAÇÕES DO UTILIZADOR AUTENTICADO
 * GET /api/v1/notificacoes/listar.php
 * Filtra por utilizador_id, direcao_id ou perfil_id aplicáveis à sessão atual.
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(true);

$apenasNaoLidas = isset($_GET['nao_lidas']) && in_array(strtolower((string)$_GET['nao_lidas']), ['1', 'true', 'sim'], true);

try {
    $db = getDatabaseConnection();
    $pag = getPaginationParams(30, 100);

    $scopeOr = ['n.utilizador_id = :sc_uid'];
    $params = [':sc_uid' => $user['id']];

    if ($user['direcao_id'] !== null) {
        $scopeOr[] = '(n.utilizador_id IS NULL AND n.direcao_id = :sc_dir)';
        $params[':sc_dir'] = $user['direcao_id'];
    }
    $scopeOr[] = '(n.utilizador_id IS NULL AND n.direcao_id IS NULL AND n.perfil_id = :sc_perfil)';
    $params[':sc_perfil'] = $user['perfil_id'];

    $useNotifLeituras = tableExistsSafe($db, 'notificacao_leituras');
    $isReadExpr = $useNotifLeituras
        ? 'CASE WHEN n.utilizador_id IS NULL THEN IF(nl.id IS NOT NULL, 1, 0) ELSE n.lida END'
        : 'n.lida';
    $joinSql = $useNotifLeituras
        ? 'LEFT JOIN notificacao_leituras nl ON nl.notificacao_id = n.id AND nl.utilizador_id = :nl_uid'
        : '';

    $where = ['(' . implode(' OR ', $scopeOr) . ')'];
    if ($apenasNaoLidas) {
        $where[] = "({$isReadExpr}) = 0";
    }
    $whereSql = implode(' AND ', $where);

    $countParams = $params;
    if ($useNotifLeituras) {
        $countParams[':nl_uid'] = $user['id'];
    }
    $countStmt = $db->prepare("SELECT COUNT(*) FROM notificacoes n {$joinSql} WHERE {$whereSql}");
    $countStmt->execute($countParams);
    $total = (int)$countStmt->fetchColumn();

    $unreadParams = [];
    $unreadScope = ['n.utilizador_id = :u_uid'];
    $unreadParams[':u_uid'] = $user['id'];
    if ($user['direcao_id'] !== null) {
        $unreadScope[] = '(n.utilizador_id IS NULL AND n.direcao_id = :u_dir)';
        $unreadParams[':u_dir'] = $user['direcao_id'];
    }
    $unreadScope[] = '(n.utilizador_id IS NULL AND n.direcao_id IS NULL AND n.perfil_id = :u_perfil)';
    $unreadParams[':u_perfil'] = $user['perfil_id'];
    if ($useNotifLeituras) {
        $unreadParams[':nl_uid'] = $user['id'];
    }
    $unreadJoin = $useNotifLeituras
        ? 'LEFT JOIN notificacao_leituras nl ON nl.notificacao_id = n.id AND nl.utilizador_id = :nl_uid'
        : '';

    $unreadStmt = $db->prepare(
        "SELECT COUNT(*) FROM notificacoes n {$unreadJoin} WHERE (" . implode(' OR ', $unreadScope) . ") AND ({$isReadExpr}) = 0"
    );
    $unreadStmt->execute($unreadParams);
    $naoLidasTotal = (int)$unreadStmt->fetchColumn();

    $readAtExpr = $useNotifLeituras
        ? 'CASE WHEN n.utilizador_id IS NULL THEN nl.lida_em ELSE n.lida_em END'
        : 'n.lida_em';

    $stmt = $db->prepare(
        "SELECT n.id, n.utilizador_id, n.direcao_id, n.perfil_id, n.titulo, n.mensagem,
                n.nivel, n.entidade_tipo, n.entidade_id, ({$isReadExpr}) AS lida, ({$readAtExpr}) AS lida_em, n.criado_em
         FROM notificacoes n {$joinSql}
         WHERE {$whereSql}
         ORDER BY ({$isReadExpr}) ASC, n.id DESC
         LIMIT :lim OFFSET :off"
    );
    foreach ($countParams as $k => $v) {
        $stmt->bindValue($k, $v, PDO::PARAM_INT);
    }
    $stmt->bindValue(':lim', $pag['limit'], PDO::PARAM_INT);
    $stmt->bindValue(':off', $pag['offset'], PDO::PARAM_INT);
    $stmt->execute();
    $items = $stmt->fetchAll();

    foreach ($items as &$item) {
        $item['id'] = (int)$item['id'];
        $item['lida'] = (int)$item['lida'] === 1;
        $item['entidade_id'] = $item['entidade_id'] !== null ? (int)$item['entidade_id'] : null;
    }
    unset($item);

    sendJsonResponse(true, 'Notificações carregadas.', $items, 200, [
        'page' => $pag['page'],
        'limit' => $pag['limit'],
        'total' => $total,
        'nao_lidas' => $naoLidasTotal,
    ]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar notificações.');
}
