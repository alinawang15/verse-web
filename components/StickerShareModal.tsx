'use client';

import { useEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { useQueryClient } from '@tanstack/react-query';
import type { FeedItem } from '@/lib/social';
import { useAuth } from '@/lib/auth-context';
import { formatVerses } from '@/lib/units';
import { getStreak } from '@/lib/streaks';
import { drawSticker, tierOdds, formatPct, TIERS, type Sticker } from '@/lib/stickers';
import { recordStickerPull } from '@/lib/sticker-store';
import { StickerStamp } from './StickerStamp';

type Phase = 'sealed' | 'opening' | 'revealed';

export function StickerShareModal({
  item,
  authorName,
  onClose,
}: {
  item: FeedItem;
  authorName: string;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const cardRef = useRef<HTMLDivElement>(null);
  const m = item.metadata;

  const [phase, setPhase] = useState<Phase>('sealed');
  const [pulled, setPulled] = useState<Sticker | null>(null);
  const [streak, setStreak] = useState(0);
  const [busy, setBusy] = useState(false);

  const versesToday = Math.round(m.verses ?? 0);

  useEffect(() => {
    if (!user) return;
    getStreak(user.id).then((s) => setStreak(s.current_streak ?? 0));
  }, [user]);

  const odds = tierOdds(versesToday, streak);
  const rareOrBetter = odds.rare + odds.legendary + odds.secret;

  const open = () => {
    if (phase !== 'sealed' || !user) return;
    setPhase('opening');
    setTimeout(async () => {
      const card = drawSticker(versesToday, streak);
      setPulled(card);
      setPhase('revealed');
      const ok = await recordStickerPull(card.id);
      if (ok) qc.invalidateQueries({ queryKey: ['stickers', user.id] });
    }, 780);
  };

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
        a.download = 'verse-sticker.png';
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
      const file = new File([blob], 'verse-sticker.png', { type: 'image/png' });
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

  const heroVerses = formatVerses(m.verses, { abbreviated: true }).replace(' v', '');
  const progressPct = m.book_progress_pct ?? null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/50 p-4" onClick={onClose}>
      <div className="my-auto w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
        <div className="rounded-2xl bg-paper p-5 shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-accent text-xs font-black text-accent-fg">v</span>
              <span className="micro-label text-muted">READER&rsquo;S ALMANAC</span>
            </div>
            <button onClick={onClose} className="text-2xl leading-none text-faint hover:text-ink" aria-label="Close">
              ×
            </button>
          </div>

          {/* Reveal stage */}
          <div className="relative mt-4 flex h-[320px] items-center justify-center" style={{ perspective: 1400 }}>
            {phase !== 'revealed' ? (
              <div
                className="relative flex flex-col justify-between p-6 text-[#F7EFE4]"
                style={{
                  width: 210,
                  height: 292,
                  borderRadius: '6px 14px 14px 6px',
                  background: '#8E2C12',
                  backgroundImage: 'repeating-linear-gradient(90deg, rgba(0,0,0,.12) 0 1px, transparent 1px 7px)',
                  boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.14), 0 14px 28px rgba(26,26,23,.22)',
                  transformOrigin: 'left center',
                  transform: phase === 'opening' ? 'rotateY(-96deg) translateX(30px)' : 'rotateY(0deg)',
                  transition: 'transform .75s cubic-bezier(.66,-0.2,.3,1.2)',
                }}
              >
                <div>
                  <div className="font-mono text-[10px] tracking-[0.2em] opacity-75" style={{ fontFamily: 'var(--font-mono)' }}>VERSE PRESS</div>
                  <div className="mt-3 text-3xl font-black leading-[0.96] tracking-tight">Reader&rsquo;s<br />Almanac</div>
                  <div className="mt-3 h-0.5 w-10 bg-accent" />
                </div>
                <div className="flex items-end justify-between">
                  <div className="text-[10px] leading-[1.7] tracking-[0.14em] opacity-80" style={{ fontFamily: 'var(--font-mono)' }}>ONE STICKER<br />16 IN THE SET</div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-full border border-dashed border-[#F7EFE4]/60 text-[9px] tracking-[0.1em]" style={{ fontFamily: 'var(--font-mono)' }}>SEAL</div>
                </div>
              </div>
            ) : pulled ? (
              <StickerStamp sticker={pulled} width={210} notch="var(--color-paper)" animate />
            ) : null}

            {phase === 'opening' ? (
              <div className="pointer-events-none absolute bottom-10 flex gap-4">
                <span className="h-1 w-1 rounded-full" style={{ background: '#B08A3A', animation: 'dustRise 1s ease-out infinite' }} />
                <span className="h-[3px] w-[3px] rounded-full" style={{ background: '#8E2C12', animation: 'dustRise 1.1s .15s ease-out infinite' }} />
                <span className="h-[5px] w-[5px] rounded-full" style={{ background: '#D6F84C', animation: 'dustRise .9s .3s ease-out infinite' }} />
              </div>
            ) : null}
          </div>

          {/* Context / blurb */}
          {phase === 'revealed' && pulled ? (
            <div className="mt-1 text-center">
              <div className="text-sm font-extrabold" style={{ color: TIERS[pulled.tier].color }}>
                {TIERS[pulled.tier].name.toUpperCase()} · {formatPct(odds[pulled.tier])}
              </div>
              <p className="mx-auto mt-1 max-w-[15rem] text-sm leading-relaxed text-muted">{pulled.blurb}</p>
            </div>
          ) : (
            <div className="mt-1 flex items-center justify-center gap-4 text-center">
              <Ctx value={String(versesToday)} label="VERSES TODAY" />
              <Ctx value={String(streak)} label="DAY STREAK" />
              <Ctx value={formatPct(rareOrBetter)} label="RARE ODDS" accent />
            </div>
          )}

          {/* Primary action (only before the reveal; one pull per share) */}
          {phase !== 'revealed' ? (
            <button
              onClick={open}
              disabled={phase === 'opening'}
              className="mt-4 w-full rounded-full bg-accent px-5 py-3.5 text-[15px] font-extrabold text-accent-fg transition hover:brightness-105 disabled:opacity-60"
            >
              {phase === 'opening' ? 'Opening…' : 'Break the seal'}
            </button>
          ) : null}
        </div>

        {/* Share card with the sticker (shown after reveal) */}
        {phase === 'revealed' && pulled ? (
          <div className="mt-4">
            <div ref={cardRef} className="flex flex-col justify-between bg-paper" style={{ width: '100%', aspectRatio: '4 / 5', padding: 26 }}>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-sm font-black text-accent-fg">v</span>
                <span className="text-sm font-black tracking-[0.16em] text-ink">VERSE</span>
              </div>

              <div className="flex flex-col gap-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="micro-label tracking-[0.16em] text-accent-ink">READ TODAY</div>
                    <div className="tabular text-ink" style={{ fontSize: 88, lineHeight: '0.88', letterSpacing: '-0.05em' }}>{heroVerses}</div>
                    <div className="mt-1 text-base font-extrabold tracking-[0.1em] text-muted">VERSES</div>
                  </div>
                  <div className="shrink-0" style={{ transform: 'rotate(4deg)' }}>
                    <StickerStamp sticker={pulled} width={158} notch="var(--color-paper)" />
                  </div>
                </div>

                <div className="flex gap-7">
                  <CardStat label="MIN" value={String(m.duration_minutes ?? 0)} />
                  {m.verses_per_hour != null ? <CardStat label="V/HR" value={Number(m.verses_per_hour).toFixed(1)} /> : null}
                  <CardStat label="STREAK" value={String(streak)} />
                </div>

                <div className="rounded-2xl bg-accent-soft p-4">
                  <div className="micro-label tracking-[0.1em] text-accent-ink">NOW READING</div>
                  <div className="mt-1 line-clamp-2 text-lg font-extrabold leading-tight text-ink">{m.book_title}</div>
                  {progressPct != null ? (
                    <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-ink/10">
                      <div className="h-full rounded-full bg-accent-ink" style={{ width: `${Math.min(100, progressPct)}%` }} />
                    </div>
                  ) : null}
                </div>
              </div>

              <div>
                <div className="text-base font-extrabold text-ink">@{authorName}</div>
                <div className="micro-label mt-1 tracking-[0.16em] text-muted">PULLED {pulled.name.toUpperCase()}</div>
              </div>
            </div>

            <div className="mt-3 flex gap-3">
              {canShare ? (
                <button onClick={share} disabled={busy} className="flex-1 rounded-full bg-ink px-5 py-3 text-sm font-extrabold text-paper transition hover:opacity-90 disabled:opacity-50">
                  {busy ? 'Preparing…' : 'Share'}
                </button>
              ) : null}
              <button onClick={download} disabled={busy} className={'rounded-full border border-line bg-surface px-5 py-3 text-sm font-bold text-ink transition hover:bg-surface-2 disabled:opacity-50 ' + (canShare ? '' : 'flex-1')}>
                {busy && !canShare ? 'Preparing…' : 'Download'}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Ctx({ value, label, accent }: { value: string; label: string; accent?: boolean }) {
  return (
    <div>
      <div className={'text-2xl font-black ' + (accent ? 'text-accent-ink' : 'text-ink')}>{value}</div>
      <div className="micro-label mt-0.5 text-faint">{label}</div>
    </div>
  );
}

function CardStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="tabular text-xl text-ink" style={{ letterSpacing: '-0.02em' }}>{value}</div>
      <div className="micro-label mt-0.5 tracking-[0.14em] text-muted">{label}</div>
    </div>
  );
}
