import { useEffect, useRef } from 'react';
import type { HexColor } from '@/domain/model/primitives';
import { normalizeHex, type NamedColor } from '@/domain/scene3d/palettes';

interface ColorChoiceProps {
  /** Nome do grupo (leitor de tela e testes). */
  label: string;
  /** Cor atual; undefined = padrão. */
  value: HexColor | undefined;
  /** Cor mostrada no botão "Padrão". */
  defaultHex: string;
  palette: readonly NamedColor[];
  /** null = voltar ao padrão. */
  onChange: (hex: HexColor | null) => void;
}

const swatch = (selected: boolean) =>
  `size-6 rounded border ${selected ? 'border-accent outline-2 outline-accent' : 'border-line'}`;

/**
 * Escolha de cor: "Padrão", as sugestões da paleta e "Outra cor…" (seletor do sistema). O seletor
 * só confirma ao fechar (evento nativo `change`), então arrastar nele não enche o histórico.
 */
export function ColorChoice({ label, value, defaultHex, palette, onChange }: ColorChoiceProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const commit = () => {
      const hex = normalizeHex(input.value);
      if (hex) onChangeRef.current(hex);
    };
    input.addEventListener('change', commit);
    return () => {
      input.removeEventListener('change', commit);
    };
  }, []);

  const custom = value !== undefined && !palette.some((c) => c.hex === value);

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={label}>
      <button
        type="button"
        role="radio"
        aria-checked={value === undefined}
        title="Cor padrão"
        className={`flex h-6 items-center gap-1 rounded border px-1.5 text-[11px] ${value === undefined ? 'border-accent text-fg outline-2 outline-accent' : 'border-line text-muted hover:bg-hover'}`}
        onClick={() => {
          if (value !== undefined) onChange(null);
        }}
      >
        <span
          aria-hidden
          className="size-3 rounded-sm border border-line"
          style={{ background: defaultHex }}
        />
        Padrão
      </button>
      {palette.map((c) => (
        <button
          key={c.hex}
          type="button"
          role="radio"
          aria-checked={value === c.hex}
          aria-label={c.name}
          title={c.name}
          className={swatch(value === c.hex)}
          style={{ background: c.hex }}
          onClick={() => {
            if (value !== c.hex) onChange(c.hex);
          }}
        />
      ))}
      <label
        title="Outra cor…"
        className={`${swatch(custom)} relative cursor-pointer`}
        style={{
          background: custom ? value : 'conic-gradient(#e66, #ec6, #6c6, #6ce, #66e, #c6e, #e66)',
        }}
      >
        <span className="sr-only">Outra cor…</span>
        <input
          ref={inputRef}
          type="color"
          aria-label="Outra cor…"
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          defaultValue={value ?? defaultHex}
        />
      </label>
    </div>
  );
}
