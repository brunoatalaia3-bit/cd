<?php
/**
 * LISTAR EVENTOS (PÚBLICO SÓ PUBLICADOS OU AUTENTICADO)
 * GET /api/v1/eventos/listar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(false);

try {
    $db = getDatabaseConnection();
    $pag = getPaginationParams();
    $where = ['e.eliminado_em IS NULL'];
    $params = [];

    if ($user === null) {
        $where[] = "e.estado = 'publicado'";
    } else {
        requirePermission($user, 'eventos', 'visualizar');
    }

    $whereSql = implode(' AND ', $where);
    $countStmt = $db->prepare("SELECT COUNT(*) FROM eventos e WHERE {$whereSql}");
    $countStmt->execute($params);
    $total = (int)$countStmt->fetchColumn();

    $stmt = $db->prepare(
        "SELECT e.id, e.titulo, e.descricao, e.categoria, e.data_evento, e.hora_evento, e.local_evento,
                e.imagem_doc_id, d.uuid_publico AS imagem_uuid, d.url_externa_legada AS imagem_url_legada,
                e.direcao_origem_id, e.estado, e.nota_devolucao, e.criado_em
         FROM eventos e
         LEFT JOIN documentos d ON d.id = e.imagem_doc_id AND d.eliminado_em IS NULL
         WHERE {$whereSql}
         ORDER BY e.data_evento DESC, e.id DESC
         LIMIT :lim OFFSET :off"
    );
    $stmt->bindValue(':lim', $pag['limit'], PDO::PARAM_INT);
    $stmt->bindValue(':off', $pag['offset'], PDO::PARAM_INT);
    $stmt->execute();

    $rows = array_map(static function (array $r): array {
        $r['imagem_url'] = !empty($r['imagem_uuid'])
            ? '/api/v1/documentos/download.php?uuid=' . urlencode((string)$r['imagem_uuid']) . '&inline=1'
            : ($r['imagem_url_legada'] ?? '');
        return $r;
    }, $stmt->fetchAll());

    sendJsonResponse(true, 'Eventos carregados com sucesso.', $rows, 200, [
        'page' => $pag['page'], 'limit' => $pag['limit'], 'total' => $total,
    ]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar eventos.');
}
