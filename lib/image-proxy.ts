// Core of the same-origin image proxy (app/api/img/route.ts), kept free of
// Next.js imports so it can be unit tested with a stubbed fetch.

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const UPSTREAM_TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 3;

// Open Library covers 302 to archive.org, which 302s again to an
// ia*.us.archive.org mirror, so both are allowed. Supabase is pinned to this
// project's own host: a `.supabase.co` suffix would admit any project.
const ALLOW_EXACT = new Set([
  'covers.openlibrary.org',
  'books.google.com',
  'archive.org',
  ...supabaseHost(),
]);
const ALLOW_SUFFIXES = ['.us.archive.org', '.googleusercontent.com'];

function supabaseHost(): string[] {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    return url ? [new URL(url).hostname] : [];
  } catch {
    return [];
  }
}

export function isAllowedImageUrl(url: URL): boolean {
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password || url.port) return false;
  const host = url.hostname;
  return ALLOW_EXACT.has(host) || ALLOW_SUFFIXES.some((s) => host.endsWith(s));
}

export type ProxyResult =
  | { ok: true; body: Uint8Array; contentType: string }
  | { ok: false; status: number; message: string };

/**
 * Fetches an allowlisted image. Redirects are followed by hand so every hop is
 * re-checked against the allowlist (fetch's automatic following would let an
 * allowed host bounce the request anywhere). The body is read incrementally
 * and abandoned once it passes MAX_IMAGE_BYTES.
 */
export async function fetchAllowedImage(
  start: URL,
  fetchImpl: typeof fetch = fetch
): Promise<ProxyResult> {
  const signal = AbortSignal.timeout(UPSTREAM_TIMEOUT_MS);
  let url = start;

  try {
    for (let hop = 0; ; hop++) {
      if (!isAllowedImageUrl(url)) return { ok: false, status: 403, message: 'forbidden' };

      const res = await fetchImpl(url.toString(), {
        headers: { accept: 'image/*' },
        redirect: 'manual',
        signal,
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location || hop >= MAX_REDIRECTS) {
          return { ok: false, status: 502, message: 'too many redirects' };
        }
        url = new URL(location, url);
        continue;
      }

      if (!res.ok || !res.body) return { ok: false, status: 502, message: 'upstream error' };

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.startsWith('image/')) {
        return { ok: false, status: 415, message: 'not an image' };
      }

      const declared = Number(res.headers.get('content-length'));
      if (declared > MAX_IMAGE_BYTES) return { ok: false, status: 413, message: 'too large' };

      const body = await readCapped(res.body, MAX_IMAGE_BYTES);
      if (!body) return { ok: false, status: 413, message: 'too large' };
      return { ok: true, body, contentType };
    }
  } catch (e) {
    if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
      return { ok: false, status: 504, message: 'upstream timeout' };
    }
    return { ok: false, status: 502, message: 'upstream error' };
  }
}

async function readCapped(
  stream: ReadableStream<Uint8Array>,
  limit: number
): Promise<Uint8Array | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}
