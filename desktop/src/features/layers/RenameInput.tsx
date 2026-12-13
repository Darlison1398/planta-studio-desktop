import { useRef, useState } from 'react';

interface RenameInputProps {
  label: string;
  initial: string;
  /** Devolve mensagem de erro ou null quando aceitou. */
  onCommit: (name: string) => string | null;
  onClose: () => void;
}

/**
 * Campo de renomear na própria linha. Enter confirma (com erro, continua aberto);
 * sair do campo confirma se for válido e descarta se não for; Esc cancela.
 */
export function RenameInput({ label, initial, onCommit, onClose }: RenameInputProps) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  // Evita confirmar de novo no blur que acontece quando o campo some após o Enter.
  const finished = useRef(false);

  const finish = () => {
    finished.current = true;
    onClose();
  };

  const tryCommit = (): boolean => {
    if (text === initial) return true;
    const message = onCommit(text);
    setError(message);
    return message === null;
  };

  return (
    <input
      aria-label={label}
      aria-invalid={error ? true : undefined}
      title={error ?? undefined}
      autoFocus
      value={text}
      onFocus={(e) => {
        e.currentTarget.select();
      }}
      onChange={(e) => {
        setText(e.target.value);
        setError(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && tryCommit()) finish();
        if (e.key === 'Escape') finish();
      }}
      onBlur={() => {
        if (finished.current) return;
        tryCommit();
        finish();
      }}
      className="h-6 min-w-0 flex-1 rounded border border-accent bg-canvas px-1 text-xs outline-none select-text aria-invalid:border-red-500"
    />
  );
}
