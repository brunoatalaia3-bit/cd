<?php
/**
 * LISTAR PERGUNTAS FREQUENTES (FAQ)
 * GET /api/v1/faqs/listar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(false);
$verTodas = ($user !== null && hasPermission($user, 'configuracoes', 'visualizar'));
$categoria = trim((string)($_GET['categoria'] ?? ''));

try {
    $db = getDatabaseConnection();
    $where = ['f.eliminado_em IS NULL'];
    $params = [];

    if (!$verTodas) {
        $where[] = "f.estado = 'publicado'";
    }
    if ($categoria !== '') {
        $where[] = 'f.categoria = :cat';
        $params[':cat'] = mb_substr($categoria, 0, 80);
    }

    $whereSql = implode(' AND ', $where);
    $stmt = $db->prepare(
        "SELECT f.id, f.pergunta, f.resposta, f.categoria, f.direcao_id, f.estado, f.ordem, f.atualizado_em
         FROM faqs f
         WHERE {$whereSql}
         ORDER BY f.ordem ASC, f.id ASC"
    );
    $stmt->execute($params);
    $rows = array_map(static function (array $r): array {
        $r['id'] = (int)$r['id'];
        $r['direcao_id'] = $r['direcao_id'] !== null ? (int)$r['direcao_id'] : null;
        $r['ordem'] = (int)$r['ordem'];
        return $r;
    }, $stmt->fetchAll());

    sendJsonResponse(true, 'FAQs carregadas.', $rows, 200, ['total' => count($rows)]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar FAQs.');
}
