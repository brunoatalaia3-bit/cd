<?php
/**
 * LISTAR COMUNICADOS / SMS INTERNAS (FILTRADO POR ÂMBITO E DESTINATÁRIO)
 * GET /api/v1/comunicados/listar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(true);
requirePermission($user, 'comunicacoes', 'visualizar');

try {
    $db = getDatabaseConnection();
    $pag = getPaginationParams();

    $activeInst = (int)($user['coordenador_instituicao_ativa_id'] ?? $user['instituicao_id'] ?? 0);
    $dirId = (int)($user['direcao_id'] ?? 0);

    if (isMunicipalWideUser($user)) {
        $whereSql = 'c.eliminado_em IS NULL';
        $params = [];
    } else {
        $whereSql = "c.eliminado_em IS NULL AND (
            c.remetente_utilizador_id = :self1
            OR EXISTS (
                SELECT 1 FROM comunicado_destinatarios cd
                WHERE cd.comunicado_id = c.id AND (
                    cd.tipo_destino = 'todos'
                    OR cd.utilizador_id = :self2
                    OR (cd.direcao_id = :dir AND :dir_chk > 0)
                    OR (cd.instituicao_id = :inst AND :inst_chk > 0)
                )
            )
        )";
        $params = [
            ':self1'    => $user['id'],
            ':self2'    => $user['id'],
            ':dir'      => $dirId,
            ':dir_chk'  => $dirId,
            ':inst'     => $activeInst,
            ':inst_chk' => $activeInst,
        ];
    }

    $countStmt = $db->prepare("SELECT COUNT(*) FROM comunicados c WHERE {$whereSql}");
    $countStmt->execute($params);
    $total = (int)$countStmt->fetchColumn();

    $useLeituras = tableExistsSafe($db, 'comunicado_leituras');
    $estadoExpr = $useLeituras
        ? "COALESCE(
            (SELECT cl.estado_leitura FROM comunicado_leituras cl WHERE cl.comunicado_id = c.id AND cl.utilizador_id = :me_cl_uid LIMIT 1),
            (
                SELECT cd_self2.estado_leitura
                FROM comunicado_destinatarios cd_self2
                WHERE cd_self2.comunicado_id = c.id AND (
                    cd_self2.utilizador_id = :me_uid2
                    OR (cd_self2.instituicao_id = :me_inst2 AND :me_inst_chk2 > 0)
                    OR (cd_self2.direcao_id = :me_dir2 AND :me_dir_chk2 > 0)
                    OR cd_self2.tipo_destino = 'todos'
                )
                ORDER BY CASE
                    WHEN cd_self2.utilizador_id = :me_uid_ord2 THEN 1
                    WHEN cd_self2.instituicao_id = :me_inst_ord2 AND :me_inst_ord_chk2 > 0 THEN 2
                    WHEN cd_self2.direcao_id = :me_dir_ord2 AND :me_dir_ord_chk2 > 0 THEN 3
                    ELSE 4
                END, cd_self2.id ASC
                LIMIT 1
            )
        )"
        : "(
            SELECT cd_self2.estado_leitura
            FROM comunicado_destinatarios cd_self2
            WHERE cd_self2.comunicado_id = c.id AND (
                cd_self2.utilizador_id = :me_uid2
                OR (cd_self2.instituicao_id = :me_inst2 AND :me_inst_chk2 > 0)
                OR (cd_self2.direcao_id = :me_dir2 AND :me_dir_chk2 > 0)
                OR cd_self2.tipo_destino = 'todos'
            )
            ORDER BY CASE
                WHEN cd_self2.utilizador_id = :me_uid_ord2 THEN 1
                WHEN cd_self2.instituicao_id = :me_inst_ord2 AND :me_inst_ord_chk2 > 0 THEN 2
                WHEN cd_self2.direcao_id = :me_dir_ord2 AND :me_dir_ord_chk2 > 0 THEN 3
                ELSE 4
            END, cd_self2.id ASC
            LIMIT 1
        )";

    $sql = "SELECT
                c.id, c.assunto, c.mensagem, c.canal, c.tipo_comunicado,
                c.prioridade, c.estado, c.remetente_utilizador_id,
                c.remetente_direcao_id, c.remetente_instituicao_id,
                c.protocolo_relacionado_id, c.comunicado_pai_id, c.criado_em,
                u.nome_completo AS remetente_nome,
                (
                    SELECT cd_self.id
                    FROM comunicado_destinatarios cd_self
                    WHERE cd_self.comunicado_id = c.id AND (
                        cd_self.utilizador_id = :me_uid1
                        OR (cd_self.instituicao_id = :me_inst1 AND :me_inst_chk1 > 0)
                        OR (cd_self.direcao_id = :me_dir1 AND :me_dir_chk1 > 0)
                        OR cd_self.tipo_destino = 'todos'
                    )
                    ORDER BY CASE
                        WHEN cd_self.utilizador_id = :me_uid_ord THEN 1
                        WHEN cd_self.instituicao_id = :me_inst_ord AND :me_inst_ord_chk > 0 THEN 2
                        WHEN cd_self.direcao_id = :me_dir_ord AND :me_dir_ord_chk > 0 THEN 3
                        ELSE 4
                    END, cd_self.id ASC
                    LIMIT 1
                ) AS meu_destinatario_id,
                {$estadoExpr} AS meu_estado_leitura
            FROM comunicados c
            LEFT JOIN utilizadores u ON u.id = c.remetente_utilizador_id
            WHERE {$whereSql}
            ORDER BY c.id DESC
            LIMIT :lim OFFSET :off";

    $stmt = $db->prepare($sql);
    $allParams = array_merge($params, [
        ':me_uid1' => $user['id'],
        ':me_inst1' => $activeInst,
        ':me_inst_chk1' => $activeInst,
        ':me_dir1' => $dirId,
        ':me_dir_chk1' => $dirId,
        ':me_uid_ord' => $user['id'],
        ':me_inst_ord' => $activeInst,
        ':me_inst_ord_chk' => $activeInst,
        ':me_dir_ord' => $dirId,
        ':me_dir_ord_chk' => $dirId,
        ':me_uid2' => $user['id'],
        ':me_inst2' => $activeInst,
        ':me_inst_chk2' => $activeInst,
        ':me_dir2' => $dirId,
        ':me_dir_chk2' => $dirId,
        ':me_uid_ord2' => $user['id'],
        ':me_inst_ord2' => $activeInst,
        ':me_inst_ord_chk2' => $activeInst,
        ':me_dir_ord2' => $dirId,
        ':me_dir_ord_chk2' => $dirId,
    ]);
    if ($useLeituras) {
        $allParams[':me_cl_uid'] = $user['id'];
    }
    foreach ($allParams as $k => $v) {
        $stmt->bindValue($k, $v);
    }
    $stmt->bindValue(':lim', $pag['limit'], PDO::PARAM_INT);
    $stmt->bindValue(':off', $pag['offset'], PDO::PARAM_INT);
    $stmt->execute();

    sendJsonResponse(true, 'Comunicados carregados com sucesso.', $stmt->fetchAll(), 200, [
        'page' => $pag['page'], 'limit' => $pag['limit'], 'total' => $total,
    ]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar comunicados.');
}
