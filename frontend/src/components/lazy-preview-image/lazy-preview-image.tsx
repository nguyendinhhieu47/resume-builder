'use client';

import React, { useEffect, useRef, useState } from 'react';
import styles from './lazy-preview-image.module.css';

export interface LazyPreviewImageProps {
  src: string;
  alt: string;
  priority?: boolean;
  eager?: boolean;
  fallbackSrc?: string;
  className?: string;
  imgClassName?: string;
  style?: React.CSSProperties;
}

/**
 * Preview image with monochrome shimmer placeholder and smooth fade-in on load.
 */
export function LazyPreviewImage({
  src,
  alt,
  priority = false,
  eager = false,
  fallbackSrc,
  className = '',
  imgClassName = '',
  style,
}: LazyPreviewImageProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const effectiveSrc = failedSrc === src && fallbackSrc ? fallbackSrc : src;
  const isLoaded = loadedSrc === effectiveSrc;

  useEffect(() => {
    const el = imgRef.current;
    if (!el || !el.complete || el.naturalWidth <= 0) return;
    const rafId = window.requestAnimationFrame(() => {
      setLoadedSrc(effectiveSrc);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [effectiveSrc]);

  return (
    <div className={`${styles.wrapper} ${className}`.trim()}>
      {!isLoaded && <span className={styles.shimmerLayer} aria-hidden="true" />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={effectiveSrc}
        alt={alt}
        loading={priority || eager ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
        className={`${styles.image} ${isLoaded ? styles.imageLoaded : ''} ${imgClassName}`.trim()}
        style={style}
        onLoad={() => setLoadedSrc(effectiveSrc)}
        onError={() => {
          if (fallbackSrc && effectiveSrc !== fallbackSrc) {
            setFailedSrc(src);
          } else {
            setLoadedSrc(effectiveSrc);
          }
        }}
      />
    </div>
  );
}
