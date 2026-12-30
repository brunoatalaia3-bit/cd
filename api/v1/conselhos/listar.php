<?php
/**
 * LISTAR CONSELHOS MUNICIPAIS E OCORRÊNCIAS (CMAC, CACC, CMPC)
 * GET /api/v1/conselhos/listar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(true);
requirePermission($user, 'protocolos', 'visualizar');

$conselhoId = isset($_GET['conselho_id']) && is_numeric($_GET['conselho_id']) && (int)$_GET['conselho_id'] > 0 ? (int)$_GET['conselho_id'] : null;
$estado = trim((string)($_GET['estado'] ?? ''));

try {
    $db = getDatabaseConnection();
    $conselhos = $db->query('SELECT id, codigo, nome, sigla, descricao, direcao_tutela_id, ativo FROM conselhos_municipais WHERE ativo = 1 ORDER BY nome ASC')->fetchAll();

    $where = ['co.eliminado_em IS NULL'];
    $params = [];

    if (!isMunicipalWideUser($user) && ($user['ambito'] ?? '') === 'direcao' && $user['direcao_id'] !== null) {
        $where[] = 'co.direcao_tutela_id = :sc_dir';
        $params[':sc_dir'] = (int)$user['direcao_id'];
    }
    if ($conselhoId !== null) {
        $where[] = 'co.conselho_id = :cid';
        $params[':cid'] = $conselhoId;
    }
    if ($estado !== '' && in_array($estado, ['auscultado_conselho', 'deliberado', 'encaminhado_tutela', 'em_intervencao', 'resolvido'], true)) {
        $where[] = 'co.estado = :est';
        $params[':est'] = $estado;
    }

    $whereSql = implode(' AND ', $where);
    $stmt = $db->prepare(
        "SELECT co.*, cm.codigo AS conselho_codigo, cm.nome AS conselho_nome, cm.sigla AS conselho_sigla,
                d.nome AS direcao_tutela_nome, dt.nome AS distrito_nome, b.nome AS bairro_nome
         FROM conselhos_ocorrencias co
         JOIN conselhos_municipais cm ON cm.id = co.conselho_id
         LEFT JOIN direcoes d ON d.id = co.direcao_tutela_id
         LEFT JOIN distritos dt ON dt.id = co.distrito_id
         LEFT JOIN bairros b ON b.id = co.bairro_id
         WHERE {$whereSql}
         ORDER BY co.id DESC
         LIMIT 200"
    );
    $stmt->execute($params);
    $ocorrencias = $stmt->fetchAll();

    sendJsonResponse(true, 'Conselhos e ocorrências carregados.', [
        'conselhos'   => $conselhos,
        'ocorrencias' => $ocorrencias,
    ], 200, ['total' => count($ocorrencias)]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar conselhos e ocorrências.');
}
