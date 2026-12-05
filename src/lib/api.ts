export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields: Record<string, string> = {}) {
    super(message);
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; raw?: BodyInit; type?: string } = {}): Promise<T> {
  const headers: Record<string, string> = { 'x-requested-with': 'fetch' };
  let payload: BodyInit | undefined = opts.raw;
  if (opts.body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(opts.body); }
  if (opts.type) headers['content-type'] = opts.type;
  let res: Response;
  try {
    res = await fetch('/api' + path, { method: opts.method ?? (payload ? 'POST' : 'GET'), headers, body: payload, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'NETWORK', 'We could not reach FoodSaver. Check your connection and try again.');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error ?? {};
    throw new ApiError(res.status, e.code ?? 'SERVER', e.message ?? 'Something went wrong. Please try again.', e.fields ?? {});
  }
  return data as T;
}

// Demo listings use bundled photos; real uploads go through the API.
export const photoUrl = (id: string) => (id.startsWith('demo:') ? `/demo/${id.slice(5)}.webp` : `/api/photos/${id}`);
