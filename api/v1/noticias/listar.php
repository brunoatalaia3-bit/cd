<?php
/**
 * LISTAR NOTÍCIAS (PÚBLICO SÓ PUBLICADAS OU AUTENTICADO)
 * GET /api/v1/noticias/listar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(false);

try {
    $db = getDatabaseConnection();
    $pag = getPaginationParams();
    $categoria = trim((string)($_GET['categoria'] ?? ''));

    $where = ['n.eliminado_em IS NULL'];
    $params = [];

    if ($user === null) {
        $where[] = "n.estado = 'publicado'";
    } else {
        requirePermission($user, 'noticias', 'visualizar');
    }

    if ($categoria !== '') {
        $where[] = 'n.categoria = :cat';
        $params[':cat'] = $categoria;
    }

    $whereSql = implode(' AND ', $where);
    $countStmt = $db->prepare("SELECT COUNT(*) FROM noticias n WHERE {$whereSql}");
    $countStmt->execute($params);
    $total = (int)$countStmt->fetchColumn();

    $stmt = $db->prepare(
        "SELECT n.id, n.slug, n.titulo, n.resumo, n.conteudo, n.categoria, n.imagem_capa_doc_id,
                d.uuid_publico AS imagem_uuid, d.url_externa_legada AS imagem_url_legada,
                n.direcao_origem_id, n.autor_nome, n.destaque, n.estado, n.data_publicacao,
                n.visualizacoes, n.criado_em
         FROM noticias n
         LEFT JOIN documentos d ON d.id = n.imagem_capa_doc_id AND d.eliminado_em IS NULL
         WHERE {$whereSql}
         ORDER BY COALESCE(n.data_publicacao, n.criado_em) DESC, n.id DESC
         LIMIT :lim OFFSET :off"
    );
    foreach ($params as $k => $v) {
        $stmt->bindValue($k, $v);
    }
    $stmt->bindValue(':lim', $pag['limit'], PDO::PARAM_INT);
    $stmt->bindValue(':off', $pag['offset'], PDO::PARAM_INT);
    $stmt->execute();

    $rows = array_map(static function (array $r): array {
        $r['imagem_url'] = !empty($r['imagem_uuid'])
            ? '/api/v1/documentos/download.php?uuid=' . urlencode((string)$r['imagem_uuid']) . '&inline=1'
            : ($r['imagem_url_legada'] ?? '');
        return $r;
    }, $stmt->fetchAll());

    sendJsonResponse(true, 'Notícias carregadas com sucesso.', $rows, 200, [
        'page' => $pag['page'], 'limit' => $pag['limit'], 'total' => $total,
    ]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar notícias.');
}
