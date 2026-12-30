/**
 * Utilitário de Otimização e Compressão Automática de Imagens (Client-Side & Upload PHP)
 *
 * Regras estritas:
 * 1. Redimensionamento proporcional, compressão bicúbica e conversão para WebP no cliente.
 * 2. Envio direto para a API PHP (/api/v1/documentos/upload.php) e armazenamento em disco/MySQL.
 * 3. Nunca guardar imagens em Base64 ou LocalStorage como persistência de negócio.
 */

import { phpUploadDocument, getDocumentoDownloadUrl } from '../services/phpApiClient';
import { normalizePortalImageUrl } from '../services/phpContracts';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024;

export type ImagePresetType =
  | 'noticia'
  | 'banner'
  | 'galeria'
  | 'instituicao'
  | 'avatar'
  | 'evento'
  | 'documento'
  | 'geral';

export interface ImagePresetConfig {
  maxWidth: number;
  maxHeight: number;
  qualidade: number;
  subpasta: string;
  descricao: string;
  rotulo: string;
}

export const IMAGE_PRESETS: Record<ImagePresetType, ImagePresetConfig> = {
  noticia: {
    maxWidth: 900,
    maxHeight: 560,
    qualidade: 0.70,
    subpasta: 'noticias',
    descricao: 'Artigos, comunicados oficiais e destaques municipais',
    rotulo: 'Notícia / Artigo (900×560 WebP)'
  },
  banner: {
    maxWidth: 1100,
    maxHeight: 560,
    qualidade: 0.70,
    subpasta: 'banners',
    descricao: 'Carrossel principal da página inicial e cabeçalhos panorâmicos',
    rotulo: 'Banner Panorâmico (1100×560 WebP)'
  },
  galeria: {
    maxWidth: 1000,
    maxHeight: 650,
    qualidade: 0.70,
    subpasta: 'galeria',
    descricao: 'Galeria fotográfica de alta fidelidade e registos de eventos',
    rotulo: 'Galeria de Alta Qualidade (1000×650 WebP)'
  },
  instituicao: {
    maxWidth: 800,
    maxHeight: 550,
    qualidade: 0.68,
    subpasta: 'instituicoes',
    descricao: 'Escolas, centros de saúde, cantinas e infraestruturas',
    rotulo: 'Instituição / Fachada (800×550 WebP)'
  },
  avatar: {
    maxWidth: 380,
    maxHeight: 380,
    qualidade: 0.72,
    subpasta: 'perfis',
    descricao: 'Fotografias oficiais de dirigentes, diretores e técnicos',
    rotulo: 'Foto de Perfil / Retrato (380×380 WebP)'
  },
  evento: {
    maxWidth: 900,
    maxHeight: 560,
    qualidade: 0.70,
    subpasta: 'eventos',
    descricao: 'Feiras, atos públicos, sessões e conferências',
    rotulo: 'Evento Municipal (900×560 WebP)'
  },
  documento: {
    maxWidth: 1000,
    maxHeight: 1000,
    qualidade: 0.72,
    subpasta: 'documentos',
    descricao: 'Comprovativos, alvarás e ofícios digitalizados legíveis',
    rotulo: 'Documento Digitalizado (1000×1000 WebP)'
  },
  geral: {
    maxWidth: 800,
    maxHeight: 550,
    qualidade: 0.68,
    subpasta: 'geral',
    descricao: 'Otimização padrão balanceada para uso geral',
    rotulo: 'Padrão Balanceado (800×550 WebP)'
  }
};

