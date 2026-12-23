export interface CompressedImageResult {
  dataUrl: string;
  base64: string;
  mimeType: string;
  originalBytes: number;
  compressedBytes: number;
}

/** PNG keeps a logo's transparent background; everything else is saved as JPEG. */
export type ImageOutputType = 'image/jpeg' | 'image/png';

export async function compressImageFile(
  file: File,
  maxDimension = 1080,
  quality = 0.82,
  outputType: ImageOutputType = 'image/jpeg',
): Promise<CompressedImageResult> {
  const originalBytes = file.size;

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Invalid image format.'));
    image.src = dataUrl;
  });

  let { width, height } = img;
  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is not supported in this browser.');
  }
  if (outputType === 'image/jpeg') {
    // JPEG has no transparency; without this, see-through areas would turn black.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);

  const compressedDataUrl = canvas.toDataURL(outputType, quality);
  const base64 = compressedDataUrl.split(',')[1] || '';
  const compressedBytes = Math.round((base64.length * 3) / 4);

  return {
    dataUrl: compressedDataUrl,
    base64,
    mimeType: outputType,
    originalBytes,
    compressedBytes,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function getResponsiveSrcSet(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (
    url.startsWith('/src/assets/images/') &&
    url.endsWith('.webp') &&
    !url.endsWith('-480w.webp')
  ) {
    const base = url.slice(0, -'.webp'.length);
    return `${base}-480w.webp 480w, ${url} 960w`;
  }
  return undefined;
}

