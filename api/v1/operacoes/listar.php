<?php
/**
 * LISTAR AÇÕES E OPERAÇÕES SETORIAIS (FISCALIZAÇÃO, AGRICULTURA, AÇÃO SOCIAL, OBRAS, ENERGIA, AMBIENTE)
 * GET /api/v1/operacoes/listar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(false);

$direcaoId = isset($_GET['direcao_id']) && is_numeric($_GET['direcao_id']) && (int)$_GET['direcao_id'] > 0 ? (int)$_GET['direcao_id'] : null;
$tipo = trim((string)($_GET['tipo_operacao'] ?? ''));
$estado = trim((string)($_GET['estado'] ?? ''));

$tiposValidos = ['fiscalizacao', 'apoio_agricola', 'atividade_social', 'projeto_obra', 'manutencao_energia_agua', 'acao_ambiental', 'inspecao', 'outra'];

try {
    $db = getDatabaseConnection();
    $pag = getPaginationParams(30, 100);
    $where = ['o.eliminado_em IS NULL'];
    $params = [];

    if ($user === null) {
        $where[] = "o.visibilidade = 'publico'";
    } else {
        requirePermission($user, 'direcoes', 'visualizar');
        if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao') {
            if ($user['direcao_id'] === null) {
                $where[] = '1 = 0';
            } else {
                $where[] = 'o.direcao_id = :sc_dir';
                $params[':sc_dir'] = (int)$user['direcao_id'];
            }
        }
    }

    if ($direcaoId !== null) {
        $where[] = 'o.direcao_id = :dir';
        $params[':dir'] = $direcaoId;
    }
    if ($tipo !== '' && in_array($tipo, $tiposValidos, true)) {
        $where[] = 'o.tipo_operacao = :tipo';
        $params[':tipo'] = $tipo;
    }
    if ($estado !== '' && in_array($estado, ['agendada', 'em_curso', 'concluida', 'cancelada'], true)) {
        $where[] = 'o.estado = :est';
        $params[':est'] = $estado;
    }

    $whereSql = implode(' AND ', $where);
    $countStmt = $db->prepare("SELECT COUNT(*) FROM acoes_operacoes_setoriais o WHERE {$whereSql}");
    $countStmt->execute($params);
    $total = (int)$countStmt->fetchColumn();

    $stmt = $db->prepare(
        "SELECT o.*, d.nome AS direcao_nome, d.codigo AS direcao_codigo, dt.nome AS distrito_nome, b.nome AS bairro_nome
         FROM acoes_operacoes_setoriais o
         LEFT JOIN direcoes d ON d.id = o.direcao_id
         LEFT JOIN distritos dt ON dt.id = o.distrito_id
         LEFT JOIN bairros b ON b.id = o.bairro_id
         WHERE {$whereSql}
         ORDER BY o.id DESC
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
        $r['progresso_pct'] = (int)$r['progresso_pct'];
        $r['programa_id'] = $r['programa_id'] !== null ? (int)$r['programa_id'] : null;
    }
    unset($r);

    sendJsonResponse(true, 'Operações setoriais carregadas.', $rows, 200, [
        'page' => $pag['page'],
        'limit' => $pag['limit'],
        'total' => $total,
    ]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar operações setoriais.');
}
