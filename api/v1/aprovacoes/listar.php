<?php
/**
 * LISTAR PEDIDOS DO FLUXO DE APROVAÇÕES
 * GET /api/v1/aprovacoes/listar.php
 * Filtros: estado, entidade_tipo, direcao_id, limit
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(true);

// Qualquer utilizador autenticado com permissão de aprovação ou visualização institucional/portal pode consultar a fila
$canAny = isMunicipalWideUser($user)
    || hasPermission($user, 'noticias', 'aprovar')
    || hasPermission($user, 'eventos', 'aprovar')
    || hasPermission($user, 'galeria', 'aprovar')
    || hasPermission($user, 'instituicoes', 'aprovar')
    || hasPermission($user, 'noticias', 'visualizar')
    || hasPermission($user, 'instituicoes', 'visualizar');

if (!$canAny) {
    sendJsonResponse(false, 'Sem permissão para consultar o fluxo de aprovações.', null, 403);
}

$estado = isset($_GET['estado']) ? trim((string)$_GET['estado']) : '';
$entidadeTipo = isset($_GET['entidade_tipo']) ? trim((string)$_GET['entidade_tipo']) : '';
$limit = isset($_GET['limit']) && is_numeric($_GET['limit']) ? min(200, max(1, (int)$_GET['limit'])) : 100;

$validEstados = ['pendente', 'aprovado', 'devolvido', 'rejeitado'];
$validTipos = ['noticia', 'evento', 'galeria_item', 'instituicao', 'protocolo_entidade', 'aviso_setorial'];

try {
    $db = getDatabaseConnection();
    $where = [];
    $params = [];

    if ($estado !== '' && in_array($estado, $validEstados, true)) {
        $where[] = 'fa.estado = :est';
        $params[':est'] = $estado;
    }

    if ($entidadeTipo !== '' && in_array($entidadeTipo, $validTipos, true)) {
        $where[] = 'fa.entidade_tipo = :etipo';
        $params[':etipo'] = $entidadeTipo;
    }

    if (!isMunicipalWideUser($user)) {
        if (($user['ambito'] ?? '') === 'direcao' && $user['direcao_id'] !== null) {
            $where[] = 'fa.direcao_origem_id = :sc_dir';
            $params[':sc_dir'] = (int)$user['direcao_id'];
        } else {
            $where[] = 'fa.submetido_por_id = :sc_usr';
            $params[':sc_usr'] = (int)$user['id'];
        }
    }

    $whereSql = !empty($where) ? 'WHERE ' . implode(' AND ', $where) : '';

    $stmt = $db->prepare(
        "SELECT
            fa.id,
            fa.entidade_tipo,
            fa.entidade_id,
            fa.estado,
            fa.submetido_por_id,
            fa.direcao_origem_id,
            fa.revisado_por_id,
            fa.nota_revisao,
            fa.comunicado_id,
            fa.submetido_em,
            fa.revisado_em,
            u.nome_completo AS submetido_por_nome,
            u.email AS submetido_por_email,
            u.cargo AS submetido_por_cargo,
            ur.nome_completo AS revisado_por_nome,
            ur.email AS revisado_por_email,
            d.nome AS direcao_nome,
            d.codigo AS direcao_codigo,
            COALESCE(
                CASE fa.entidade_tipo
                    WHEN 'noticia' THEN (SELECT n.titulo FROM noticias n WHERE n.id = fa.entidade_id LIMIT 1)
                    WHEN 'evento' THEN (SELECT e.titulo FROM eventos e WHERE e.id = fa.entidade_id LIMIT 1)
                    WHEN 'galeria_item' THEN (SELECT g.titulo FROM galeria_itens g WHERE g.id = fa.entidade_id LIMIT 1)
                    WHEN 'instituicao' THEN (SELECT i.nome FROM instituicoes i WHERE i.id = fa.entidade_id LIMIT 1)
                    WHEN 'aviso_setorial' THEN (SELECT a.titulo FROM avisos_setoriais a WHERE a.id = fa.entidade_id LIMIT 1)
                    WHEN 'protocolo_entidade' THEN (SELECT p.assunto FROM protocolos p WHERE p.id = fa.entidade_id LIMIT 1)
                END,
                CONCAT(fa.entidade_tipo, ' #', fa.entidade_id)
            ) AS entidade_titulo,
            COALESCE(
                CASE fa.entidade_tipo
                    WHEN 'noticia' THEN (SELECT n.resumo FROM noticias n WHERE n.id = fa.entidade_id LIMIT 1)
                    WHEN 'evento' THEN (SELECT e.descricao FROM eventos e WHERE e.id = fa.entidade_id LIMIT 1)
                    WHEN 'instituicao' THEN (SELECT i.descricao FROM instituicoes i WHERE i.id = fa.entidade_id LIMIT 1)
                    WHEN 'aviso_setorial' THEN (SELECT a.conteudo FROM avisos_setoriais a WHERE a.id = fa.entidade_id LIMIT 1)
                    WHEN 'protocolo_entidade' THEN (SELECT p.descricao FROM protocolos p WHERE p.id = fa.entidade_id LIMIT 1)
                END,
                ''
            ) AS entidade_resumo
         FROM fluxo_aprovacoes fa
         LEFT JOIN utilizadores u ON u.id = fa.submetido_por_id
         LEFT JOIN utilizadores ur ON ur.id = fa.revisado_por_id
         LEFT JOIN direcoes d ON d.id = fa.direcao_origem_id
         {$whereSql}
         ORDER BY
            CASE WHEN fa.estado = 'pendente' THEN 0 ELSE 1 END,
            fa.submetido_em DESC,
            fa.id DESC
         LIMIT {$limit}"
    );
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    sendJsonResponse(true, 'Fluxo de aprovações carregado.', $rows, 200, ['total' => count($rows)]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar fluxo de aprovações.');
}
