import { SET, TIERS, TIER_ORDER, tierOdds, formatPct } from '@/lib/stickers';
import type { StickerCounts } from '@/lib/sticker-store';
import { StickerIcon } from './StickerIcon';

/**
 * The Reader's Almanac collection: a 16-card grid showing owned vs locked, with
 * a tier legend. Shown on the profile so people can see what they have pulled.
 */
export function StickerAlbum({ counts }: { counts: StickerCounts }) {
  const owned = SET.filter((s) => counts[s.id]).length;
  const baseOdds = tierOdds(0, 0);

  return (
    <div>
      {/* Header + legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-line bg-surface p-4">
        <div>
          <p className="micro-label text-faint">READER&rsquo;S ALMANAC · SET 01</p>
          <p className="mt-1 text-xl font-black tracking-tight text-ink">{owned} of 16 collected</p>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {TIER_ORDER.map((k) => {
            const have = SET.filter((s) => s.tier === k && counts[s.id]).length;
            const total = SET.filter((s) => s.tier === k).length;
            return (
              <div key={k}>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: TIERS[k].color }} />
                  <span className="text-[13px] font-bold text-ink">{TIERS[k].name}</span>
                </div>
                <div className="micro-label pl-4 text-faint" style={{ letterSpacing: '0.04em' }}>
                  {formatPct(baseOdds[k])} · {have}/{total}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Grid */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {SET.map((s) => {
          const have = counts[s.id] || 0;
          const tier = TIERS[s.tier];
          const bg = have ? tier.bg : '#EDEDE6';
          const ink = have ? tier.ink : '#A9A9A0';
          const line = have ? tier.line : '#E0E0D8';
          const countLabel = have > 1 ? '×' + have : have ? '' : 'LOCKED';
          return (
            <div
              key={s.id}
              className="relative flex min-h-[180px] flex-col overflow-hidden rounded-[14px] p-4"
              style={{ background: bg, color: ink, boxShadow: '0 1px 2px rgba(26,26,23,.07)' }}
            >
              <div className="pointer-events-none absolute inset-[7px] rounded-lg" style={{ border: `1px solid ${line}` }} />
              <div className="flex items-center justify-between" style={{ fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.14em', opacity: 0.7 }}>
                <span>NO. {String(s.id).padStart(2, '0')}</span>
                <span>{countLabel}</span>
              </div>
              <StickerIcon icon={s.icon} style={{ width: 84, height: 84, display: 'block', margin: '6px auto 4px', color: ink, opacity: have ? 1 : 0.35 }} />
              <div className="mt-auto text-center">
                <div className="text-sm font-extrabold leading-tight">{have ? s.name : '—'}</div>
                <div className="mt-1 micro-label" style={{ opacity: 0.75, letterSpacing: '0.12em' }}>
                  {have ? tier.name.toUpperCase() : 'NOT FOUND'}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
