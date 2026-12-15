import type { ReactNode } from 'react';

/** Grupo de opções exclusivas (rádios) com legenda, usado nos diálogos de exportação. */
export function Choice<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="space-y-1">
      <legend className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
        {legend}
      </legend>
      {options.map((o) => (
        <label key={o.value} className="flex items-center gap-2 text-xs">
          <input
            type="radio"
            name={legend}
            checked={value === o.value}
            onChange={() => {
              onChange(o.value);
            }}
            className="accent-accent"
          />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}
