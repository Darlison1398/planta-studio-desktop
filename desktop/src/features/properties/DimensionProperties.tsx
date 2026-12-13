import { ArrowLeftRight } from 'lucide-react';
import { dimensionOffsetChanged } from '@/domain/commands/commands';
import { dimensionEnds } from '@/domain/dimensions/dimensions';
import type { DimensionAnchor, DimensionElement } from '@/domain/model/elements';
import { formatLength } from '@/domain/units/length';
import { Button } from '@/components/ui/Button';
import { LengthField } from '@/components/ui/LengthField';
import { useDocumentStore } from '@/stores/documentStore';
import { PropertySection } from './PropertySection';

function describeAnchor(anchor: DimensionAnchor): string {
  switch (anchor.kind) {
    case 'node':
      return 'canto de parede (acompanha)';
    case 'face':
      return 'face de parede (acompanha)';
    case 'opening':
      return 'borda de porta/janela (acompanha)';
    case 'point':
      return 'ponto fixo';
  }
}

/** Propriedades de uma cota: medida, afastamento da linha e a que cada ponta está presa. */
export function DimensionProperties({ dimension }: { dimension: DimensionElement }) {
  const document = useDocumentStore((s) => s.document);
  const execute = useDocumentStore((s) => s.execute);
  const unit = document.settings.displayUnit;
  const ends = dimensionEnds(document, dimension);
  const length = ends ? Math.hypot(ends[1].x - ends[0].x, ends[1].y - ends[0].y) : 0;
  const sign = dimension.offsetMm < 0 ? -1 : 1;

  return (
    <>
      <PropertySection title="Cota">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <dt className="text-muted">Medida</dt>
          <dd aria-label="Medida">{formatLength(length, unit)}</dd>
          <dt className="text-muted">Início</dt>
          <dd>{describeAnchor(dimension.start)}</dd>
          <dt className="text-muted">Fim</dt>
          <dd>{describeAnchor(dimension.end)}</dd>
        </dl>
      </PropertySection>
      <PropertySection title="Linha de cota">
        <LengthField
          label="Afastamento"
          shortLabel="↕"
          mm={Math.abs(dimension.offsetMm)}
          unit={unit}
          onCommit={(mm) => {
            execute(dimensionOffsetChanged(dimension.id, sign * mm));
            return null;
          }}
        />
        <Button
          icon={ArrowLeftRight}
          onClick={() => {
            execute(dimensionOffsetChanged(dimension.id, -dimension.offsetMm));
          }}
        >
          Trocar de lado
        </Button>
      </PropertySection>
    </>
  );
}
