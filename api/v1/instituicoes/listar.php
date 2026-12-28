<?php
/**
 * LISTAR INSTITUIÇÕES MUNICIPAIS (PÚBLICO SÓ PUBLICADAS OU AUTENTICADO POR ÂMBITO)
 * GET /api/v1/instituicoes/listar.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$user = authenticateRequest(false);

try {
    $db = getDatabaseConnection();
    $pag = getPaginationParams();
    $categoria = trim((string)($_GET['categoria'] ?? ''));
    $direcaoId = isset($_GET['direcao_id']) && $_GET['direcao_id'] !== '' ? (int)$_GET['direcao_id'] : null;
    $search = trim((string)($_GET['search'] ?? $_GET['q'] ?? ''));

    $where = ['i.eliminado_em IS NULL'];
    $params = [];

    if ($user === null) {
        $where[] = "i.visibilidade = 'publico' AND i.estado_aprovacao = 'publicada' AND i.ativo = 1";
    } else {
        requirePermission($user, 'instituicoes', 'visualizar');
        if (!isMunicipalWideUser($user)) {
            if ($user['ambito'] === 'direcao' && $user['direcao_id'] !== null) {
                $where[] = 'i.direcao_id = :esc_dir';
                $params[':esc_dir'] = $user['direcao_id'];
            } elseif ($user['perfil_codigo'] === 'coordenador_instituicao' || $user['ambito'] === 'instituicao') {
                $activeInst = $user['coordenador_instituicao_ativa_id'] ?? $user['instituicao_id'];
                $where[] = 'i.id = :esc_inst';
                $params[':esc_inst'] = (int)$activeInst;
            }
        }
    }

    if ($categoria !== '') {
        $where[] = 'c.codigo = :cat';
        $params[':cat'] = $categoria;
    }
    if ($direcaoId !== null && $direcaoId > 0) {
        $where[] = 'i.direcao_id = :dir_filter';
        $params[':dir_filter'] = $direcaoId;
    }
    if ($search !== '') {
        $like = '%' . $search . '%';
        $where[] = '(i.nome LIKE :q1 OR i.sigla LIKE :q2 OR dt.nome LIKE :q3)';
        $params[':q1'] = $like;
        $params[':q2'] = $like;
        $params[':q3'] = $like;
    }

    $whereSql = implode(' AND ', $where);
    $countStmt = $db->prepare(
        "SELECT COUNT(*) FROM instituicoes i
         JOIN categorias_instituicao c ON c.id = i.categoria_id
         JOIN distritos dt ON dt.id = i.distrito_id
         WHERE {$whereSql}"
    );
    $countStmt->execute($params);
    $total = (int)$countStmt->fetchColumn();

    $sql = "SELECT
                i.id, i.codigo_oficial, i.nome, i.sigla, i.tipo_gestao,
                i.categoria_id, c.codigo AS categoria_codigo, c.nome AS categoria_nome,
                i.direcao_id, d.nome AS direcao_nome,
                i.distrito_id, dt.nome AS distrito_nome,
                i.bairro_id, b.nome AS bairro_nome,
                i.endereco, i.telefone, i.email, i.horario_funcionamento,
                i.nivel_ensino_ou_especialidade, i.area_setorial,
                i.descricao, i.observacoes,
                i.director_nome, i.director_cargo,
                i.foto_fachada_doc_id, i.foto_director_doc_id,
                df.uuid_publico AS foto_fachada_uuid, df.url_externa_legada AS foto_fachada_legada,
                dd.uuid_publico AS foto_director_uuid, dd.url_externa_legada AS foto_director_legada,
                i.estado_operacional, i.estado_aprovacao, i.visibilidade, i.ativo,
                ica.utilizador_id AS coordenador_ativo_id,
                u.nome_completo AS coordenador_ativo_nome,
                ide.nivel_ensino AS edu_nivel_ensino, ide.total_salas AS edu_total_salas,
                ide.total_turmas AS edu_total_turmas, ide.total_alunos AS edu_total_alunos,
                ide.total_professores AS edu_total_professores, ide.turnos AS edu_turnos,
                ide.ano_letivo AS edu_ano_letivo, ide.taxa_aprovacao_pct AS edu_taxa_aprovacao_pct,
                ids.tipologia_saude AS sau_tipologia_saude, ids.atendimento_24h AS sau_atendimento_24h,
                ids.tem_maternidade AS sau_tem_maternidade, ids.tem_laboratorio AS sau_tem_laboratorio,
                ids.tem_urgencia AS sau_tem_urgencia, ids.total_camas AS sau_total_camas,
                ids.total_medicos AS sau_total_medicos, ids.total_enfermeiros AS sau_total_enfermeiros,
                ids.capacidade_diaria AS sau_capacidade_diaria
            FROM instituicoes i
            JOIN categorias_instituicao c ON c.id = i.categoria_id
            JOIN direcoes d ON d.id = i.direcao_id
            JOIN distritos dt ON dt.id = i.distrito_id
            LEFT JOIN bairros b ON b.id = i.bairro_id
            LEFT JOIN documentos df ON df.id = i.foto_fachada_doc_id AND df.eliminado_em IS NULL
            LEFT JOIN documentos dd ON dd.id = i.foto_director_doc_id AND dd.eliminado_em IS NULL
            LEFT JOIN instituicao_coordenador_ativo ica ON ica.instituicao_id = i.id
            LEFT JOIN utilizadores u ON u.id = ica.utilizador_id
            LEFT JOIN instituicao_detalhes_educacao ide ON ide.instituicao_id = i.id
            LEFT JOIN instituicao_detalhes_saude ids ON ids.instituicao_id = i.id
            WHERE {$whereSql}
            ORDER BY i.nome ASC
            LIMIT :lim OFFSET :off";

    $stmt = $db->prepare($sql);
    foreach ($params as $k => $v) {
        $stmt->bindValue($k, $v);
    }
    $stmt->bindValue(':lim', $pag['limit'], PDO::PARAM_INT);
    $stmt->bindValue(':off', $pag['offset'], PDO::PARAM_INT);
    $stmt->execute();

    $rows = array_map(static function (array $r): array {
        $r['id'] = (string)$r['id'];
        $r['categoria_id'] = (int)$r['categoria_id'];
        $r['direcao_id'] = (int)$r['direcao_id'];
        $r['distrito_id'] = (int)$r['distrito_id'];
        $r['bairro_id'] = $r['bairro_id'] !== null ? (int)$r['bairro_id'] : null;
        $r['coordenador_ativo_id'] = $r['coordenador_ativo_id'] !== null ? (int)$r['coordenador_ativo_id'] : null;
        $r['foto_fachada_doc_id'] = $r['foto_fachada_doc_id'] !== null ? (int)$r['foto_fachada_doc_id'] : null;
        $r['foto_director_doc_id'] = $r['foto_director_doc_id'] !== null ? (int)$r['foto_director_doc_id'] : null;
        $r['foto_url'] = !empty($r['foto_fachada_uuid'])
            ? ('/api/v1/documentos/download.php?uuid=' . urlencode($r['foto_fachada_uuid']) . '&inline=1')
            : ($r['foto_fachada_legada'] ?? '');
        $r['foto_director_url'] = !empty($r['foto_director_uuid'])
            ? ('/api/v1/documentos/download.php?uuid=' . urlencode($r['foto_director_uuid']) . '&inline=1')
            : ($r['foto_director_legada'] ?? '');
        $r['ativo'] = (int)$r['ativo'] === 1;

        if ($r['edu_nivel_ensino'] !== null || $r['edu_total_salas'] !== null || $r['edu_total_alunos'] !== null) {
            $r['detalhes_educacao'] = [
                'nivel_ensino'       => $r['edu_nivel_ensino'],
                'total_salas'        => (int)($r['edu_total_salas'] ?? 0),
                'total_turmas'       => (int)($r['edu_total_turmas'] ?? 0),
                'total_alunos'       => (int)($r['edu_total_alunos'] ?? 0),
                'total_professores'  => (int)($r['edu_total_professores'] ?? 0),
                'turnos'             => $r['edu_turnos'],
                'ano_letivo'         => $r['edu_ano_letivo'],
                'taxa_aprovacao_pct' => $r['edu_taxa_aprovacao_pct'] !== null ? (float)$r['edu_taxa_aprovacao_pct'] : null,
            ];
        }
        if ($r['sau_tipologia_saude'] !== null || $r['sau_total_camas'] !== null || $r['sau_total_medicos'] !== null) {
            $r['detalhes_saude'] = [
                'tipologia_saude'   => $r['sau_tipologia_saude'],
                'atendimento_24h'   => (int)($r['sau_atendimento_24h'] ?? 0) === 1,
                'tem_maternidade'   => (int)($r['sau_tem_maternidade'] ?? 0) === 1,
                'tem_laboratorio'   => (int)($r['sau_tem_laboratorio'] ?? 0) === 1,
                'tem_urgencia'      => (int)($r['sau_tem_urgencia'] ?? 0) === 1,
                'total_camas'       => (int)($r['sau_total_camas'] ?? 0),
                'total_medicos'     => (int)($r['sau_total_medicos'] ?? 0),
                'total_enfermeiros' => (int)($r['sau_total_enfermeiros'] ?? 0),
                'capacidade_diaria' => (int)($r['sau_capacidade_diaria'] ?? 0),
            ];
        }

        foreach ([
            'foto_fachada_uuid', 'foto_fachada_legada', 'foto_director_uuid', 'foto_director_legada',
            'edu_nivel_ensino', 'edu_total_salas', 'edu_total_turmas', 'edu_total_alunos',
            'edu_total_professores', 'edu_turnos', 'edu_ano_letivo', 'edu_taxa_aprovacao_pct',
            'sau_tipologia_saude', 'sau_atendimento_24h', 'sau_tem_maternidade', 'sau_tem_laboratorio',
            'sau_tem_urgencia', 'sau_total_camas', 'sau_total_medicos', 'sau_total_enfermeiros', 'sau_capacidade_diaria'
        ] as $tmpKey) {
            unset($r[$tmpKey]);
        }

        return $r;
    }, $stmt->fetchAll());

    sendJsonResponse(true, 'Instituições carregadas com sucesso.', $rows, 200, [
        'page'  => $pag['page'],
        'limit' => $pag['limit'],
        'total' => $total,
    ]);
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao listar instituições.');
}
