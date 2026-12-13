import { elementRenamed, wallLengthChanged, wallsChanged } from '@/domain/commands/commands';
import type { Command } from '@/domain/commands/commands';
import type { WallElement } from '@/domain/model/elements';
import { formatLength, parseLength } from '@/domain/units/length';
import type { WallPatch } from '@/domain/walls/edit';
import { distance } from '@/domain/walls/geometry';
import { WallError } from '@/domain/walls/operations';
import { TextField } from '@/components/ui/TextField';
import { useDocumentStore } from '@/stores/documentStore';
import { FieldPair, PropertySection } from './PropertySection';

/** Executa; recusa do domínio vira a mensagem de erro do campo. */
function tryExecute(command: Command): string | null {
  try {
    useDocumentStore.getState().execute(command);
    return null;
  } catch (error) {
    if (error instanceof WallError) return error.message;
    throw error;
  }
}

/**
 * Propriedades de uma ou mais paredes. Uma: nome, comprimento, espessura e altura. Várias:
 * espessura e altura valem para todas (campo vazio quando diferem).
 */
export function WallProperties({ walls }: { walls: WallElement[] }) {
  const unit = useDocumentStore((s) => s.document.settings.displayUnit);
  const nodes = useDocumentStore((s) => s.document.wallNodes);
  const [first] = walls;
  if (!first) return null;
  const single = walls.length === 1;
  const ids = walls.map((w) => w.id);
  const subject = single ? 'da parede' : `de ${String(walls.length)} paredes`;

  /** Valor comum a todas, ou '' quando diferem. */
  const shared = (pick: (w: WallElement) => number) =>
    walls.every((w) => pick(w) === pick(first)) ? formatLength(pick(first), unit) : '';

  const lengthField = (
    label: string,
    shortLabel: string,
    value: string,
    apply: (mm: number) => Command,
  ) => (
    <TextField
      label={label}
      shortLabel={shortLabel}
      value={value}
      onCommit={(text) => {
        const parsed = parseLength(text, unit);
        return parsed.ok ? tryExecute(apply(parsed.value)) : parsed.error;
      }}
    />
  );

  const patch = (p: WallPatch, what: string) => wallsChanged(ids, p, `${what} ${subject}`);
  const a = nodes[first.startNodeId];
  const b = nodes[first.endNodeId];

  return (
    <>
      {single ? (
        <PropertySection title="Parede">
          <TextField
            label="Nome"
            shortLabel="Aa"
            value={first.name ?? ''}
            onCommit={(text) => {
              const name = text.trim();
              if (!name) return 'O nome não pode ficar vazio.';
              useDocumentStore.getState().execute(elementRenamed(first, name));
              return null;
            }}
          />
          {a &&
            b &&
            lengthField('Comprimento', 'C', formatLength(distance(a, b), unit), (mm) =>
              wallLengthChanged(first.id, mm),
            )}
        </PropertySection>
      ) : (
        <PropertySection title="Paredes">
          <p className="text-xs text-muted">
            {walls.length} paredes selecionadas. Arraste uma delas para mover todas juntas.
          </p>
        </PropertySection>
      )}
      <PropertySection title="Dimensões">
        <FieldPair>
          {lengthField(
            'Espessura',
            'E',
            shared((w) => w.thicknessMm),
            (mm) => patch({ thicknessMm: mm }, 'Espessura'),
          )}
          {lengthField(
            'Altura',
            'H',
            shared((w) => w.heightMm),
            (mm) => patch({ heightMm: mm }, 'Altura'),
          )}
        </FieldPair>
      </PropertySection>
    </>
  );
}
