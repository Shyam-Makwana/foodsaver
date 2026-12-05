import type { Env } from '../env';
import { ApiError } from './http';

export const MAX_IMAGE_BYTES = 400_000;

const isWebp = (b: Uint8Array) =>
  b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP';

export async function storePhoto(env: Env, id: string, ownerId: string, kind: string, buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  if (bytes.byteLength > MAX_IMAGE_BYTES) throw new ApiError(413, 'TOO_LARGE', 'That photo is too large. Please try another one.');
  if (!isWebp(bytes)) throw new ApiError(415, 'BAD_REQUEST', 'Please upload a photo (JPG, PNG or WebP).');
  // Hard storage cap so the free tier can never turn into a bill.
  const used = await env.DB.prepare('SELECT COALESCE(SUM(size_bytes), 0) AS n FROM photos').first<{ n: number }>();
  if ((used?.n ?? 0) + bytes.byteLength > Number(env.PHOTO_CAP_BYTES)) {
    throw new ApiError(507, 'STORAGE_FULL', 'Photo storage is full right now. Please try again later.');
  }
  if (env.PHOTOS) await env.PHOTOS.put(id, bytes, { httpMetadata: { contentType: 'image/webp' } });
  await env.DB.prepare('INSERT INTO photos (id, owner_id, kind, mime, size_bytes, bytes, in_r2, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, ownerId, kind, 'image/webp', bytes.byteLength, env.PHOTOS ? null : bytes, env.PHOTOS ? 1 : 0, Date.now()).run();
}

export async function readPhoto(env: Env, id: string): Promise<ArrayBuffer | null> {
  const row = await env.DB.prepare('SELECT bytes, in_r2 FROM photos WHERE id = ?').bind(id).first<{ bytes: number[] | ArrayBuffer | null; in_r2: number }>();
  if (!row) return null;
  if (row.in_r2) return (await env.PHOTOS?.get(id))?.arrayBuffer() ?? null;
  if (!row.bytes) return null;
  return row.bytes instanceof ArrayBuffer ? row.bytes : new Uint8Array(row.bytes).buffer;
}
