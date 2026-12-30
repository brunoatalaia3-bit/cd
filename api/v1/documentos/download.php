<?php
/**
 * DOWNLOAD SEGURO DE DOCUMENTOS (CONTROLO DE ACESSO + PATH CONFINEMENT)
 * GET /api/v1/documentos/download.php?uuid=<uuid>
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['GET']);
$uuid = trim((string)($_GET['uuid'] ?? ''));
if ($uuid === '' || !preg_match('/^[a-f0-9-]{36}$/i', $uuid)) {
    sendJsonResponse(false, 'Identificador de documento inválido.', null, 400);
}

try {
    $db = getDatabaseConnection();
    $stmt = $db->prepare("SELECT * FROM documentos WHERE uuid_publico = :uuid AND estado = 'ativo' AND eliminado_em IS NULL LIMIT 1");
    $stmt->execute([':uuid' => $uuid]);
    $doc = $stmt->fetch();
    if (!$doc) {
        sendJsonResponse(false, 'Documento não encontrado.', null, 404);
    }

    if ($doc['visibilidade'] !== 'publico') {
        $user = authenticateRequest(true);
        requirePermission($user, 'documentos', 'visualizar');

        if (!isMunicipalWideUser($user)) {
            $allowed = ((int)($doc['enviado_por_id'] ?? 0) === (int)$user['id']);
            if (!$allowed) {
                $vStmt = $db->prepare('SELECT entidade_tipo, entidade_id FROM documento_vinculos WHERE documento_id = :did');
                $vStmt->execute([':did' => (int)$doc['id']]);
                $vinculos = $vStmt->fetchAll();
                $activeInst = (int)($user['coordenador_instituicao_ativa_id'] ?? $user['instituicao_id'] ?? 0);
                $userDir = (int)($user['direcao_id'] ?? 0);

                foreach ($vinculos as $v) {
                    $etipo = strtolower((string)$v['entidade_tipo']);
                    $eid = (int)$v['entidade_id'];
                    if (in_array($etipo, ['utilizador', 'utilizadores'], true) && $eid === (int)$user['id']) {
                        $allowed = true;
                        break;
                    }
                    if (in_array($etipo, ['direcao', 'direcoes'], true) && $userDir > 0 && $eid === $userDir) {
                        $allowed = true;
                        break;
                    }
                    if (in_array($etipo, ['instituicao', 'instituicoes'], true) && $eid > 0) {
                        if ($user['ambito'] === 'instituicao' && $activeInst > 0 && $eid === $activeInst) {
                            $allowed = true;
                            break;
                        }
                        if ($user['ambito'] === 'direcao' && $userDir > 0) {
                            $chkI = $db->prepare('SELECT direcao_id FROM instituicoes WHERE id = :iid LIMIT 1');
                            $chkI->execute([':iid' => $eid]);
                            if ((int)$chkI->fetchColumn() === $userDir) {
                                $allowed = true;
                                break;
                            }
                        }
                    }
                    if (in_array($etipo, ['protocolo', 'protocolos'], true) && $eid > 0) {
                        $chkP = $db->prepare('SELECT direcao_atual_id, instituicao_id FROM protocolos WHERE id = :pid LIMIT 1');
                        $chkP->execute([':pid' => $eid]);
                        $pRow = $chkP->fetch();
                        if ($pRow) {
                            if ($user['ambito'] === 'direcao' && $userDir > 0 && (int)($pRow['direcao_atual_id'] ?? 0) === $userDir) {
                                $allowed = true;
                                break;
                            }
                            if ($user['ambito'] === 'instituicao' && $activeInst > 0 && (int)($pRow['instituicao_id'] ?? 0) === $activeInst) {
                                $allowed = true;
                                break;
                            }
                        }
                    }
                }
            }
            if (!$allowed) {
                sendJsonResponse(false, 'Sem permissão para aceder a este documento.', null, 403);
            }
        }
    }

    if ($doc['armazenamento'] === 'externo_legado') {
        sendJsonResponse(false, 'Documento armazenado em referência externa legada.', ['url' => $doc['url_externa_legada']], 409);
    }

    $baseRoot = realpath($doc['armazenamento'] === 'publico' ? UPLOAD_PUBLIC_DIR : UPLOAD_PRIVATE_DIR);
    if ($baseRoot === false) {
        sendJsonResponse(false, 'Armazenamento indisponível.', null, 500);
    }

    $fullPath = realpath($baseRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, (string)$doc['caminho_relativo']));
    if ($fullPath === false || strpos($fullPath, $baseRoot . DIRECTORY_SEPARATOR) !== 0 || !is_file($fullPath)) {
        sendJsonResponse(false, 'Ficheiro físico não encontrado.', null, 404);
    }

    $servePath = $fullPath;
    $serveMime = (string)$doc['mime_type'];
    $wantThumb = ($_GET['thumb'] ?? '') === '1' && strpos($serveMime, 'image/') === 0;
    if ($wantThumb) {
        $dirPath = dirname($fullPath);
        foreach ([['ext' => 'webp', 'mime' => 'image/webp'], ['ext' => 'jpg', 'mime' => 'image/jpeg']] as $cand) {
            $candidate = realpath($dirPath . DIRECTORY_SEPARATOR . $doc['uuid_publico'] . '_thumb.' . $cand['ext']);
            if ($candidate !== false && strpos($candidate, $baseRoot . DIRECTORY_SEPARATOR) === 0 && is_file($candidate)) {
                $servePath = $candidate;
                $serveMime = $cand['mime'];
                break;
            }
        }
    }

    $safeName = preg_replace('/[^a-zA-Z0-9._-]/', '_', (string)$doc['nome_original']) ?: ('documento.' . $doc['extensao']);
    $isInlineImage = strpos($serveMime, 'image/') === 0 && ($doc['visibilidade'] === 'publico' || ($_GET['inline'] ?? '') === '1');
    $disposition = $isInlineImage ? 'inline' : 'attachment';
    header('Content-Type: ' . $serveMime);
    header('Content-Length: ' . filesize($servePath));
    header('Content-Disposition: ' . $disposition . '; filename="' . $safeName . '"');
    header('X-Content-Type-Options: nosniff');
    if ($doc['visibilidade'] === 'publico' && $isInlineImage) {
        header('Cache-Control: public, max-age=86400');
    } elseif ($isInlineImage) {
        header('Cache-Control: private, max-age=300');
    } else {
        header('Cache-Control: no-store');
    }
    readfile($servePath);
    exit;
} catch (Throwable $e) {
    handleApiException($e, 'Erro ao descarregar documento.');
}
