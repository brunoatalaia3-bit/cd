<?php
/**
 * UPLOAD SEGURO DE DOCUMENTOS/IMAGENS (METADADOS EM MySQL, BINÁRIO NO DISCO)
 * POST (multipart/form-data) /api/v1/documentos/upload.php
 */

require_once __DIR__ . '/../auth_middleware.php';

requireHttpMethod(['POST']);
$user = authenticateRequest(true);
requirePermission($user, 'documentos', 'criar');

if (empty($_FILES['ficheiro']) || !is_uploaded_file($_FILES['ficheiro']['tmp_name'])) {
    sendJsonResponse(false, 'Nenhum ficheiro válido recebido no campo "ficheiro".', null, 400);
}

$file = $_FILES['ficheiro'];
if (($file['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK) {
    sendJsonResponse(false, 'Falha no carregamento do ficheiro.', null, 400);
}

$finfo = new finfo(FILEINFO_MIME_TYPE);
$mimeType = (string)$finfo->file($file['tmp_name']);
$allowedMimes = [
    'application/pdf' => ['ext' => 'pdf',  'max' => UPLOAD_MAX_PDF_BYTES],
    'image/jpeg'      => ['ext' => 'jpg',  'max' => UPLOAD_MAX_IMG_BYTES],
    'image/png'       => ['ext' => 'png',  'max' => UPLOAD_MAX_IMG_BYTES],
    'image/webp'      => ['ext' => 'webp', 'max' => UPLOAD_MAX_IMG_BYTES],
];

if (!isset($allowedMimes[$mimeType])) {
    sendJsonResponse(false, 'Tipo de ficheiro não permitido. Use PDF, JPG, PNG ou WebP.', null, 415);
}

$sizeBytes = (int)$file['size'];
if ($sizeBytes <= 0 || $sizeBytes > $allowedMimes[$mimeType]['max']) {
    sendJsonResponse(false, 'O ficheiro excede o tamanho máximo permitido.', null, 413);
}

$ext = $allowedMimes[$mimeType]['ext'];
$visibilidade = trim((string)($_POST['visibilidade'] ?? 'interno'));
if (!in_array($visibilidade, ['publico', 'interno', 'restrito'], true)) {
    $visibilidade = 'interno';
}
$armazenamento = $visibilidade === 'publico' ? 'publico' : 'privado';
$categoriaDoc = substr(preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($_POST['categoria_doc'] ?? 'geral')) ?? 'geral', 0, 60);
if ($categoriaDoc === '') {
    $categoriaDoc = 'geral';
}

$subDir = gmdate('Y') . '/' . gmdate('m') . '/' . $categoriaDoc;
$baseRoot = realpath($armazenamento === 'publico' ? UPLOAD_PUBLIC_DIR : UPLOAD_PRIVATE_DIR);
if ($baseRoot === false) {
    $targetRoot = $armazenamento === 'publico' ? UPLOAD_PUBLIC_DIR : UPLOAD_PRIVATE_DIR;
    if (!@mkdir($targetRoot, 0750, true) && !is_dir($targetRoot)) {
        sendJsonResponse(false, 'Diretório de armazenamento indisponível no servidor.', null, 500);
    }
    $baseRoot = realpath($targetRoot);
}

$targetDir = $baseRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $subDir);
if (!is_dir($targetDir) && !@mkdir($targetDir, 0750, true)) {
    sendJsonResponse(false, 'Não foi possível preparar a pasta de destino.', null, 500);
}

$realTargetDir = realpath($targetDir);
if ($realTargetDir === false || strpos($realTargetDir, $baseRoot . DIRECTORY_SEPARATOR) !== 0) {
    sendJsonResponse(false, 'Caminho de destino inválido.', null, 400);
}

$bytes = random_bytes(16);
$bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
$bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
$uuid = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));

