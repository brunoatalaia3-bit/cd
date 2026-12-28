/**
 * Utilitário para resolução de caminhos de assets, imagens, uploads e endpoints da API
 * garantindo funcionamento idêntico na raiz (`/`) e em subpastas Apache/XAMPP
 * (ex.: `http://localhost/cacuaco_digital_php_mysql/`).
 */

export function getPortalBasePath(pathnameOverride?: string): string {
  const pathname =
    pathnameOverride !== undefined
      ? pathnameOverride
      : typeof window !== 'undefined' && window.location
        ? window.location.pathname || '/'
        : '/';

  if (!pathname || pathname === '/') {
    return '/';
  }

  if (pathname.endsWith('/')) {
    return pathname;
  }

  const lastSlash = pathname.lastIndexOf('/');
  if (lastSlash >= 0) {
    const lastSegment = pathname.slice(lastSlash + 1);
    if (lastSegment.includes('.')) {
      return pathname.slice(0, lastSlash + 1) || '/';
    }
    return `${pathname}/`;
  }

  return '/';
}

export function resolvePortalAssetUrl(rawUrl?: string | null, pathnameOverride?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('//')
  ) {
    return trimmed;
  }

  const basePath = getPortalBasePath(pathnameOverride);

  if (basePath !== '/' && trimmed.startsWith(basePath)) {
    return trimmed;
  }

  if (trimmed.startsWith('./')) {
    return `${basePath}${trimmed.slice(2)}`;
  }

  if (trimmed.startsWith('/')) {
    return `${basePath}${trimmed.slice(1)}`;
  }

  return `${basePath}${trimmed}`;
}