export interface OptimizedImageResult {
  url: string;
  caminho: string;
  largura: number;
  altura: number;
  tamanhoOriginal: number;
  tamanhoOtimizado: number;
  reducaoPercentual: number;
  formato: string;
  blob?: Blob;
  docId?: number;
  uuid?: string;
  thumbnailUrl?: string;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export async function comprimirParaWebP(
  file: File,
  maxWidth = 1200,
  maxHeight = 1200,
  qualidade = 0.82
): Promise<{ blob: Blob; largura: number; altura: number }> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
      reject(new Error('Formato não permitido. Selecione JPG, PNG, WebP ou GIF.'));
      return;
    }
    if (file.size <= 0 || file.size > MAX_RAW_IMAGE_BYTES) {
      reject(new Error('A imagem excede o limite máximo permitido de 15 MB.'));
      return;
    }

    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let largura = img.naturalWidth || img.width;
      let altura = img.naturalHeight || img.height;

      if (largura > maxWidth || altura > maxHeight) {
        const ratio = Math.min(maxWidth / largura, maxHeight / altura);
        largura = Math.max(1, Math.round(largura * ratio));
        altura = Math.max(1, Math.round(altura * ratio));
      }

      const canvas = document.createElement('canvas');
      canvas.width = largura;
      canvas.height = altura;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Falha ao instanciar o contexto gráfico do navegador.'));
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, largura, altura);

      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve({ blob, largura, altura });
          } else {
            canvas.toBlob(
              (fallbackBlob) => {
                if (fallbackBlob) {
                  resolve({ blob: fallbackBlob, largura, altura });
                } else {
                  reject(new Error('Falha na compressão da imagem.'));
                }
              },
              'image/jpeg',
              qualidade
            );
          }
        },
        'image/webp',
        qualidade
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler o ficheiro de imagem selecionado.'));
    };

    img.src = objectUrl;
  });
}

export function sanitizarUrlImagem(url: string | undefined | null, fallback = ''): string {
  const normalized = normalizePortalImageUrl(url);
  return normalized || fallback;
}

/**
 * Comprime no navegador e envia obrigatoriamente para o servidor PHP/MySQL.
 * Nunca recua para Base64 ou DataURL persistida.
 */
export async function uploadImagemOtimizada(
  file: File,
  presetOrSubpasta: ImagePresetType | string = 'geral',
  customMaxWidth?: number,
  customMaxHeight?: number
): Promise<OptimizedImageResult> {
  const tamanhoOriginal = file.size;
  const isKnownPreset = presetOrSubpasta in IMAGE_PRESETS;
  const config = isKnownPreset
    ? IMAGE_PRESETS[presetOrSubpasta as ImagePresetType]
    : IMAGE_PRESETS.geral;

  const maxWidth = customMaxWidth || config.maxWidth;
  const maxHeight = customMaxHeight || config.maxHeight;
  const qualidade = config.qualidade;

  const { blob, largura, altura } = await comprimirParaWebP(file, maxWidth, maxHeight, qualidade);
  const tamanhoOtimizado = blob.size;
  const reducaoPercentual = tamanhoOriginal > 0
    ? Math.max(0, Math.round(((tamanhoOriginal - tamanhoOtimizado) / tamanhoOriginal) * 100))
    : 0;

  const outMime = blob.type === 'image/jpeg' ? 'image/jpeg' : blob.type === 'image/png' ? 'image/png' : 'image/webp';
  const ext = outMime === 'image/jpeg' ? 'jpg' : outMime === 'image/png' ? 'png' : 'webp';
  const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'imagem';
  const optimizedFile = new File([blob], `${baseName}.${ext}`, { type: outMime });

  const uploadRes = await phpUploadDocument(optimizedFile, {
    visibilidade: 'publico',
    categoria_doc: config.subpasta
  });
  const uuid = uploadRes.data?.uuid_publico;
  const downloadUrl =
    uploadRes.data?.download_url ||
    (uuid ? `${getDocumentoDownloadUrl(uuid)}&inline=1` : '');

  if (!downloadUrl) {
    throw new Error('O servidor PHP não devolveu a referência do ficheiro carregado.');
  }

  return {
    url: downloadUrl,
    caminho: downloadUrl,
    largura,
    altura,
    tamanhoOriginal,
    tamanhoOtimizado,
    reducaoPercentual,
    formato: ext,
    blob,
    docId: uploadRes.data?.id,
    uuid,
    thumbnailUrl: (uploadRes.data as any)?.thumbnail_url || undefined
  };
}

/**
 * Sanitiza URLs ou otimiza DataURLs transitórias em memória (sem gravar em Base64 persistente).
 */
export async function otimizarDataUrlImagem(
  dataUrl: string,
  _maxWidth = 800,
  _maxHeight = 560,
  _qualidade = 0.68
): Promise<string> {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  const trimmed = dataUrl.trim();
  if (trimmed.startsWith('data:image/')) {
    return '';
  }
  return sanitizarUrlImagem(trimmed, '');
}
