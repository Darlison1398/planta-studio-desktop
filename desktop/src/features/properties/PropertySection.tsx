import type { ReactNode } from 'react';

/** Grupo de propriedades com título discreto. */
export function PropertySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0 first:pt-1">
      <legend className="sr-only">{title}</legend>
      <span aria-hidden className="text-[11px] text-muted">
        {title}
      </span>
      {children}
    </fieldset>
  );
}

/** Dois campos lado a lado (X/Y, L/A…). */
export function FieldPair({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2">{children}</div>;
}
