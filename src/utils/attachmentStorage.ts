/**
 * Resolução de referências de documentos e anexos em memória da sessão.
 * Os anexos oficiais são persistidos exclusivamente no servidor PHP/MySQL (/api/v1/documentos/).
 */

import { getDocumentoDownloadUrl } from '../services/phpApiClient';

export interface AnexoArmazenado {
  id: string;
  nome: string;
  tamanho: string;
  tamanhoBytes: number;
  tipoMime: string;
  dataUrl: string;
  dataUpload: string;
  origem?: string;
}

const memoryCache = new Map<string, AnexoArmazenado>();


export async function obterAnexoDoStorage(id: string): Promise<AnexoArmazenado | null> {
  if (!id) return null;
  return memoryCache.get(id) ?? null;
}

export async function obterAnexoPorNome(nome: string): Promise<AnexoArmazenado | null> {
  if (!nome) return null;
  const cleanNome = nome.toLowerCase().trim();
  for (const item of memoryCache.values()) {
    if (item.nome && item.nome.toLowerCase().trim() === cleanNome) {
      return item;
    }
  }
  return null;
}

export async function resolverDataUrlDocumento(doc?: {
  id?: string;
  uuid?: string;
  url?: string;
  dataUrl?: string;
  nome?: string;
}): Promise<string> {
  if (!doc) return '';
  if (doc.url && doc.url.trim() !== '') return doc.url.trim();
  if (doc.uuid && doc.uuid.trim() !== '') return getDocumentoDownloadUrl(doc.uuid.trim());
  if (doc.dataUrl && doc.dataUrl.length > 0 && !doc.dataUrl.startsWith('#')) {
    return doc.dataUrl;
  }
  if (doc.id) {
    const a = await obterAnexoDoStorage(doc.id);
    if (a?.dataUrl) return a.dataUrl;
  }
  if (doc.nome) {
    const a = await obterAnexoPorNome(doc.nome);
    if (a?.dataUrl) return a.dataUrl;
  }
  return '';
}
