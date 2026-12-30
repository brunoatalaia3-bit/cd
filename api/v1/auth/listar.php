<?php
/**
 * LISTAR UTILIZADORES (NUNCA EXPÕE senha_hash)
 * GET /api/v1/auth/listar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(true);
requirePermission($user, 'utilizadores', 'visualizar');

try {
    $db = getDatabaseConnection();
    $pag = getPaginationParams();
    $search = trim((string)($_GET['search'] ?? $_GET['q'] ?? ''));
    $estado = trim((string)($_GET['estado'] ?? ''));

    $where = ['u.eliminado_em IS NULL'];
    $params = [];

    if (!isMunicipalWideUser($user)) {
        if ($user['ambito'] === 'direcao' && $user['direcao_id'] !== null) {
            $where[] = 'u.direcao_id = :esc_dir';
            $params[':esc_dir'] = $user['direcao_id'];
        } else {
            $where[] = 'u.id = :esc_self';
            $params[':esc_self'] = $user['id'];
        }
    }

    if ($estado !== '' && in_array($estado, ['pendente', 'ativo', 'suspenso', 'inativo'], true)) {
        $where[] = 'u.estado = :estado';
        $params[':estado'] = $estado;
    }

    if ($search !== '') {
        $like = '%' . $search . '%';
        $where[] = '(u.nome_completo LIKE :q1 OR u.email LIKE :q2 OR u.cargo LIKE :q3)';
        $params[':q1'] = $like;
        $params[':q2'] = $like;
        $params[':q3'] = $like;
    }

    $whereSql = implode(' AND ', $where);

    $countStmt = $db->prepare("SELECT COUNT(*) FROM utilizadores u WHERE {$whereSql}");
    $countStmt->execute($params);
    $total = (int)$countStmt->fetchColumn();

    $sql = "SELECT
                u.id, u.nome_completo AS nome, u.nome_utilizador, u.email, u.telefone, u.cargo,
                u.foto_doc_id, u.ambito, u.direcao_id, u.departamento_id, u.instituicao_id,
                u.estado, u.must_change_password, u.ultimo_acesso_em, u.criado_em,
                p.codigo AS perfil, p.nome AS perfil_nome,
                ica.instituicao_id AS coordenador_instituicao_ativa_id,
                df.uuid_publico AS foto_uuid, df.url_externa_legada AS foto_legada
            FROM utilizadores u
            JOIN perfis_acesso p ON p.id = u.perfil_id
            LEFT JOIN instituicao_coordenador_ativo ica ON ica.utilizador_id = u.id
            LEFT JOIN documentos df ON df.id = u.foto_doc_id AND df.eliminado_em IS NULL
            WHERE {$whereSql}
            ORDER BY u.id DESC
            LIMIT :lim OFFSET :off";

    $stmt = $db->prepare($sql);
    foreach ($params as $k => $v) {
        $stmt->bindValue($k, $v);
    }
    $stmt->bindValue(':lim', $pag['limit'], PDO::PARAM_INT);
    $stmt->bindValue(':off', $pag['offset'], PDO::PARAM_INT);
    $stmt->execute();

    $rows = array_map(static function (array $r): array {
        $r['foto_doc_id'] = $r['foto_doc_id'] !== null ? (int)$r['foto_doc_id'] : null;
        $r['foto_url'] = !empty($r['foto_uuid'])
            ? ('/api/v1/documentos/download.php?uuid=' . urlencode($r['foto_uuid']) . '&inline=1')
            : ($r['foto_legada'] ?? '');
        unset($r['foto_uuid'], $r['foto_legada']);
        return $r;
    }, $stmt->fetchAll());

    sendJsonResponse(true, 'Utilizadores carregados com sucesso.', $rows, 200, [
        'page'  => $pag['page'],
        'limit' => $pag['limit'],
        'total' => $total,
    ]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar utilizadores.');
}
