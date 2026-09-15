// Reader's Almanac sticker set + gacha odds. Ported from the design canvas.

export type Tier = 'common' | 'uncommon' | 'rare' | 'legendary' | 'secret';

export const TIER_ORDER: Tier[] = ['common', 'uncommon', 'rare', 'legendary', 'secret'];

export const TIERS: Record<Tier, { name: string; weight: number; color: string; bg: string; ink: string; line: string }> = {
  common: { name: 'Common', weight: 520, color: '#B4B4A8', bg: '#FFFFFF', ink: '#1A1A17', line: '#E4E4DB' },
  uncommon: { name: 'Uncommon', weight: 300, color: '#6B7D12', bg: '#F4F8E2', ink: '#2B3208', line: '#D8E5A8' },
  rare: { name: 'Rare', weight: 130, color: '#8E2C12', bg: '#FBEDE6', ink: '#5C1C0A', line: '#EBC7B4' },
  legendary: { name: 'Legendary', weight: 25, color: '#B08A3A', bg: '#FFF4DA', ink: '#4A3608', line: '#E4C489' },
  secret: { name: 'Secret', weight: 1, color: '#1A1A17', bg: '#1A1A17', ink: '#F0E9D8', line: '#4A4A40' },
};

// Cream paper for every tier; rarity reads through ink, frame weight and foil.
export const PRINT: Record<Tier, { ink: string; frame: string; foil: boolean }> = {
  common: { ink: '#7A7A6E', frame: '1px', foil: false },
  uncommon: { ink: '#4A5A0E', frame: '1px', foil: false },
  rare: { ink: '#8E2C12', frame: '2px', foil: false },
  legendary: { ink: '#8A6410', frame: '3px', foil: true },
  secret: { ink: '#1A1A17', frame: '4px', foil: true },
};

export type Sticker = { id: number; name: string; tier: Tier; icon: string; blurb: string };

export const SET: Sticker[] = [
  { id: 1, name: 'Margin Moth', tier: 'common', icon: 'moth', blurb: 'Lives in the white space beside your favourite paragraph.' },
  { id: 2, name: 'Teacup Snail', tier: 'common', icon: 'snail', blurb: 'Reads one page per cup. Never spills.' },
  { id: 3, name: 'Dog-ear Fern', tier: 'common', icon: 'fern', blurb: 'Unfurls a new frond for every folded corner.' },
  { id: 4, name: 'Bookmark Beetle', tier: 'common', icon: 'beetle', blurb: 'Holds your place with its ribbon tail.' },
  { id: 5, name: 'Paperback Sparrow', tier: 'common', icon: 'sparrow', blurb: 'Wings cut from a well-thumbed spine.' },
  { id: 6, name: 'Lamplight Cat', tier: 'uncommon', icon: 'cat', blurb: 'Sits exactly where the light needs to fall.' },
  { id: 7, name: 'Ivy Bookend', tier: 'uncommon', icon: 'ivy', blurb: 'Grows only around shelves that get used.' },
  { id: 8, name: 'Spine Wren', tier: 'uncommon', icon: 'wren', blurb: 'Nests in the gap behind the hardbacks.' },
  { id: 9, name: 'Bedside Toad', tier: 'uncommon', icon: 'toad', blurb: 'Guards the stack you swear you will finish.' },
  { id: 10, name: 'Midnight Owl', tier: 'rare', icon: 'owl', blurb: 'Appears at chapter thirty, one hour past bedtime.' },
  { id: 11, name: 'Fig-leaf Fox', tier: 'rare', icon: 'fox', blurb: 'Slips between two books you are reading at once.' },
  { id: 12, name: 'Inkcap Mushroom', tier: 'rare', icon: 'inkcap', blurb: 'Dissolves into ink by morning. Marginalia is its spore.' },
  { id: 13, name: 'Shelf Tortoise', tier: 'rare', icon: 'tortoise', blurb: 'Twelve pages a night, for forty years.' },
  { id: 14, name: 'Thousand-Page Stag', tier: 'legendary', icon: 'stag', blurb: 'Antlers grow a tine for every doorstop finished.' },
  { id: 15, name: 'Library Crane', tier: 'legendary', icon: 'crane', blurb: 'Folded from the last page of a book returned on time.' },
  { id: 16, name: 'Moon Hare', tier: 'secret', icon: 'hare', blurb: 'Read to the final line at 3am and it reads back.' },
];

export function getSticker(id: number): Sticker | undefined {
  return SET.find((s) => s.id === id);
}

export function stickerNo(id: number): string {
  return String(id).padStart(2, '0') + '/16';
}

/**
 * Rarity weights for a pull, tilted by how much was read today and the streak.
 * Every 25 verses nudges Rare up; a 7-day streak adds a touch more. Legendary
 * and Secret move only a little. Mirrors the design's odds engine.
 */
export function pullWeights(versesToday: number, streakDays: number): Record<Tier, number> {
  const rareBoost = 1 + Math.min(versesToday / 25, 6) * 0.04 + (streakDays >= 7 ? 0.06 : 0);
  const topBoost = 1 + (rareBoost - 1) * 0.35;
  const base = TIER_ORDER.reduce((a, k) => a + TIERS[k].weight, 0);

  const w: Record<string, number> = {};
  w.rare = TIERS.rare.weight * rareBoost;
  w.legendary = TIERS.legendary.weight * topBoost;
  w.secret = TIERS.secret.weight * topBoost;
  const rareMass = w.rare + w.legendary + w.secret;
  const baseRare = TIERS.rare.weight + TIERS.legendary.weight + TIERS.secret.weight;
  const rest = base - rareMass;
  const restBase = base - baseRare;
  (['common', 'uncommon'] as Tier[]).forEach((k) => {
    w[k] = (TIERS[k].weight / restBase) * rest;
  });
  return TIER_ORDER.reduce((acc, k) => {
    acc[k] = w[k];
    return acc;
  }, {} as Record<Tier, number>);
}

export function tierOdds(versesToday: number, streakDays: number): Record<Tier, number> {
  const w = pullWeights(versesToday, streakDays);
  const total = TIER_ORDER.reduce((a, k) => a + w[k], 0);
  return TIER_ORDER.reduce((acc, k) => {
    acc[k] = (w[k] / total) * 100;
    return acc;
  }, {} as Record<Tier, number>);
}

export function formatPct(n: number): string {
  return n >= 10 ? n.toFixed(0) + '%' : n >= 1 ? n.toFixed(1) + '%' : n.toFixed(2) + '%';
}

/** Draw one sticker: pick a tier by weight, then a random card in that tier. */
export function drawSticker(versesToday: number, streakDays: number): Sticker {
  const w = pullWeights(versesToday, streakDays);
  const total = TIER_ORDER.reduce((a, k) => a + w[k], 0);
  let r = Math.random() * total;
  let tier: Tier = 'common';
  for (const k of TIER_ORDER) {
    r -= w[k];
    if (r <= 0) {
      tier = k;
      break;
    }
  }
  const pool = SET.filter((s) => s.tier === tier);
  return pool[Math.floor(Math.random() * pool.length)];
}
