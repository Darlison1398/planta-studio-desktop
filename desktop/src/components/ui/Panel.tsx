import type { ReactNode } from 'react';

interface PanelProps {
  title: string;
  children: ReactNode;
  className?: string;
}

/** Seção de painel lateral com cabeçalho fixo e conteúdo rolável. */
export function Panel({ title, children, className = '' }: PanelProps) {
  return (
    <section aria-label={title} className={`flex min-h-0 flex-col ${className}`}>
      <h2 className="flex h-8 shrink-0 items-center px-3 text-[11px] font-semibold tracking-wide text-muted uppercase">
        {title}
      </h2>
      <div className="min-h-0 flex-1 overflow-auto px-3 pb-3">{children}</div>
    </section>
  );
}

/** Mensagem exibida quando um painel não tem conteúdo. */
export function PanelEmptyState({ children }: { children: ReactNode }) {
  return <p className="py-2 text-xs text-muted">{children}</p>;
}
