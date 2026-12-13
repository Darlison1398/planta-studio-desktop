import { useId, useRef, useState } from 'react';

export interface TextFieldProps {
  /** Nome acessível completo (ex.: "Largura"). */
  label: string;
  /** Rótulo curto visível (ex.: "L"); sem ele, o `label` é exibido. */
  shortLabel?: string;
  value: string;
  /**
   * Chamado ao confirmar (Enter ou sair do campo) com texto alterado.
   * Devolve uma mensagem de erro, ou null quando aceitou.
   */
  onCommit: (text: string) => string | null;
  className?: string;
}

/**
 * Campo de texto que só altera o documento ao confirmar: Enter ou sair do campo
 * confirmam; Esc descarta a edição. Erros aparecem abaixo do campo.
 */
export function TextField({ label, shortLabel, value, onCommit, className = '' }: TextFieldProps) {
  const id = useId();
  const errorId = `${id}-erro`;
  // O rascunho fica num ref para Enter e blur não confirmarem duas vezes.
  const draftRef = useRef<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const setDraftBoth = (next: string | null) => {
    draftRef.current = next;
    setDraft(next);
  };

  /** Confirma o rascunho; true se ficou tudo certo (ou não havia mudança). */
  const tryCommit = (): boolean => {
    const current = draftRef.current;
    if (current === null || current === value) {
      setDraftBoth(null);
      return true;
    }
    const message = onCommit(current);
    if (message) {
      setError(message);
      return false;
    }
    setError(null);
    setDraftBoth(null);
    return true;
  };

  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="w-4 shrink-0 text-[11px] text-muted" title={label}>
          {shortLabel ?? label}
        </label>
        <input
          id={id}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          value={draft ?? value}
          onFocus={(e) => {
            setDraftBoth(value);
            e.currentTarget.select();
          }}
          onChange={(e) => {
            setDraftBoth(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              if (tryCommit()) e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              setDraftBoth(null);
              setError(null);
              e.currentTarget.blur();
            }
          }}
          onBlur={() => {
            // Valor inválido ao sair: volta ao valor atual e mantém a mensagem visível.
            if (!tryCommit()) setDraftBoth(null);
          }}
          className="h-7 w-full min-w-0 rounded border border-line bg-canvas px-2 text-xs text-fg tabular-nums outline-none select-text focus:border-accent aria-invalid:border-red-500"
        />
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-[11px] text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
