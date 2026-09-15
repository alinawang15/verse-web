import { PRINT, TIERS, stickerNo, type Sticker } from '@/lib/stickers';
import { StickerIcon } from './StickerIcon';

/**
 * A sticker rendered as a perforated "postage stamp": cream paper, with the
 * rarity reading through ink color, frame weight, and a foil sweep on the top
 * tiers. `notch` is the color behind the stamp (fills the perforation holes).
 */
export function StickerStamp({
  sticker,
  width = 220,
  notch = 'var(--color-paper)',
  animate = false,
}: {
  sticker: Sticker;
  width?: number;
  notch?: string;
  animate?: boolean;
}) {
  const print = PRINT[sticker.tier];
  const pad = Math.round(width * 0.04);
  const hole = Math.round(width * 0.072);
  const dot = hole / 2;
  const innerPad = Math.round(width * 0.072);
  const shadow = print.foil
    ? '0 0 0 1px rgba(184,150,58,.9), 0 12px 26px rgba(26,26,23,.18)'
    : '0 8px 20px rgba(26,26,23,.12)';
  const holeBg = `radial-gradient(circle at ${dot}px ${dot}px, ${notch} ${dot - 0.5}px, transparent ${dot}px)`;

  return (
    <div
      style={{
        position: 'relative',
        width,
        aspectRatio: '5 / 6',
        padding: pad,
        background: '#FAF5E8',
        boxShadow: shadow,
        animation: animate ? 'stickerIn .5s cubic-bezier(.2,.8,.2,1) both' : undefined,
        color: print.ink,
      }}
    >
      {/* Perforation strips */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: -dot, height: hole, backgroundImage: holeBg, backgroundSize: `${hole}px ${hole}px` }} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: -dot, height: hole, backgroundImage: holeBg, backgroundSize: `${hole}px ${hole}px` }} />
      <div style={{ position: 'absolute', top: 0, bottom: 0, left: -dot, width: hole, backgroundImage: holeBg, backgroundSize: `${hole}px ${hole}px` }} />
      <div style={{ position: 'absolute', top: 0, bottom: 0, right: -dot, width: hole, backgroundImage: holeBg, backgroundSize: `${hole}px ${hole}px` }} />

      <div
        style={{
          position: 'relative',
          height: '100%',
          boxSizing: 'border-box',
          border: `${print.frame} solid ${print.ink}`,
          padding: innerPad,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {print.foil ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(100deg, transparent 32%, rgba(255,255,255,.72) 48%, transparent 64%)',
              backgroundSize: '240% 100%',
              animation: 'foilSweep 2.8s linear infinite',
              pointerEvents: 'none',
            }}
          />
        ) : null}

        <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: width * 0.042, letterSpacing: '.16em', opacity: 0.75 }}>
          <span>VERSE POST</span>
          <span>{stickerNo(sticker.id)}</span>
        </div>

        <StickerIcon icon={sticker.icon} style={{ width: '64%', margin: 'auto', color: print.ink }} />

        <div style={{ borderTop: `1px solid ${print.ink}`, paddingTop: width * 0.045, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ fontSize: width * 0.077, fontWeight: 800, lineHeight: 1.05, textAlign: 'left' }}>{sticker.name}</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: width * 0.077, fontWeight: 600 }}>{stickerNo(sticker.id)}</div>
        </div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: width * 0.042, letterSpacing: '.14em', opacity: 0.7, marginTop: width * 0.027 }}>
          {TIERS[sticker.tier].name.toUpperCase()}
        </div>
      </div>
    </div>
  );
}
