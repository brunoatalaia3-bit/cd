<?php
/**
 * ESTATÍSTICAS MUNICIPAIS EM TEMPO REAL
 * GET /api/v1/estatisticas.php
 * Devolve contadores agregados públicos; se autenticado, inclui métricas operacionais adicionais.
 */

require_once __DIR__ . '/auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(false);

try {
    $db = getDatabaseConnection();

    $totalProtocolos = (int)$db->query(
        'SELECT COUNT(*) FROM protocolos WHERE eliminado_em IS NULL'
    )->fetchColumn();

    $protocolosPendentes = (int)$db->query(
        "SELECT COUNT(*) FROM protocolos WHERE eliminado_em IS NULL AND estado IN ('recebido','em_analise','encaminhado','encaminhado_secretaria_geral')"
    )->fetchColumn();

    $totalNoticias = (int)$db->query(
        "SELECT COUNT(*) FROM noticias WHERE eliminado_em IS NULL AND estado = 'publicado'"
    )->fetchColumn();

    $totalEventos = (int)$db->query(
        "SELECT COUNT(*) FROM eventos WHERE eliminado_em IS NULL AND estado = 'publicado'"
    )->fetchColumn();

    $totalDirecoes = (int)$db->query(
        'SELECT COUNT(*) FROM direcoes WHERE ativo = 1 AND eliminado_em IS NULL'
    )->fetchColumn();

    $totalInstituicoes = (int)$db->query(
        "SELECT COUNT(*) FROM instituicoes WHERE eliminado_em IS NULL AND ativo = 1 AND estado_aprovacao IN ('aprovada','publicada') AND estado_operacional = 'operacional'"
    )->fetchColumn();

    $totalEscolas = (int)$db->query(
        "SELECT COUNT(*)
         FROM instituicoes i
         JOIN categorias_instituicao c ON c.id = i.categoria_id
         WHERE i.eliminado_em IS NULL AND i.ativo = 1 AND i.estado_aprovacao IN ('aprovada','publicada')
           AND i.estado_operacional = 'operacional'
           AND LOWER(c.codigo) IN ('escola','instituto','creche')"
    )->fetchColumn();

    $totalSaude = (int)$db->query(
        "SELECT COUNT(*)
         FROM instituicoes i
         JOIN categorias_instituicao c ON c.id = i.categoria_id
         WHERE i.eliminado_em IS NULL AND i.ativo = 1 AND i.estado_aprovacao IN ('aprovada','publicada')
           AND i.estado_operacional = 'operacional'
           AND LOWER(c.codigo) IN ('hospital','centro_saude','posto_saude','clinica')"
    )->fetchColumn();

    $totalCadastramentos = (int)$db->query(
        'SELECT COUNT(*) FROM cadastramentos_comerciais WHERE eliminado_em IS NULL'
    )->fetchColumn();

    $totalAgendamentos = (int)$db->query(
        "SELECT COUNT(*) FROM agendamentos WHERE estado IN ('pendente','confirmado')"
    )->fetchColumn();

    $payload = [
        'total_direcoes'       => $totalDirecoes,
        'total_protocolos'     => $totalProtocolos,
        'protocolos_pendentes' => $protocolosPendentes,
        'total_noticias'       => $totalNoticias,
        'total_eventos'        => $totalEventos,
        'total_instituicoes'   => $totalInstituicoes,
        'total_escolas'        => $totalEscolas,
        'total_saude'          => $totalSaude,
        'total_cadastramentos' => $totalCadastramentos,
        'total_agendamentos'   => $totalAgendamentos,
    ];

    if ($user !== null) {
        $payload['total_utilizadores'] = hasPermission($user, 'utilizadores', 'visualizar')
            ? (int)$db->query('SELECT COUNT(*) FROM utilizadores WHERE eliminado_em IS NULL')->fetchColumn()
            : null;
        $payload['contas_pendentes'] = hasPermission($user, 'utilizadores', 'visualizar')
            ? (int)$db->query("SELECT COUNT(*) FROM utilizadores WHERE eliminado_em IS NULL AND estado = 'pendente'")->fetchColumn()
            : null;
        $payload['total_documentos'] = hasPermission($user, 'documentos', 'visualizar')
            ? (int)$db->query("SELECT COUNT(*) FROM documentos WHERE eliminado_em IS NULL AND estado = 'ativo'")->fetchColumn()
            : null;
        if (hasPermission($user, 'comunicacoes', 'visualizar')) {
            $hasLeituras = tableExistsSafe($db, 'comunicado_leituras');
            $stmtMsg = $db->prepare(
                $hasLeituras
                    ? "SELECT COUNT(*) FROM comunicado_destinatarios cd
                       JOIN comunicados c ON c.id = cd.comunicado_id AND c.eliminado_em IS NULL
                       LEFT JOIN comunicado_leituras cl ON cl.comunicado_id = c.id AND cl.utilizador_id = :cl_uid
                       WHERE COALESCE(cl.estado_leitura, cd.estado_leitura) = 'nao_lido'
                         AND (cd.utilizador_id = :uid OR (cd.direcao_id = :dir AND :dir_chk > 0) OR cd.tipo_destino = 'todos')"
                    : "SELECT COUNT(*) FROM comunicado_destinatarios cd
                       JOIN comunicados c ON c.id = cd.comunicado_id AND c.eliminado_em IS NULL
                       WHERE cd.estado_leitura = 'nao_lido'
                         AND (cd.utilizador_id = :uid OR (cd.direcao_id = :dir AND :dir_chk > 0) OR cd.tipo_destino = 'todos')"
            );
            $msgParams = [
                ':uid'     => (int)$user['id'],
                ':dir'     => (int)($user['direcao_id'] ?? 0),
                ':dir_chk' => (int)($user['direcao_id'] ?? 0),
            ];
            if ($hasLeituras) {
                $msgParams[':cl_uid'] = (int)$user['id'];
            }
            $stmtMsg->execute($msgParams);
            $payload['mensagens_nao_lidas'] = (int)$stmtMsg->fetchColumn();
        } else {
            $payload['mensagens_nao_lidas'] = null;
        }
    }

    sendJsonResponse(true, 'Estatísticas municipais carregadas.', $payload, 200);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao carregar estatísticas municipais.');
}
