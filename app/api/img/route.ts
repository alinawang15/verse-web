import type { NextRequest } from 'next/server';

// Same-origin image proxy so cross-origin covers can be drawn into the share
// PNG (html-to-image taints the canvas on cross-origin images). Locked to a
// small allowlist of known image hosts to avoid being an open proxy.
const ALLOW_SUFFIXES = ['.openlibrary.org', '.supabase.co', '.googleusercontent.com'];
const ALLOW_EXACT = ['covers.openlibrary.org', 'books.google.com'];

function allowed(host: string): boolean {
  return ALLOW_EXACT.includes(host) || ALLOW_SUFFIXES.some((s) => host.endsWith(s));
}

export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams.get('u');
  if (!u) return new Response('missing u', { status: 400 });

  let url: URL;
  try {
    url = new URL(u);
  } catch {
    return new Response('bad url', { status: 400 });
  }
  if (url.protocol !== 'https:' || !allowed(url.hostname)) {
    return new Response('forbidden', { status: 403 });
  }

  const upstream = await fetch(url.toString(), { headers: { accept: 'image/*' } });
  if (!upstream.ok) return new Response('upstream error', { status: 502 });

  const contentType = upstream.headers.get('content-type') ?? 'image/jpeg';
  if (!contentType.startsWith('image/')) return new Response('not an image', { status: 415 });

  const body = await upstream.arrayBuffer();
  return new Response(body, {
    headers: {
      'content-type': contentType,
      'cache-control': 'public, max-age=86400, immutable',
    },
  });
}
