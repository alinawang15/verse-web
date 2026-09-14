'use client';

import { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import type { FeedItem } from '@/lib/social';
import { formatVerses } from '@/lib/units';
import { Cover } from './Cover';

export function ShareCardModal({
  item,
  authorName,
  onClose,
}: {
  item: FeedItem;
  authorName: string;
  onClose: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const m = item.metadata;

  const render = async (): Promise<Blob | null> => {
    if (!cardRef.current) return null;
    const dataUrl = await toPng(cardRef.current, { pixelRatio: 2, cacheBust: true });
    const res = await fetch(dataUrl);
    return res.blob();
  };

  const download = async () => {
    setBusy(true);
    try {
      const blob = await render();
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'verse-session.png';
        a.click();
        URL.revokeObjectURL(url);
      }
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    setBusy(true);
    try {
      const blob = await render();
      if (!blob) return;
      const file = new File([blob], 'verse-session.png', { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.canShare && nav.canShare({ files: [file] })) {
        await nav.share({ files: [file], title: 'My reading on Verse' });
      } else {
        await download();
      }
    } catch {
      /* user cancelled share */
    } finally {
      setBusy(false);
    }
  };

  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" onClick={onClose}>
      <div className="w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
        {/* The shareable card */}
        <div
          ref={cardRef}
          className="overflow-hidden rounded-2xl bg-paper p-6"
          style={{ background: 'linear-gradient(160deg, #f6f6f4, #eafac4)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-lg font-black tracking-tight text-ink">Verse</span>
            <span className="micro-label text-accent-ink">READING SESSION</span>
          </div>

          <div className="mt-6 flex items-end gap-4">
            <div className="w-20 shrink-0">
              <Cover url={m.book_cover_url} title={m.book_title} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="tabular text-5xl leading-none text-ink" style={{ letterSpacing: '-0.04em' }}>
                {formatVerses(m.verses, { abbreviated: true }).replace(' v', '')}
              </div>
              <div className="micro-label mt-1 text-accent-ink">VERSES</div>
            </div>
          </div>

          <div className="mt-5">
            <div className="text-lg font-black leading-tight tracking-tight text-ink">{m.book_title}</div>
            <div className="text-sm font-semibold text-muted">{m.book_author}</div>
          </div>

          <div className="mt-4 flex gap-6 border-t border-ink/10 pt-4">
            <div>
              <div className="tabular text-xl text-ink">{m.pages_read ?? 0}</div>
              <div className="micro-label text-muted">PAGES</div>
            </div>
            <div>
              <div className="tabular text-xl text-ink">{m.duration_minutes ?? 0}m</div>
              <div className="micro-label text-muted">TIME</div>
            </div>
            {m.book_progress_pct != null ? (
              <div>
                <div className="tabular text-xl text-ink">{m.book_progress_pct}%</div>
                <div className="micro-label text-muted">DONE</div>
              </div>
            ) : null}
          </div>

          {m.note ? <p className="mt-4 text-sm italic text-ink">&ldquo;{m.note}&rdquo;</p> : null}

          <div className="mt-5 text-xs font-bold text-muted">— {authorName}</div>
        </div>

        {/* Actions */}
        <div className="mt-4 flex gap-3">
          {canShare ? (
            <button
              onClick={share}
              disabled={busy}
              className="flex-1 rounded-full bg-accent px-5 py-3 text-sm font-extrabold text-accent-fg transition hover:brightness-105 disabled:opacity-50"
            >
              {busy ? 'Preparing…' : 'Share'}
            </button>
          ) : null}
          <button
            onClick={download}
            disabled={busy}
            className={
              'rounded-full border border-line bg-surface px-5 py-3 text-sm font-bold text-ink transition hover:bg-surface-2 disabled:opacity-50 ' +
              (canShare ? '' : 'flex-1')
            }
          >
            {busy && !canShare ? 'Preparing…' : 'Download image'}
          </button>
          <button onClick={onClose} className="rounded-full px-4 py-3 text-sm font-bold text-muted hover:text-ink">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
