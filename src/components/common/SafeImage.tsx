import React, { useEffect, useState } from 'react';
import { Building2, Image as ImageIcon, User } from 'lucide-react';
import { normalizePortalImageUrl } from '../../services/phpContracts';
import { resolvePortalAssetUrl } from '../../utils/portalPaths';

export interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  placeholderClassName?: string;
  fallbackType?: 'building' | 'person' | 'image';
  iconClassName?: string;
  loading?: 'lazy' | 'eager';
  decoding?: 'async' | 'sync' | 'auto';
}

/**
 * Apresenta a fotografia realmente carregada; caso não exista ou falhe no servidor,
 * apresenta um placeholder neutro sem substituir por outra fotografia.
 */
export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  placeholderClassName = 'w-full h-full flex items-center justify-center bg-slate-100 text-slate-400',
  fallbackType = 'image',
  iconClassName = 'w-5 h-5',
  loading = 'lazy',
  decoding = 'async'
}) => {
  const cleanSrc = resolvePortalAssetUrl(normalizePortalImageUrl(src));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [cleanSrc]);

  if (!cleanSrc || failed) {
    return (
      <div className={placeholderClassName} role="img" aria-label={alt || 'Imagem indisponível'}>
        {fallbackType === 'person' ? (
          <User className={iconClassName} />
        ) : fallbackType === 'building' ? (
          <Building2 className={iconClassName} />
        ) : (
          <ImageIcon className={iconClassName} />
        )}
      </div>
    );
  }

  return (
    <img
      src={cleanSrc}
      alt={alt}
      loading={loading}
      decoding={decoding}
      className={className}
      onError={() => setFailed(true)}
    />
  );
};
