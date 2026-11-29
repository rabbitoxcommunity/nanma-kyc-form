'use client';
import { MAX_UPLOAD_BYTES } from '@/lib/form-config';

const MAX_SIDE = 2400;

function load(file: File): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("This image couldn't be read. Please upload a JPG, PNG or PDF.")); };
    img.src = url;
  });
}

/**
 * Re-encodes a photo as JPEG: fixes phone rotation, shrinks big photos and keeps it under 3 MB.
 * PDFs pass through unchanged.
 */
export async function prepareFile(file: File): Promise<File> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (isPdf) return file;
  if (!/^image\//.test(file.type) && !/\.(jpe?g|png|heic|heif|webp)$/i.test(file.name)) {
    throw new Error('Only PDF, JPG or PNG files can be uploaded.');
  }
  const img = await load(file);
  let side = MAX_SIDE, q = 0.86;
  for (let i = 0; i < 6; i++) {
    const s = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * s);
    c.height = Math.round(img.naturalHeight * s);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= MAX_UPLOAD_BYTES) {
      return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
    }
    side = Math.round(side * 0.8);
    q = Math.max(0.6, q - 0.08);
  }
  throw new Error('Too large. Files must be 3 MB or less, so upload a smaller file.');
}

/** Uploads with progress. Resolves with the server's JSON. */
export function upload(url: string, form: FormData, onProgress: (p: number) => void): Promise<any> {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('POST', url);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => {
      let data: any = {};
      try { data = JSON.parse(x.responseText); } catch { /* ignore */ }
      if (x.status >= 200 && x.status < 300) res(data);
      else { const e = new Error(data.error || (x.status === 413 ? 'Too large. Files must be 3 MB or less.' : 'Upload failed. Please try again.')) as Error & { status: number }; e.status = x.status; rej(e); }
    };
    x.onerror = () => rej(new Error('Upload failed. Check your connection and try again.'));
    x.send(form);
  });
}
