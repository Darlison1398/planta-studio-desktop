import { FlipHorizontal2, RotateCcw } from 'lucide-react';
import { furnitureChanged, furnitureMirrored } from '@/domain/commands/commands';
import { catalogItem } from '@/domain/furniture/catalog';
import { FURNITURE_LIMITS } from '@/domain/furniture/operations';
import type { FurnitureElement } from '@/domain/model/elements';
import { formatLength } from '@/domain/units/length';
import { Button } from '@/components/ui/Button';
import { ColorChoice } from '@/components/ui/ColorChoice';
import { furnitureBlocks, mainMaterial } from '@/domain/furniture/model3d';
import { FURNITURE_COLORS } from '@/domain/scene3d/palettes';
import { view3dTheme } from '@/features/view3d/theme';
import { LengthField } from '@/components/ui/LengthField';
import { useDocumentStore } from '@/stores/documentStore';
import { PropertySection } from './PropertySection';

/** Parte do painel própria do móvel: altura, espelhar, voltar às medidas do catálogo. */
export function FurnitureSection({ furniture }: { furniture: FurnitureElement }) {
  const unit = useDocumentStore((s) => s.document.settings.displayUnit);
  const execute = useDocumentStore((s) => s.execute);
  const item = catalogItem(furniture.catalogId);
  const isCatalogSize =
    !item ||
    (Math.abs(furniture.widthMm - item.widthMm) < 0.5 &&
      Math.abs(furniture.heightMm - item.depthMm) < 0.5 &&
      Math.abs(furniture.tallMm - item.tallMm) < 0.5);

  const main = mainMaterial(furnitureBlocks(furniture.catalogId));

  return (
    <PropertySection title="Móvel do catálogo">
      {item && (
        <p className="text-xs text-muted">
          {item.name} · {item.category}
        </p>
      )}
      <LengthField
        label="Altura do móvel"
        shortLabel="↑"
        mm={furniture.tallMm}
        unit={unit}
        onCommit={(mm) => {
          if (mm < FURNITURE_LIMITS.minMm || mm > FURNITURE_LIMITS.maxMm) {
            return `Use entre ${formatLength(FURNITURE_LIMITS.minMm, 'cm')} e ${formatLength(FURNITURE_LIMITS.maxMm, 'm')}.`;
          }
          if (mm !== furniture.tallMm) {
            execute(furnitureChanged([furniture.id], { tallMm: mm }, 'Mudar altura do móvel'));
          }
          return null;
        }}
      />
      {main && (
        <div className="flex flex-col gap-1">
          <span className="text-[11px] text-muted">Cor (vista 3D)</span>
          <ColorChoice
            label="Cor do móvel"
            value={furniture.color}
            defaultHex={view3dTheme.material[main]}
            palette={FURNITURE_COLORS}
            onChange={(color) => {
              execute(furnitureChanged([furniture.id], { color }, 'Cor do móvel'));
            }}
          />
        </div>
      )}
      <div className="flex flex-col gap-1">
        <Button
          icon={FlipHorizontal2}
          aria-pressed={furniture.mirrored}
          className="aria-pressed:bg-accent/20 aria-pressed:text-fg"
          onClick={() => {
            execute(furnitureMirrored([furniture.id]));
          }}
        >
          Espelhar (F)
        </Button>
        {item && (
          <Button
            icon={RotateCcw}
            disabled={isCatalogSize}
            onClick={() => {
              execute(
                furnitureChanged(
                  [furniture.id],
                  { widthMm: item.widthMm, heightMm: item.depthMm, tallMm: item.tallMm },
                  'Voltar às medidas do catálogo',
                ),
              );
            }}
          >
            Medidas do catálogo
          </Button>
        )}
      </div>
    </PropertySection>
  );
}
