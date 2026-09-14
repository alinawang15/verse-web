'use client';

import { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import type { FeedItem } from '@/lib/social';
import { formatVerses } from '@/lib/units';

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

  const verses = m.verses ?? null;
  const hasVerses = verses != null && verses > 0;
  const heroValue = hasVerses ? formatVerses(verses, { abbreviated: true }).replace(' v', '') : String(m.pages_read ?? 0);
  const heroUnit = hasVerses ? 'VERSES' : 'PAGES';
  const currentPage = m.end_page ?? null;
  const totalPages = m.book_total_pages ?? null;
  const progressPct = m.book_progress_pct ?? (totalPages && currentPage ? Math.round((currentPage / totalPages) * 100) : null);

  const render = async (): Promise<Blob | null> => {
    if (!cardRef.current) return null;
    const dataUrl = await toPng(cardRef.current, { pixelRatio: 3, cacheBust: true });
    return (await fetch(dataUrl)).blob();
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
      /* cancelled */
    } finally {
      setBusy(false);
    }
  };

  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/50 p-4" onClick={onClose}>
      <div className="w-full max-w-[320px]" onClick={(e) => e.stopPropagation()}>
        {/* 9:16 story card — mirrors the iOS ShareCard */}
        <div
          ref={cardRef}
          className="flex flex-col justify-between bg-paper"
          style={{ width: 320, height: 569, padding: 24 }}
        >
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-accent text-xs font-black text-accent-fg">V</span>
            <span className="text-xs font-black tracking-[0.16em] text-ink">VERSE</span>
          </div>

          <div className="mt-6 flex flex-col items-start">
            <span className="micro-label tracking-[0.16em] text-accent-ink">READ TODAY</span>
            <span className="tabular text-ink" style={{ fontSize: 104, lineHeight: '96px', letterSpacing: '-0.05em' }}>
              {heroValue}
            </span>
            <span className="text-base font-extrabold tracking-[0.1em] text-muted">{heroUnit}</span>
          </div>

          <div className="mt-4 flex gap-6">
            <CardStat label="MIN" value={String(m.duration_minutes ?? 0)} />
            {m.verses_per_hour != null ? (
              <CardStat label="V/HR" value={Number(m.verses_per_hour).toFixed(1)} />
            ) : null}
            <CardStat label="FORMAT" value={m.format ? m.format.toUpperCase() : '—'} />
          </div>

          <div className="mt-4 rounded-[14px] bg-accent-soft p-4">
            <span className="micro-label tracking-[0.1em] text-accent-ink">NOW READING</span>
            <div className="mt-1 line-clamp-3 text-lg font-extrabold leading-tight text-ink">{m.book_title}</div>
            {progressPct != null ? (
              <>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/10">
                  <div className="h-full rounded-full bg-accent-ink" style={{ width: `${Math.min(100, progressPct)}%` }} />
                </div>
                <div className="tabular mt-1 text-xs text-muted">
                  {currentPage && totalPages ? `${currentPage} / ${totalPages} · ` : ''}
                  {Math.min(100, progressPct)}%
                </div>
              </>
            ) : null}
          </div>

          <div className="mt-4">
            <div className="text-sm font-extrabold text-ink">@{authorName}</div>
            <div className="micro-label mt-1 tracking-[0.16em] text-muted">TRACK PAGES · BEAT FRIENDS</div>
          </div>
        </div>

        <div className="mt-4 flex gap-3">
          {canShare ? (
            <button onClick={share} disabled={busy} className="flex-1 rounded-full bg-accent px-5 py-3 text-sm font-extrabold text-accent-fg transition hover:brightness-105 disabled:opacity-50">
              {busy ? 'Preparing…' : 'Share'}
            </button>
          ) : null}
          <button onClick={download} disabled={busy} className={'rounded-full border border-line bg-surface px-5 py-3 text-sm font-bold text-ink transition hover:bg-surface-2 disabled:opacity-50 ' + (canShare ? '' : 'flex-1')}>
            {busy && !canShare ? 'Preparing…' : 'Download'}
          </button>
          <button onClick={onClose} className="rounded-full px-4 py-3 text-sm font-bold text-muted hover:text-ink">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function CardStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="tabular text-2xl text-ink" style={{ letterSpacing: '-0.02em' }}>{value}</div>
      <div className="micro-label mt-0.5 tracking-[0.14em] text-muted">{label}</div>
    </div>
  );
}
