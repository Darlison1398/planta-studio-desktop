import { FlipHorizontal2, FlipVertical2 } from 'lucide-react';
import { elementRenamed, openingChanged, type Command } from '@/domain/commands/commands';
import { DOOR_STYLES, type OpeningElement } from '@/domain/model/elements';
import { formatLength, parseLength } from '@/domain/units/length';
import { WallError } from '@/domain/walls/errors';
import { hostLength, type OpeningPatch } from '@/domain/walls/openings';
import { Button } from '@/components/ui/Button';
import { Choice } from '@/components/ui/Choice';
import { TextField } from '@/components/ui/TextField';
import { flipSelectedOpenings } from '@/features/editor/selection/editSelection';
import { useDocumentStore } from '@/stores/documentStore';
import { useUiStore } from '@/stores/uiStore';
import { FieldPair, PropertySection } from './PropertySection';

function tryExecute(command: Command): string | null {
  try {
    useDocumentStore.getState().execute(command);
    return null;
  } catch (error) {
    if (error instanceof WallError) return error.message;
    throw error;
  }
}

interface EndSide {
  /** Nome acessível ("à esquerda", "acima"…) e seta do rótulo curto. */
  name: string;
  arrow: string;
}

/**
 * Como cada ponta da parede aparece na tela: esquerda/direita (parede mais horizontal) ou
 * acima/abaixo. `startFirst`: a ponta inicial é a da esquerda/de cima (vem primeiro no painel).
 */
function endSides(
  start: { x: number; y: number },
  end: { x: number; y: number },
): { first: EndSide; second: EndSide; startFirst: boolean } {
  const horizontal = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y);
  const startFirst = horizontal ? start.x <= end.x : start.y <= end.y;
  return horizontal
    ? {
        first: { name: 'à esquerda', arrow: '←' },
        second: { name: 'à direita', arrow: '→' },
        startFirst,
      }
    : { first: { name: 'acima', arrow: '↑' }, second: { name: 'abaixo', arrow: '↓' }, startFirst };
}

/** Propriedades de uma porta ou janela. */
export function OpeningProperties({ opening }: { opening: OpeningElement }) {
  const document = useDocumentStore((s) => s.document);
  const unit = document.settings.displayUnit;
  const isDoor = opening.kind === 'door';
  const style = DOOR_STYLES.find((s) => s.value === opening.style) ?? { side: true, end: true };
  const sliding = opening.style === 'sliding' || opening.style === 'pocket';
  const what = isDoor ? 'porta' : 'janela';
  const length = hostLength(document, opening);
  const wall = document.elements[opening.wallId];
  const a = wall?.type === 'wall' ? document.wallNodes[wall.startNodeId] : undefined;
  const b = wall?.type === 'wall' ? document.wallNodes[wall.endNodeId] : undefined;
  const sides = a && b ? endSides(a, b) : null;
  const half = opening.widthMm / 2;
  // Distância de cada ponta da parede até a borda da abertura, e como alterá-la.
  const fromStart = {
    mm: opening.offsetMm - half,
    toPatch: (mm: number): OpeningPatch => ({ offsetMm: mm + half }),
  };
  const fromEnd = {
    mm: length - opening.offsetMm - half,
    toPatch: (mm: number): OpeningPatch => ({ offsetMm: length - mm - half }),
  };
  const [firstGap, secondGap] =
    sides?.startFirst === false ? [fromEnd, fromStart] : [fromStart, fromEnd];

  const field = (
    label: string,
    shortLabel: string,
    mm: number,
    toPatch: (mm: number) => OpeningPatch,
    verb: string,
  ) => (
    <TextField
      label={label}
      shortLabel={shortLabel}
      value={formatLength(mm, unit)}
      onCommit={(text) => {
        const parsed = parseLength(text, unit);
        return parsed.ok
          ? tryExecute(openingChanged(opening.id, toPatch(parsed.value), `${verb} da ${what}`))
          : parsed.error;
      }}
    />
  );

  return (
    <>
      <PropertySection title={isDoor ? 'Porta' : 'Janela'}>
        <TextField
          label="Nome"
          shortLabel="Aa"
          value={opening.name ?? ''}
          onCommit={(text) => {
            const name = text.trim();
            if (!name) return 'O nome não pode ficar vazio.';
            useDocumentStore.getState().execute(elementRenamed(opening, name));
            return null;
          }}
        />
      </PropertySection>
      <PropertySection title="Dimensões">
        <FieldPair>
          {field('Largura', 'L', opening.widthMm, (mm) => ({ widthMm: mm }), 'Largura')}
          {field('Altura', 'H', opening.heightMm, (mm) => ({ heightMm: mm }), 'Altura')}
        </FieldPair>
        {!isDoor &&
          field('Peitoril', 'P', opening.sillHeightMm, (mm) => ({ sillHeightMm: mm }), 'Peitoril')}
      </PropertySection>
      <PropertySection title="Posição na parede">
        <FieldPair>
          {field(
            `Distância ${sides?.first.name ?? 'ao início'}`,
            sides?.first.arrow ?? '←',
            firstGap.mm,
            firstGap.toPatch,
            'Posição',
          )}
          {field(
            `Distância ${sides?.second.name ?? 'ao fim'}`,
            sides?.second.arrow ?? '→',
            secondGap.mm,
            secondGap.toPatch,
            'Posição',
          )}
        </FieldPair>
        <p className="text-[11px] text-muted">Medidas do eixo das paredes até a borda da {what}.</p>
      </PropertySection>
      {isDoor && (
        <PropertySection title="Abertura">
          <Choice
            legend="Tipo de porta"
            value={opening.style}
            options={DOOR_STYLES.map((s) => ({ value: s.value, label: s.label }))}
            onChange={(style) => {
              // As próximas portas saem com o mesmo tipo.
              useUiStore.getState().setDoorStyle(style);
              tryExecute(openingChanged(opening.id, { style }, 'Tipo da porta'));
            }}
          />
          <div className="flex flex-col gap-2">
            {style.side && (
              <Button
                icon={FlipVertical2}
                title={`Inverter ${sliding ? 'a face da parede em que a porta corre' : 'para que lado da parede a porta abre'} (F)`}
                onClick={() => {
                  flipSelectedOpenings('swing');
                }}
              >
                Inverter lado
              </Button>
            )}
            {style.end && (
              <Button
                icon={FlipHorizontal2}
                title={
                  sliding
                    ? 'Inverter para que lado a porta corre (Shift+F)'
                    : 'Passar a dobradiça para a outra ponta (Shift+F)'
                }
                onClick={() => {
                  flipSelectedOpenings('hinge');
                }}
              >
                {sliding ? 'Inverter sentido' : 'Inverter dobradiça'}
              </Button>
            )}
          </div>
        </PropertySection>
      )}
    </>
  );
}
