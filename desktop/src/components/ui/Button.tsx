import type { LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: LucideIcon;
}

const VARIANTS = {
  primary: 'bg-accent text-white hover:brightness-110',
  secondary: 'border border-line text-fg hover:bg-hover',
  danger: 'bg-red-600 text-white hover:bg-red-500',
};

/** Botão com texto. Para ações só com ícone, use IconButton. */
export function Button({
  variant = 'secondary',
  icon: Icon,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex h-8 items-center gap-2 rounded px-3 text-xs font-medium focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {Icon && <Icon size={14} strokeWidth={1.75} aria-hidden />}
      {children}
    </button>
  );
}
