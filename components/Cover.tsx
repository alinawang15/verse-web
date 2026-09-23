type Props = {
  url?: string | null;
  title?: string | null;
  className?: string;
};

// Book cover with a typographic fallback when no image is available.
export function Cover({ url, title, className = '' }: Props) {
  if (url) {
    return (
      // Arbitrary remote URLs; next/image would need every host allowlisted.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={title ?? 'Book cover'}
        className={`aspect-[2/3] w-full rounded-md object-cover shadow-sm ${className}`}
      />
    );
  }
  return (
    <div
      className={`flex aspect-[2/3] w-full items-center justify-center rounded-md bg-surface-2 p-2 text-center shadow-sm ${className}`}
    >
      <span className="line-clamp-4 text-[11px] font-bold leading-tight text-muted">
        {title ?? 'Untitled'}
      </span>
    </div>
  );
}