$nomeFisico = "{$uuid}.{$ext}";
$caminhoRelativo = "{$subDir}/{$nomeFisico}";
$destinoFinal = $realTargetDir . DIRECTORY_SEPARATOR . $nomeFisico;
$checksum = hash_file('sha256', $file['tmp_name']) ?: null;

$imgWidth = null;
$imgHeight = null;
$isImage = strpos($mimeType, 'image/') === 0;
if ($isImage) {
    $imgInfo = @getimagesize($file['tmp_name']);
    if ($imgInfo === false || empty($imgInfo[0]) || empty($imgInfo[1])) {
        sendJsonResponse(false, 'O ficheiro de imagem enviado está corrompido ou é inválido.', null, 415);
    }
    $imgWidth = (int)$imgInfo[0];
    $imgHeight = (int)$imgInfo[1];
}

if (!move_uploaded_file($file['tmp_name'], $destinoFinal)) {
    sendJsonResponse(false, 'Falha ao guardar o ficheiro no servidor.', null, 500);
}

/**
 * Gera versão miniatura (máx. 420x300) mantendo proporção quando a extensão GD está disponível.
 * Faz fallback seguro sem interromper o upload caso GD ou suporte WebP não estejam ativos no servidor.
 */
$thumbPath = null;
$thumbMime = null;
$otimizacaoServidor = 'sem_gd';
if ($isImage && function_exists('imagecreatetruecolor') && function_exists('imagecopyresampled')) {
    $srcImg = null;
    if ($mimeType === 'image/jpeg' && function_exists('imagecreatefromjpeg')) {
        $srcImg = @imagecreatefromjpeg($destinoFinal);
    } elseif ($mimeType === 'image/png' && function_exists('imagecreatefrompng')) {
        $srcImg = @imagecreatefrompng($destinoFinal);
    } elseif ($mimeType === 'image/webp' && function_exists('imagecreatefromwebp')) {
        $srcImg = @imagecreatefromwebp($destinoFinal);
    }

    if ($srcImg !== false && $srcImg !== null && $imgWidth > 0 && $imgHeight > 0) {
        $maxTW = 420;
        $maxTH = 300;
        $ratio = min($maxTW / $imgWidth, $maxTH / $imgHeight, 1.0);
        $tw = max(1, (int)round($imgWidth * $ratio));
        $th = max(1, (int)round($imgHeight * $ratio));
        $dstImg = @imagecreatetruecolor($tw, $th);
        if ($dstImg !== false) {
            if ($mimeType === 'image/png' || $mimeType === 'image/webp') {
                imagealphablending($dstImg, false);
                imagesavealpha($dstImg, true);
                $transparent = imagecolorallocatealpha($dstImg, 0, 0, 0, 127);
                imagefilledrectangle($dstImg, 0, 0, $tw, $th, $transparent);
            }
            @imagecopyresampled($dstImg, $srcImg, 0, 0, 0, 0, $tw, $th, $imgWidth, $imgHeight);
            if (function_exists('imagewebp')) {
                $candidateThumb = $realTargetDir . DIRECTORY_SEPARATOR . "{$uuid}_thumb.webp";
                if (@imagewebp($dstImg, $candidateThumb, 74)) {
                    $thumbPath = $candidateThumb;
                    $thumbMime = 'image/webp';
                    $otimizacaoServidor = 'gd_thumb_webp';
                }
            }
            if ($thumbPath === null && function_exists('imagejpeg')) {
                $candidateThumb = $realTargetDir . DIRECTORY_SEPARATOR . "{$uuid}_thumb.jpg";
                if (@imagejpeg($dstImg, $candidateThumb, 78)) {
                    $thumbPath = $candidateThumb;
                    $thumbMime = 'image/jpeg';
                    $otimizacaoServidor = 'gd_thumb_jpeg';
                }
            }
            imagedestroy($dstImg);
        }
        imagedestroy($srcImg);
    } else {
        $otimizacaoServidor = 'gd_fallback_original';
    }
}

