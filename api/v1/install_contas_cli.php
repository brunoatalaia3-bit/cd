<?php
/**
 * INSTALADOR SEGURO E IDEMPOTENTE DAS CONTAS ADMINISTRATIVAS INICIAIS (APENAS CLI)
 *
 * Uso (Terminal cPanel / SSH na AngoWeb):
 *   php api/v1/install_contas_cli.php --dry-run
 *   php api/v1/install_contas_cli.php
 *   php api/v1/install_contas_cli.php --skip-coordinators
 *   php api/v1/install_contas_cli.php --only-emails=admin.geral@cacuaco.gov.ao,secretariageral@cacuaco.gov.ao
 *
 * Regras de segurança:
 * - Recusa execução via HTTP (somente CLI).
 * - Lê as credenciais iniciais do ficheiro privado api/v1/contas_iniciais.local.php
 *   (ignorado no Git e bloqueado pelo .htaccess).
 * - Armazena exclusivamente hashes criados com password_hash(..., PASSWORD_DEFAULT).
 * - Marca TODAS as contas iniciais com must_change_password = 1 (troca obrigatória no 1.º acesso).
 * - Nunca cria escolas ou hospitais fictícios nem coordenadores órfãos: entradas de
 *   coordenador_instituicao sem instituição real em `instituicoes` são ignoradas.
 * - 100% idempotente: nunca duplica contas já existentes (verifica por e-mail em minúsculas).
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Este script só pode ser executado via linha de comando (CLI).');
}

require_once __DIR__ . '/db.php';

$args = $argv ?? [];
$dryRun = in_array('--dry-run', $args, true);
$skipCoordinators = in_array('--skip-coordinators', $args, true);
$onlyEmails = null;
foreach ($args as $arg) {
    if (strpos($arg, '--only-emails=') === 0) {
        $rawList = substr($arg, strlen('--only-emails='));
        $parsed = array_filter(array_map(static fn(string $e): string => strtolower(trim($e)), explode(',', $rawList)));
        if (!empty($parsed)) {
            $onlyEmails = array_flip($parsed);
        }
    }
}

$manifestPath = __DIR__ . '/contas_iniciais.local.php';
if (!is_file($manifestPath)) {
    fwrite(STDERR, "Ficheiro privado api/v1/contas_iniciais.local.php não encontrado.\n");
    fwrite(STDERR, "Copie api/v1/contas_iniciais.local.php.example para api/v1/contas_iniciais.local.php e preencha as senhas iniciais.\n");
    exit(1);
}

$contas = require $manifestPath;
if (!is_array($contas) || empty($contas)) {
    fwrite(STDERR, "Manifesto de contas inválido ou vazio.\n");
    exit(1);
}

try {
    $db = getDatabaseConnection();

    $perfisRows = $db->query('SELECT id, codigo, ambito_padrao FROM perfis_acesso WHERE ativo = 1')->fetchAll();
    $perfisMap = [];
    foreach ($perfisRows as $p) {
        $perfisMap[strtolower((string)$p['codigo'])] = [
            'id' => (int)$p['id'],
            'ambito_padrao' => (string)$p['ambito_padrao'],
        ];
    }

    $dirRows = $db->query('SELECT id, codigo, slug FROM direcoes WHERE ativo = 1 AND eliminado_em IS NULL')->fetchAll();
    $dirMap = [];
    foreach ($dirRows as $d) {
        $dirMap[strtolower((string)$d['codigo'])] = (int)$d['id'];
        if (!empty($d['slug'])) {
            $dirMap[strtolower((string)$d['slug'])] = (int)$d['id'];
        }
    }

    $chkExist = $db->prepare('SELECT id, estado FROM utilizadores WHERE LOWER(email) = :email LIMIT 1');
    $insUser = $db->prepare(
        'INSERT INTO utilizadores
            (perfil_id, ambito, direcao_id, instituicao_id, nome_completo, email, cargo, senha_hash, must_change_password, estado, criado_em, atualizado_em)
         VALUES
            (:pid, :ambito, :dir, :inst, :nome, :email, :cargo, :hash, 1, :estado, :criado, :atualizado)'
    );

    $criados = 0;
    $ignorados = 0;
    $erros = 0;

    fwrite(STDOUT, $dryRun ? "=== MODO SIMULAÇÃO (--dry-run) ===\n" : "=== INSTALAÇÃO DE CONTAS INICIAIS (CACUACO ITTTIC) ===\n");

    foreach ($contas as $idx => $conta) {
        if (!is_array($conta)) {
            continue;
        }
        $nome = trim((string)($conta['nome'] ?? ''));
        $email = strtolower(trim((string)($conta['email'] ?? '')));
        $perfilRaw = strtolower(trim((string)($conta['perfil'] ?? '')));
        $perfilCodigo = ($perfilRaw === 'admin_auxiliar' || $perfilRaw === 'admin_adjunto') ? 'admin_tecnico' : $perfilRaw;
        $dirCodigo = strtolower(trim((string)($conta['direcao_codigo'] ?? '')));
        $cargo = trim((string)($conta['cargo'] ?? ''));
        $senhaInicial = (string)($conta['senha_inicial'] ?? '');
        $estadoReq = strtolower(trim((string)($conta['estado'] ?? 'ativo')));

        if ($onlyEmails !== null && !isset($onlyEmails[$email])) {
            continue;
        }
        if ($skipCoordinators && $perfilCodigo === 'coordenador_instituicao') {
            fwrite(STDOUT, "[IGNORADO] {$email} (--skip-coordinators)\n");
            $ignorados++;
            continue;
        }
        if ($nome === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            fwrite(STDERR, "[ERRO] Entrada #{$idx}: nome ou e-mail inválido.\n");
            $erros++;
            continue;
        }
        if (!isset($perfisMap[$perfilCodigo])) {
            fwrite(STDERR, "[ERRO] {$email}: perfil '{$perfilCodigo}' não encontrado em perfis_acesso.\n");
            $erros++;
            continue;
        }
        if ($senhaInicial === '') {
            fwrite(STDERR, "[IGNORADO] {$email}: senha_inicial vazia no manifesto.\n");
            $ignorados++;
            continue;
        }

        $chkExist->execute([':email' => $email]);
        $existing = $chkExist->fetch();
        if ($existing) {
            fwrite(STDOUT, "[JÁ EXISTE] {$email} (ID {$existing['id']}, estado {$existing['estado']})\n");
            $ignorados++;
            continue;
        }

        $perfilInfo = $perfisMap[$perfilCodigo];
        $ambito = $perfilInfo['ambito_padrao'];
        $direcaoId = null;
        $instituicaoId = null;
        $estadoFinal = in_array($estadoReq, ['pendente', 'ativo', 'suspenso', 'inativo'], true) ? $estadoReq : 'ativo';

        if ($perfilCodigo === 'gestor_direcao') {
            $ambito = 'direcao';
            if ($dirCodigo !== '' && isset($dirMap[$dirCodigo])) {
                $direcaoId = $dirMap[$dirCodigo];
            } else {
                // Se não houver direção específica indicada (ex.: gestor.direcao@cacuaco.gov.ao), fica pendente de atribuição
                $estadoFinal = 'pendente';
            }
        } elseif ($perfilCodigo === 'coordenador_instituicao') {
            $ambito = 'instituicao';
            $instReqId = isset($conta['instituicao_id']) && is_numeric($conta['instituicao_id']) && (int)$conta['instituicao_id'] > 0
                ? (int)$conta['instituicao_id']
                : null;
            $instCodOficial = trim((string)($conta['instituicao_codigo_oficial'] ?? ''));
            $instFound = null;

            if ($instReqId !== null) {
                $chkInstCli = $db->prepare('SELECT id, direcao_id FROM instituicoes WHERE id = :iid AND eliminado_em IS NULL LIMIT 1');
                $chkInstCli->execute([':iid' => $instReqId]);
                $instFound = $chkInstCli->fetch();
            } elseif ($instCodOficial !== '') {
                $chkInstCli = $db->prepare('SELECT id, direcao_id FROM instituicoes WHERE codigo_oficial = :cod AND eliminado_em IS NULL LIMIT 1');
                $chkInstCli->execute([':cod' => $instCodOficial]);
                $instFound = $chkInstCli->fetch();
            }

            if (!$instFound) {
                fwrite(STDOUT, "[IGNORADO] {$email}: coordenador_instituicao exige instituição real existente em `instituicoes` (não é permitido criar coordenador órfão).\n");
                $ignorados++;
                continue;
            }
            $instituicaoId = (int)$instFound['id'];
            $direcaoId = (int)$instFound['direcao_id'];
        }

        if ($dryRun) {
            fwrite(STDOUT, "[SIMULAÇÃO] Criaria {$email} | perfil={$perfilCodigo} | ambito={$ambito} | direcao_id=" . ($direcaoId ?? 'NULL') . " | instituicao_id=" . ($instituicaoId ?? 'NULL') . " | estado={$estadoFinal} | must_change_password=1\n");
            $criados++;
            continue;
        }

        $agora = utcNow();
        $hash = password_hash($senhaInicial, PASSWORD_DEFAULT);

        $db->beginTransaction();
        $insUser->execute([
            ':pid'        => $perfilInfo['id'],
            ':ambito'     => $ambito,
            ':dir'        => $direcaoId,
            ':inst'       => $instituicaoId,
            ':nome'       => mb_substr($nome, 0, 160),
            ':email'      => $email,
            ':cargo'      => $cargo !== '' ? mb_substr($cargo, 0, 120) : null,
            ':hash'       => $hash,
            ':estado'     => $estadoFinal,
            ':criado'     => $agora,
            ':atualizado' => $agora,
        ]);
        $newId = (int)$db->lastInsertId();
        if ($perfilCodigo === 'coordenador_instituicao' && $estadoFinal === 'ativo' && $instituicaoId !== null && $instituicaoId > 0) {
            $insCoordCli = $db->prepare(
                'INSERT INTO instituicao_coordenador_ativo (instituicao_id, utilizador_id, atribuido_por_id, atribuido_em)
                 VALUES (:inst, :uid, :actor, :agora)'
            );
            $insCoordCli->execute([
                ':inst'  => $instituicaoId,
                ':uid'   => $newId,
                ':actor' => $newId,
                ':agora' => $agora,
            ]);
        }
        logAudit($db, $newId, 'CONTA_INICIAL_CLI', 'utilizadores', 'utilizadores', $newId, "Conta inicial provisionada via CLI ({$perfilCodigo}, estado {$estadoFinal}, troca obrigatória de senha).");
        $db->commit();

        fwrite(STDOUT, "[CRIADO] {$email} (ID {$newId}, perfil {$perfilCodigo}, estado {$estadoFinal}, must_change_password=1)\n");
        $criados++;
    }

    fwrite(STDOUT, "Resumo: criados={$criados}, ignorados={$ignorados}, erros={$erros}\n");
    if (!$dryRun && $criados > 0) {
        fwrite(STDOUT, "RECOMENDAÇÃO DE SEGURANÇA: após confirmar o primeiro acesso, remova ou arquive api/v1/contas_iniciais.local.php.\n");
    }
    exit($erros > 0 ? 1 : 0);
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    fwrite(STDERR, 'Erro: ' . $e->getMessage() . "\n");
    exit(1);
}
