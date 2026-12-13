import { settingsChanged } from '@/domain/commands/commands';
import { formatLength } from '@/domain/units/length';
import { LengthField } from '@/components/ui/LengthField';
import { useDocumentStore } from '@/stores/documentStore';
import { PropertySection } from './PropertySection';

const MIN_GRID_MM = 1;
const MAX_GRID_MM = 10_000;

/** Configurações do projeto, exibidas quando nada está selecionado. */
export function DocumentSettingsSection() {
  const settings = useDocumentStore((s) => s.document.settings);
  const execute = useDocumentStore((s) => s.execute);
  const unit = settings.displayUnit;

  return (
    <>
      <PropertySection title="Unidade de medida">
        <div role="group" aria-label="Unidade de medida" className="flex gap-1">
          {(['m', 'cm'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={unit === option}
              onClick={() => {
                if (option !== unit) {
                  execute(settingsChanged({ displayUnit: option }, `Unidade de medida: ${option}`));
                }
              }}
              className="h-7 flex-1 rounded border border-line text-xs text-muted hover:bg-hover aria-pressed:border-accent aria-pressed:text-fg"
            >
              {option === 'm' ? 'Metros' : 'Centímetros'}
            </button>
          ))}
        </div>
      </PropertySection>

      <PropertySection title="Grade de encaixe">
        <LengthField
          label="Passo da grade"
          shortLabel="⊞"
          mm={settings.gridMm}
          unit={unit}
          onCommit={(mm) => {
            if (mm < MIN_GRID_MM || mm > MAX_GRID_MM) {
              return `O passo deve ficar entre ${formatLength(MIN_GRID_MM, 'mm')} e ${formatLength(MAX_GRID_MM, 'm', 0)}.`;
            }
            execute(settingsChanged({ gridMm: mm }, `Passo da grade: ${formatLength(mm, unit)}`));
            return null;
          }}
        />
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={settings.snapToGrid}
            onChange={(e) => {
              const on = e.currentTarget.checked;
              execute(
                settingsChanged(
                  { snapToGrid: on },
                  `${on ? 'Ligar' : 'Desligar'} encaixe na grade`,
                ),
              );
            }}
            className="accent-accent"
          />
          Encaixar ao mover (Alt desliga temporariamente)
        </label>
      </PropertySection>
    </>
  );
}