try {
    $db = getDatabaseConnection();
    $agora = utcNow();
    $db->beginTransaction();

    $ins = $db->prepare(
        "INSERT INTO documentos
            (uuid_publico, nome_original, nome_fisico, caminho_relativo, armazenamento,
             extensao, mime_type, tamanho_bytes, checksum_sha256, categoria_doc,
             visibilidade, versao, enviado_por_id, estado, criado_em)
         VALUES
            (:uuid, :orig, :fis, :rel, :arm,
             :ext, :mime, :tam, :sha, :cat,
             :vis, 1, :uid, 'ativo', :criado)"
    );
    $ins->execute([
        ':uuid'   => $uuid,
        ':orig'   => substr(basename((string)$file['name']), 0, 255),
        ':fis'    => $nomeFisico,
        ':rel'    => $caminhoRelativo,
        ':arm'    => $armazenamento,
        ':ext'    => $ext,
        ':mime'   => $mimeType,
        ':tam'    => $sizeBytes,
        ':sha'    => $checksum,
        ':cat'    => $categoriaDoc,
        ':vis'    => $visibilidade,
        ':uid'    => $user['id'],
        ':criado' => $agora,
    ]);
    $docId = (int)$db->lastInsertId();

    $entidadeTipo = trim((string)($_POST['entidade_tipo'] ?? ''));
    $entidadeId = (int)($_POST['entidade_id'] ?? 0);
    $papelAnexo = trim((string)($_POST['papel_anexo'] ?? 'anexo'));
    if ($entidadeTipo !== '' && $entidadeId > 0) {
        $vinc = $db->prepare(
            'INSERT INTO documento_vinculos (documento_id, entidade_tipo, entidade_id, papel_anexo, vinculado_por_id, criado_em)
             VALUES (:did, :etipo, :eid, :papel, :uid, :criado)'
        );
        $vinc->execute([
            ':did'    => $docId,
            ':etipo'  => substr($entidadeTipo, 0, 60),
            ':eid'    => $entidadeId,
            ':papel'  => substr($papelAnexo, 0, 60),
            ':uid'    => $user['id'],
            ':criado' => $agora,
        ]);
    }

    logAudit($db, $user['id'], 'DOCUMENTO_ENVIADO', 'documentos', 'documentos', $docId, "Upload seguro ({$mimeType}, {$sizeBytes} bytes, {$otimizacaoServidor}).");
    $db->commit();

    $nomeOriginal = substr(basename((string)$file['name']), 0, 255);
    $inlineSuffix = $isImage && $visibilidade === 'publico' ? '&inline=1' : '';
    $downloadUrl = '/api/v1/documentos/download.php?uuid=' . urlencode($uuid) . $inlineSuffix;
    $thumbnailUrl = $thumbPath !== null ? ($downloadUrl . '&thumb=1') : null;
    sendJsonResponse(true, 'Ficheiro enviado com sucesso.', [
        'id'                  => $docId,
        'uuid_publico'        => $uuid,
        'nome_original'       => $nomeOriginal,
        'nome_armazenado'     => $nomeFisico,
        'extensao'            => $ext,
        'mime_type'           => $mimeType,
        'tamanho'             => $sizeBytes,
        'tamanho_bytes'       => $sizeBytes,
        'largura'             => $imgWidth,
        'altura'              => $imgHeight,
        'checksum_sha256'     => $checksum,
        'visibilidade'        => $visibilidade,
        'caminho_relativo'    => $caminhoRelativo,
        'download_url'        => $downloadUrl,
        'thumbnail_url'       => $thumbnailUrl,
        'thumbnail_mime_type' => $thumbMime,
        'otimizacao_servidor' => $otimizacaoServidor,
    ], 201);
} catch (Throwable $e) {
    @unlink($destinoFinal);
    if ($thumbPath !== null) {
        @unlink($thumbPath);
    }
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    handleApiException($e, 'Erro ao registar metadados do ficheiro.');
}
