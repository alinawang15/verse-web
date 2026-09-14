'use client';

import { forwardRef } from 'react';

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { label?: string };

export const TextField = forwardRef<HTMLInputElement, InputProps>(function TextField(
  { label, className = '', ...props },
  ref
) {
  return (
    <label className="block">
      {label ? (
        <span className="micro-label mb-2 block text-faint">{label}</span>
      ) : null}
      <input
        ref={ref}
        className={
          'w-full rounded-lg border border-line bg-surface px-3.5 py-3.5 text-[15px] text-ink ' +
          'placeholder:text-faint outline-none transition focus:border-accent-ink ' +
          'focus:ring-2 focus:ring-accent-soft ' +
          className
        }
        {...props}
      />
    </label>
  );
});
