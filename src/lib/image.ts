// Shrinks a phone photo in the browser to a small WebP so uploads are fast and storage stays tiny.
export async function toWebp(file: File, maxEdge = 1200, maxBytes = 300_000): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error('We could not read that photo. Please try a JPG or PNG.');
  const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  for (const q of [0.8, 0.7, 0.6, 0.5]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', q));
    if (blob && blob.type === 'image/webp' && blob.size <= maxBytes) return blob;
  }
  throw new Error('That photo is too large. Please try another one.');
}
