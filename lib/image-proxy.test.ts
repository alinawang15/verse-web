import { describe, expect, it, vi } from 'vitest';
import { fetchAllowedImage, isAllowedImageUrl, MAX_IMAGE_BYTES } from './image-proxy';

const COVER = new URL('https://covers.openlibrary.org/b/id/1-M.jpg');

function image(bytes: number, headers: Record<string, string> = {}): Response {
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: { 'content-type': 'image/jpeg', ...headers },
  });
}

function redirect(location: string): Response {
  return new Response(null, { status: 302, headers: { location } });
}

describe('isAllowedImageUrl', () => {
  it.each([
    'https://covers.openlibrary.org/b/id/1-M.jpg',
    'https://archive.org/download/x/y.jpg',
    'https://ia600703.us.archive.org/view_archive.php',
    'https://lh3.googleusercontent.com/a/abc',
    'https://books.google.com/books/content?id=1',
  ])('allows %s', (u) => {
    expect(isAllowedImageUrl(new URL(u))).toBe(true);
  });

  it.each([
    'http://covers.openlibrary.org/b/id/1-M.jpg', // not https
    'https://someone-else.supabase.co/storage/v1/object/public/x.png', // other project
    'https://evil.com/covers.openlibrary.org.jpg',
    'https://covers.openlibrary.org.evil.com/x.jpg',
    'https://user:pw@covers.openlibrary.org/x.jpg',
    'https://covers.openlibrary.org:8443/x.jpg',
    'https://127.0.0.1/x.jpg',
  ])('rejects %s', (u) => {
    expect(isAllowedImageUrl(new URL(u))).toBe(false);
  });
});

describe('fetchAllowedImage', () => {
  it('returns the image body and type', async () => {
    const f = vi.fn().mockResolvedValue(image(10, { 'content-type': 'image/png' }));
    const res = await fetchAllowedImage(COVER, f);
    expect(res).toMatchObject({ ok: true, contentType: 'image/png' });
    expect(res.ok && res.body.byteLength).toBe(10);
    expect(f.mock.calls[0][1]).toMatchObject({ redirect: 'manual' });
  });

  it('follows allowlisted redirects (the real Open Library chain)', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(redirect('https://archive.org/download/m/x.jpg'))
      .mockResolvedValueOnce(redirect('https://ia600703.us.archive.org/view_archive.php?f=x'))
      .mockResolvedValueOnce(image(3));
    const res = await fetchAllowedImage(COVER, f);
    expect(res.ok).toBe(true);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('refuses a redirect to a host outside the allowlist', async () => {
    const f = vi.fn().mockResolvedValueOnce(redirect('http://169.254.169.254/latest/meta-data'));
    const res = await fetchAllowedImage(COVER, f);
    expect(res).toEqual({ ok: false, status: 403, message: 'forbidden' });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('gives up after too many redirects', async () => {
    const f = vi.fn().mockImplementation(async () => redirect(COVER.toString()));
    const res = await fetchAllowedImage(COVER, f);
    expect(res).toMatchObject({ ok: false, status: 502 });
    expect(f).toHaveBeenCalledTimes(4);
  });

  it('rejects non-image responses', async () => {
    const f = vi.fn().mockResolvedValue(
      new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } })
    );
    expect(await fetchAllowedImage(COVER, f)).toMatchObject({ ok: false, status: 415 });
  });

  it('rejects a declared content-length over the cap without reading', async () => {
    const f = vi.fn().mockResolvedValue(
      image(1, { 'content-length': String(MAX_IMAGE_BYTES + 1) })
    );
    expect(await fetchAllowedImage(COVER, f)).toMatchObject({ ok: false, status: 413 });
  });

  it('stops reading a body that grows past the cap', async () => {
    const f = vi.fn().mockResolvedValue(image(MAX_IMAGE_BYTES + 1));
    expect(await fetchAllowedImage(COVER, f)).toMatchObject({ ok: false, status: 413 });
  });

  it('maps an upstream timeout to 504', async () => {
    const f = vi.fn().mockRejectedValue(new DOMException('timed out', 'TimeoutError'));
    expect(await fetchAllowedImage(COVER, f)).toMatchObject({ ok: false, status: 504 });
  });
});
