'use client';

type Variant = 'primary' | 'secondary' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-accent text-accent-fg border-2 border-accent-ink hover:brightness-105 disabled:opacity-45',
  secondary:
    'bg-surface text-ink border border-line hover:bg-surface-2 disabled:opacity-45',
  ghost: 'bg-transparent text-ink hover:bg-surface-2 disabled:opacity-45',
};

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  loading?: boolean;
  fullWidth?: boolean;
};

export function Button({
  variant = 'primary',
  loading = false,
  fullWidth = false,
  disabled,
  children,
  className = '',
  ...props
}: Props) {
  return (
    <button
      disabled={disabled || loading}
      className={
        'inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 ' +
        'text-[15px] font-extrabold tracking-tight transition disabled:cursor-not-allowed ' +
        VARIANTS[variant] +
        (fullWidth ? ' w-full' : '') +
        ' ' +
        className
      }
      {...props}
    >
      {loading ? <Spinner /> : children}
    </button>
  );
}

function Spinner() {
  return (
    <span
      className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
      aria-label="Loading"
    />
  );
}
