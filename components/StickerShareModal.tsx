'use client';

import { useEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { useQueryClient } from '@tanstack/react-query';
import type { FeedItem } from '@/lib/social';
import { useAuth } from '@/lib/auth-context';
import { getStreak } from '@/lib/streaks';
import { tierOdds, formatPct, TIERS, type Sticker } from '@/lib/stickers';
import { pullSticker } from '@/lib/sticker-store';
import { StickerStamp } from './StickerStamp';

type Phase = 'sealed' | 'opening' | 'revealed';
type Layout = 'numeral' | 'stamp' | 'ticket';
type Bg = 'photo' | 'transparent';

const ACCENT = '#D6F84C';
const INK = '#FBFBF7';
const INK_DARK = '#1A1A17';
const RULE = 'rgba(251,251,247,0.28)';
const RULE_DARK = 'rgba(26,26,23,0.30)';
const MONO = 'var(--font-mono)';

// A fixed pixel width keeps the postage stamp (sized in px) proportional; the
// export multiplies this by pixelRatio, so the PNG is story-resolution.
const CARD_W = 300;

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
  const [pullError, setPullError] = useState<string | null>(null);
  const [layout, setLayout] = useState<Layout>('stamp');
  const [bg, setBg] = useState<Bg>('photo');
  const [ink, setInk] = useState<'white' | 'black'>('white');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const pickPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPhotoUrl(typeof reader.result === 'string' ? reader.result : null);
    reader.readAsDataURL(file);
  };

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
    setPullError(null);
    // Run the draw alongside the opening animation, but reveal no earlier
    // than the animation finishes.
    const minDelay = new Promise((r) => setTimeout(r, 780));
    Promise.all([pullSticker(item.id), minDelay]).then(([res]) => {
      if (!res.ok) {
        setPullError('Couldn’t open the pack. Try again.');
        setPhase('sealed');
        return;
      }
      setPulled(res.sticker);
      setPhase('revealed');
      qc.invalidateQueries({ queryKey: ['stickers', user.id] });
    });
  };

  const render = async (): Promise<Blob | null> => {
    if (!cardRef.current) return null;
    // No backgroundColor override: transparent layouts export with real alpha.
    const dataUrl = await toPng(cardRef.current, { pixelRatio: 4, cacheBust: true });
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
        a.download = `verse-${layout}${bg === 'transparent' ? '-transparent' : ''}.png`;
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

  const isPhoto = bg === 'photo';
  // Photo mode fills the card with a real image: the reader's own upload if they
  // picked one, otherwise the book cover (proxied so it can export), with a dark
  // scrim over it so the white text stays legible. Never a plain black block.
  const coverSrc = m.book_cover_url ? `/api/img?u=${encodeURIComponent(m.book_cover_url)}` : null;
  const photoSrc = photoUrl ?? coverSrc;
  const scrim = 'linear-gradient(180deg, rgba(16,16,12,.30) 0%, rgba(16,16,12,.72) 100%)';
  const cardBg = !isPhoto
    ? 'transparent'
    : photoSrc
      ? `${scrim}, url("${photoSrc}") center / cover no-repeat`
      : 'linear-gradient(160deg, #2A2A22, #14140E)';
  // Photo has a dark background, so text is always light there. Transparent
  // lets the reader choose black ink for light story backgrounds.
  const blackInk = !isPhoto && ink === 'black';
  const inkColor = blackInk ? INK_DARK : INK;
  const ruleColor = blackInk ? RULE_DARK : RULE;
  // Lime pops on dark; on the black-text version it becomes a readable dark green.
  const accentColor = blackInk ? '#4A5A0E' : ACCENT;
  const shadow = isPhoto
    ? 'none'
    : blackInk
      ? '0 1px 10px rgba(255,255,255,0.6)'
      : '0 1px 10px rgba(0,0,0,0.5)';
  const notch = 'transparent';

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
                  <div className="text-[10px] tracking-[0.2em] opacity-75" style={{ fontFamily: MONO }}>VERSE PRESS</div>
                  <div className="mt-3 text-3xl font-black leading-[0.96] tracking-tight">Reader&rsquo;s<br />Almanac</div>
                  <div className="mt-3 h-0.5 w-10 bg-accent" />
                </div>
                <div className="flex items-end justify-between">
                  <div className="text-[10px] leading-[1.7] tracking-[0.14em] opacity-80" style={{ fontFamily: MONO }}>ONE STICKER<br />16 IN THE SET</div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-full border border-dashed border-[#F7EFE4]/60 text-[9px] tracking-[0.1em]" style={{ fontFamily: MONO }}>SEAL</div>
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
          {pullError ? <p className="mt-2 text-center text-xs font-medium text-down">{pullError}</p> : null}
        </div>

        {/* Share card: pick a layout + background, then share/save */}
        {phase === 'revealed' && pulled ? (
          <div className="mt-4">
            <div className="flex flex-col gap-2 rounded-2xl bg-paper p-2">
              <Seg
                value={layout}
                onChange={(v) => setLayout(v as Layout)}
                options={[
                  { v: 'numeral', l: 'Numeral' },
                  { v: 'stamp', l: 'Stamp' },
                  { v: 'ticket', l: 'Ticket' },
                ]}
              />
              <Seg
                value={bg}
                onChange={(v) => setBg(v as Bg)}
                options={[
                  { v: 'photo', l: 'Photo' },
                  { v: 'transparent', l: 'Transparent' },
                ]}
              />
            </div>

            {bg === 'photo' ? (
              <div className="mt-2 flex items-center justify-center gap-3">
                <button
                  onClick={() => fileRef.current?.click()}
                  className="rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-bold text-ink transition hover:bg-surface-2"
                >
                  {photoUrl ? 'Change photo' : 'Use your photo'}
                </button>
                {photoUrl ? (
                  <button onClick={() => setPhotoUrl(null)} className="text-xs font-bold text-muted transition hover:text-ink">
                    Use book cover
                  </button>
                ) : null}
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickPhoto} />
              </div>
            ) : null}

            {bg === 'transparent' ? (
              <div className="mt-2">
                <Seg
                  value={ink}
                  onChange={(v) => setInk(v as 'white' | 'black')}
                  options={[
                    { v: 'white', l: 'White text' },
                    { v: 'black', l: 'Black text' },
                  ]}
                />
              </div>
            ) : null}

            {/* Preview (checkerboard shows transparency) */}
            <div
              className="mt-3 flex justify-center rounded-2xl p-4"
              style={
                bg === 'transparent'
                  ? {
                      backgroundColor: '#E9E9E2',
                      backgroundImage:
                        'linear-gradient(45deg,#D2D2CA 25%,transparent 25%,transparent 75%,#D2D2CA 75%),linear-gradient(45deg,#D2D2CA 25%,transparent 25%,transparent 75%,#D2D2CA 75%)',
                      backgroundSize: '16px 16px',
                      backgroundPosition: '0 0,8px 8px',
                    }
                  : { backgroundColor: '#EDEDE6' }
              }
            >
              <div
                ref={cardRef}
                style={{
                  width: CARD_W,
                  aspectRatio: '9 / 16',
                  background: cardBg,
                  color: inkColor,
                  textShadow: shadow,
                  overflow: 'hidden',
                  position: 'relative',
                  ['--ov-accent' as string]: accentColor,
                  ['--ov-rule' as string]: ruleColor,
                } as React.CSSProperties}
              >
                {layout === 'numeral' ? (
                  <NumeralLayout m={m} verses={versesToday} streak={streak} handle={authorName} />
                ) : layout === 'stamp' ? (
                  <StampLayout m={m} verses={versesToday} pulled={pulled} odds={formatPct(odds[pulled.tier])} notch={notch} />
                ) : (
                  <TicketLayout m={m} verses={versesToday} streak={streak} handle={authorName} pulled={pulled} odds={formatPct(odds[pulled.tier])} notch={notch} />
                )}
              </div>
            </div>

            <p className="mt-2 text-center text-xs text-faint">
              {bg === 'transparent'
                ? 'Tap Share, then “Save Image” to keep it in your Photos with the transparent background, and add it to your story as a photo sticker. Sharing it straight to Instagram flattens the background to black.'
                : photoUrl
                  ? 'Your photo, ready to post.'
                  : coverSrc
                    ? 'On your book cover. Tap “Use your photo” to change it.'
                    : 'A complete image, ready to post.'}
            </p>

            <div className="mt-2 flex gap-3">
              {canShare ? (
                <button onClick={share} disabled={busy} className="flex-1 rounded-full bg-ink px-5 py-3 text-sm font-extrabold text-paper transition hover:opacity-90 disabled:opacity-50">
                  {busy ? 'Preparing…' : 'Share / Save'}
                </button>
              ) : null}
              <button onClick={download} disabled={busy} className={'rounded-full border border-line bg-surface px-5 py-3 text-sm font-bold text-ink transition hover:bg-surface-2 disabled:opacity-50 ' + (canShare ? '' : 'flex-1')}>
                {busy && !canShare ? 'Preparing…' : 'Download'}
              </button>
            </div>
            {canShare ? (
              <p className="mt-2 text-center text-xs text-faint">
                On a phone, tap <span className="font-bold">Share / Save → Save Image</span> to add it to your Photos album. Download saves to Files, not Photos.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ---------- shared bits ----------

type Meta = FeedItem['metadata'];

function progressOf(m: Meta): number | null {
  return m.book_progress_pct != null ? Math.min(100, Math.round(m.book_progress_pct)) : null;
}
function vhrOf(m: Meta): string | null {
  return m.verses_per_hour != null ? Number(m.verses_per_hour).toFixed(1) : null;
}

function Seg({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { v: string; l: string }[] }) {
  return (
    <div className="flex gap-1 rounded-full bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          className={
            'flex-1 rounded-full px-3 py-1.5 text-[13px] font-bold transition ' +
            (value === o.v ? 'bg-paper text-ink shadow-sm' : 'text-muted hover:text-ink')
          }
        >
          {o.l}
        </button>
      ))}
    </div>
  );
}

function Mono({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ fontFamily: MONO, ...style }}>{children}</div>;
}

