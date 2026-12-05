const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_INPUT_BYTES = 5 * 1024 * 1024;

export type AvatarUploadErrorCode = 'unsupportedType' | 'tooLarge' | 'decodeFailed';

export class AvatarUploadError extends Error {
  code: AvatarUploadErrorCode;
  constructor(code: AvatarUploadErrorCode) {
    super(code);
    this.code = code;
  }
}

/**
 * Validates, center-crops to a square, and compresses an avatar image file
 * into a lightweight JPEG data URI suitable for embedding directly in `@formepdf` PDFs.
 */
export async function compressAvatarFile(file: File, maxSizePx = 256): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new AvatarUploadError('unsupportedType');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new AvatarUploadError('tooLarge');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new AvatarUploadError('decodeFailed'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new AvatarUploadError('decodeFailed');
    }

    const side = Math.min(srcW, srcH);
    const sx = Math.floor((srcW - side) / 2);
    const sy = Math.floor((srcH - side) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = maxSizePx;
    canvas.height = maxSizePx;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new AvatarUploadError('decodeFailed');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, maxSizePx, maxSizePx);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, maxSizePx, maxSizePx);

    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
