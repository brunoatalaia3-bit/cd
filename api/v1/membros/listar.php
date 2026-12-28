<?php
/**
 * LISTAR MEMBROS DO GOVERNO / ÓRGÃO DE DIREÇÃO EXECUTIVA MUNICIPAL
 * GET /api/v1/membros/listar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(false);
$verTodos = ($user !== null && hasPermission($user, 'configuracoes', 'visualizar'));

try {
    $db = getDatabaseConnection();
    $where = ['m.eliminado_em IS NULL'];
    if (!$verTodos) {
        $where[] = 'm.ativo = 1';
    }
    $whereSql = implode(' AND ', $where);

    $stmt = $db->prepare(
        "SELECT m.id, m.codigo_legado, m.nome, m.cargo, m.categoria_cargo,
                m.biografia, m.email, m.telefone, m.direcao_id, m.foto_doc_id,
                m.ordem, m.ativo, m.atualizado_em,
                d.nome AS direcao_nome,
                doc.uuid_publico AS foto_uuid, doc.url_externa_legada AS foto_url_legada
         FROM membros_governo m
         LEFT JOIN direcoes d ON d.id = m.direcao_id
         LEFT JOIN documentos doc ON doc.id = m.foto_doc_id AND doc.eliminado_em IS NULL
         WHERE {$whereSql}
         ORDER BY m.ordem ASC, m.id ASC"
    );
    $stmt->execute();
    $rows = array_map(static function (array $r): array {
        $r['id'] = (int)$r['id'];
        $r['direcao_id'] = $r['direcao_id'] !== null ? (int)$r['direcao_id'] : null;
        $r['foto_doc_id'] = $r['foto_doc_id'] !== null ? (int)$r['foto_doc_id'] : null;
        $r['ordem'] = (int)$r['ordem'];
        $r['ativo'] = (int)$r['ativo'] === 1;
        $r['foto_url'] = !empty($r['foto_uuid'])
            ? ('/api/v1/documentos/download.php?uuid=' . urlencode($r['foto_uuid']) . '&inline=1')
            : ($r['foto_url_legada'] ?? '');
        unset($r['foto_uuid'], $r['foto_url_legada']);
        return $r;
    }, $stmt->fetchAll());

    sendJsonResponse(true, 'Membros do governo municipal carregados.', $rows, 200, ['total' => count($rows)]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar membros do governo municipal.');
}
