import type { NextRequest } from 'next/server';
import { fetchAllowedImage } from '@/lib/image-proxy';

// Same-origin image proxy so cross-origin covers can be drawn into the share
// PNG (html-to-image taints the canvas on cross-origin images). Locked to a
// small allowlist of known image hosts to avoid being an open proxy; see
// lib/image-proxy.ts for the redirect, timeout, and size limits.
export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams.get('u');
  if (!u) return new Response('missing u', { status: 400 });

  let url: URL;
  try {
    url = new URL(u);
  } catch {
    return new Response('bad url', { status: 400 });
  }

  const result = await fetchAllowedImage(url);
  if (!result.ok) return new Response(result.message, { status: result.status });

  return new Response(result.body as BodyInit, {
    headers: {
      'content-type': result.contentType,
      'cache-control': 'public, max-age=86400, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}
