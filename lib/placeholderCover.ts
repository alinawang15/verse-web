// Deterministic accent color per book title for no-cover placeholders.
// Picked from a small athletic palette that reads well on the dark background.

const PALETTE = [
  '#FF6B2C', // brand accent
  '#E74C3C', // red
  '#F39C12', // amber
  '#27AE60', // green
  '#2E86DE', // blue
  '#8E44AD', // purple
  '#16A085', // teal
  '#D35400', // burnt orange
] as const;

function hash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h << 5) - h + str.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

export function placeholderColor(seed: string): string {
  return PALETTE[hash(seed) % PALETTE.length];
}