// A compact postage stamp for the overlays; notch color punches the perforation
// holes (transparent for a transparent export, dark for the photo background).
function OverlayStamp({ pulled, width, notch, rotate = 0 }: { pulled: Sticker; width: number; notch: string; rotate?: number }) {
  return (
    <div style={{ transform: rotate ? `rotate(${rotate}deg)` : undefined, filter: 'drop-shadow(0 8px 18px rgba(0,0,0,.3))', textShadow: 'none' }}>
      <StickerStamp sticker={pulled} width={width} notch={notch} />
    </div>
  );
}

// ---------- 1 · Numeral ----------
function NumeralLayout({ m, verses, streak, handle }: { m: Meta; verses: number; streak: number; handle: string }) {
  const pct = progressOf(m);
  const vhr = vhrOf(m);
  return (
    <div style={{ height: '100%', padding: 22, display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
      <VerseTag />
      <div style={{ marginTop: 'auto' }}>
        <Mono style={{ fontSize: 9, letterSpacing: '.2em', color: 'var(--ov-accent)', fontWeight: 600 }}>READ TODAY</Mono>
        <div style={{ fontSize: 76, fontWeight: 900, lineHeight: '.86', letterSpacing: '-.055em', color: 'var(--ov-accent)', marginTop: 6 }}>{verses}</div>
        <Mono style={{ fontSize: 10, letterSpacing: '.2em', fontWeight: 600, marginTop: 4 }}>VERSES IN {m.duration_minutes ?? 0} MIN</Mono>
        <Mono style={{ fontSize: 9, letterSpacing: '.16em', opacity: 0.75, marginTop: 6 }}>
          {streak} DAY STREAK{vhr ? ` · ${vhr} V/HR` : ''}
        </Mono>
        {m.book_title ? <div style={{ fontSize: 15, fontWeight: 800, marginTop: 16 }}>{m.book_title}</div> : null}
        {pct != null ? (
          <>
            <Mono style={{ fontSize: 9, letterSpacing: '.14em', opacity: 0.7, marginTop: 5 }}>{pct}% DONE</Mono>
            <div style={{ height: 3, background: 'var(--ov-rule)', borderRadius: 99, marginTop: 8, overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', background: 'var(--ov-accent)' }} />
            </div>
          </>
        ) : null}
        <Mono style={{ fontSize: 9, letterSpacing: '.16em', opacity: 0.75, marginTop: 14 }}>@{handle.toUpperCase()}</Mono>
      </div>
    </div>
  );
}

// ---------- 2 · Stamp first ----------
function StampLayout({ m, verses, pulled, odds, notch }: { m: Meta; verses: number; pulled: Sticker; odds: string; notch: string }) {
  const pct = progressOf(m);
  return (
    <div style={{ height: '100%', padding: 22, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, textAlign: 'center', boxSizing: 'border-box' }}>
      <OverlayStamp pulled={pulled} width={Math.round(CARD_W * 0.6)} notch={notch} rotate={-3} />
      <div>
        <Mono style={{ fontSize: 9, letterSpacing: '.2em', color: 'var(--ov-accent)', fontWeight: 600 }}>EARNED TONIGHT</Mono>
        <div style={{ fontSize: 22, fontWeight: 900, letterSpacing: '-.02em', marginTop: 8 }}>{pulled.name}</div>
        <Mono style={{ fontSize: 9, letterSpacing: '.16em', opacity: 0.8, marginTop: 6 }}>{TIERS[pulled.tier].name.toUpperCase()} · {odds} CHANCE</Mono>
        <div style={{ width: 34, height: 1, background: 'var(--ov-rule)', margin: '14px auto' }} />
        {m.book_title ? <div style={{ fontSize: 15, fontWeight: 800 }}>{m.book_title}</div> : null}
        <Mono style={{ fontSize: 9, letterSpacing: '.14em', opacity: 0.78, marginTop: 6, lineHeight: 1.8 }}>
          {verses} VERSES · {m.duration_minutes ?? 0} MIN{pct != null ? <><br />{pct}% DONE</> : null}
        </Mono>
      </div>
      <VerseTag center />
    </div>
  );
}

// ---------- 3 · Ticket strip ----------
function TicketLayout({ m, verses, streak, handle, pulled, odds, notch }: { m: Meta; verses: number; streak: number; handle: string; pulled: Sticker; odds: string; notch: string }) {
  const pct = progressOf(m);
  return (
    <div style={{ height: '100%', padding: 22, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 14, boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 74, flex: 'none' }}>
          <OverlayStamp pulled={pulled} width={74} notch={notch} />
        </div>
        <div style={{ minWidth: 0 }}>
          <Mono style={{ fontSize: 9, letterSpacing: '.2em', color: 'var(--ov-accent)', fontWeight: 600 }}>{TIERS[pulled.tier].name.toUpperCase()} · {odds}</Mono>
          <div style={{ fontSize: 17, fontWeight: 900, letterSpacing: '-.01em', marginTop: 5, lineHeight: 1.1 }}>{pulled.name}</div>
        </div>
      </div>
      <div style={{ borderTop: '1px solid var(--ov-rule)', paddingTop: 14 }}>
        {m.book_title ? <div style={{ fontSize: 15, fontWeight: 800 }}>{m.book_title}</div> : null}
        {pct != null ? <Mono style={{ fontSize: 9, letterSpacing: '.14em', opacity: 0.72, marginTop: 5 }}>{pct}% DONE</Mono> : null}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        <TicketStat value={String(verses)} label="VERSES" accent />
        <TicketStat value={String(m.duration_minutes ?? 0)} label="MINUTES" />
        <TicketStat value={String(streak)} label="DAY STREAK" />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Mono style={{ fontSize: 9, letterSpacing: '.16em', opacity: 0.8 }}>@{handle.toUpperCase()}</Mono>
        <VerseTag inline />
      </div>
    </div>
  );
}

function TicketStat({ value, label, accent }: { value: string; label: string; accent?: boolean }) {
  return (
    <div>
      <div style={{ fontSize: 26, fontWeight: 900, letterSpacing: '-.03em', lineHeight: 1, color: accent ? 'var(--ov-accent)' : 'currentColor' }}>{value}</div>
      <Mono style={{ fontSize: 8, letterSpacing: '.16em', opacity: 0.75, marginTop: 4 }}>{label}</Mono>
    </div>
  );
}

function VerseTag({ center, inline }: { center?: boolean; inline?: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7, justifyContent: center ? 'center' : 'flex-start', marginTop: inline ? 0 : undefined }}>
      <div style={{ width: inline ? 7 : 9, height: inline ? 7 : 9, borderRadius: 3, background: 'var(--ov-accent)' }} />
      <Mono style={{ fontSize: 9, letterSpacing: '.22em', fontWeight: 600 }}>VERSE</Mono>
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
