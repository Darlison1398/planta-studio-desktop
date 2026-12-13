import type { LucideIcon } from 'lucide-react';
import { Tooltip } from 'radix-ui';
import type { ButtonHTMLAttributes } from 'react';

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Texto do tooltip e nome acessível do botão. */
  label: string;
  icon: LucideIcon;
  /** Quando definido, o botão funciona como alternância (aria-pressed). */
  pressed?: boolean;
  tooltipSide?: 'top' | 'bottom' | 'left' | 'right';
  /** Versão menor, para linhas de listas. */
  compact?: boolean;
}

export function IconButton({
  label,
  icon: Icon,
  pressed,
  tooltipSide = 'bottom',
  compact = false,
  className = '',
  ...rest
}: IconButtonProps) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-pressed={pressed}
          className={`inline-flex ${compact ? 'size-6' : 'size-7'} shrink-0 items-center justify-center rounded text-muted hover:bg-hover hover:text-fg disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent aria-pressed:text-fg ${className}`}
          {...rest}
        >
          <Icon size={compact ? 14 : 16} strokeWidth={1.75} aria-hidden />
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={tooltipSide}
          sideOffset={6}
          className="rounded border border-line bg-panel px-2 py-1 text-xs text-fg shadow-lg"
        >
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
