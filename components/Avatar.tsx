import { avatarColors } from '@/lib/theme';

function hashColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return avatarColors[h % avatarColors.length];
}

export function initialsFor(name: string | null | undefined): string {
  return (name ?? '?')
    .split(/\s+/)
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

type Props = {
  uri?: string | null;
  name?: string | null;
  size?: number;
  className?: string;
};

export function Avatar({ uri, name, size = 40, className = '' }: Props) {
  const style = { width: size, height: size } as const;

  if (uri) {
    return (
      // Arbitrary remote URLs; next/image would need every host allowlisted.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={uri}
        alt={name ?? ''}
        style={style}
        className={`shrink-0 rounded-full bg-surface-2 object-cover ${className}`}
      />
    );
  }

  return (
    <div
      style={{ ...style, backgroundColor: hashColor(name ?? 'x') }}
      className={`flex shrink-0 items-center justify-center rounded-full ${className}`}
    >
      <span
        className="font-black tracking-tight text-white"
        style={{ fontSize: size * 0.36 }}
      >
        {initialsFor(name)}
      </span>
    </div>
  );
}
