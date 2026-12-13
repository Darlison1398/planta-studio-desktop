import { Link2, Link2Off, Ruler } from 'lucide-react';
import {
  elementOpacityChanged,
  elementRenamed,
  elementsGeometryChanged,
} from '@/domain/commands/commands';
import { imageWithPixelSize } from '@/domain/images/calibration';
import { elementLabel } from '@/domain/model/queries';
import { WallError } from '@/domain/walls/errors';
import { Button } from '@/components/ui/Button';
import { startCalibration } from '@/features/editor/tools/calibrate/calibrateTool';
import { normalizeDegrees } from '@/domain/geometry/bounds';
import type { TransformableElement } from '@/domain/model/elements';
import type { GeometryChange } from '@/domain/model/operations';
import { formatDecimal, parseDecimal } from '@/domain/units/decimal';
import { formatLength, parseLength, type Mm } from '@/domain/units/length';
import { IconButton } from '@/components/ui/IconButton';
import { LengthField } from '@/components/ui/LengthField';
import { TextField } from '@/components/ui/TextField';
import { commitGeometry } from '@/features/editor/selection/editSelection';
import { useAssetStore } from '@/stores/assetStore';
import { useDocumentStore } from '@/stores/documentStore';
import { useUiStore } from '@/stores/uiStore';
import { FurnitureSection } from './FurnitureSection';
import { FieldPair, PropertySection } from './PropertySection';

const MIN_SIZE_MM = 1;

/** Propriedades de um elemento posicionável: imagem ou móvel. */
export function ElementProperties({ element }: { element: TransformableElement }) {
  const unit = useDocumentStore((s) => s.document.settings.displayUnit);
  const execute = useDocumentStore((s) => s.execute);
  const keepAspectRatio = useUiStore((s) => s.keepAspectRatio);
  const toggleKeepAspectRatio = useUiStore((s) => s.toggleKeepAspectRatio);
  const asset = useAssetStore((s) =>
    element.type === 'image' ? s.images[element.assetId] : undefined,
  );
  const isImage = element.type === 'image';
  const { transform, widthMm, heightMm } = element;

  const geometry = (
    type: 'ElementMoved' | 'ElementResized' | 'ElementRotated',
    patch: Partial<Omit<GeometryChange, 'id'>>,
  ) => {
    commitGeometry(type, [{ id: element.id, transform, widthMm, heightMm, ...patch }]);
    return null;
  };

  const resize = (axis: 'width' | 'height', mm: Mm) => {
    if (mm < MIN_SIZE_MM) return `O tamanho mínimo é ${formatLength(MIN_SIZE_MM, 'mm')}.`;
    const ratio = widthMm / heightMm;
    if (axis === 'width') {
      return geometry('ElementResized', {
        widthMm: mm,
        heightMm: keepAspectRatio ? mm / ratio : heightMm,
      });
    }
    return geometry('ElementResized', {
      heightMm: mm,
      widthMm: keepAspectRatio ? mm * ratio : widthMm,
    });
  };

  return (
    <>
      <PropertySection title={isImage ? 'Elemento' : 'Móvel'}>
        <TextField
          label="Nome"
          shortLabel="Aa"
          value={element.name ?? ''}
          onCommit={(text) => {
            const name = text.trim();
            if (!name) return 'O nome não pode ficar vazio.';
            if (name.length > 200) return 'Use no máximo 200 caracteres.';
            execute(elementRenamed(element, name));
            return null;
          }}
        />
      </PropertySection>

      <PropertySection title="Posição do centro">
        <FieldPair>
          <LengthField
            label="Posição X"
            shortLabel="X"
            mm={transform.x}
            unit={unit}
            onCommit={(x) => geometry('ElementMoved', { transform: { ...transform, x } })}
          />
          <LengthField
            label="Posição Y"
            shortLabel="Y"
            mm={transform.y}
            unit={unit}
            onCommit={(y) => geometry('ElementMoved', { transform: { ...transform, y } })}
          />
        </FieldPair>
      </PropertySection>

      <PropertySection title="Tamanho">
        <div className="flex items-start gap-1">
          <div className="flex-1">
            <FieldPair>
              <LengthField
                label="Largura"
                shortLabel="L"
                mm={widthMm}
                unit={unit}
                onCommit={(mm) => resize('width', mm)}
              />
              <LengthField
                label={isImage ? 'Altura' : 'Profundidade'}
                shortLabel={isImage ? 'A' : 'P'}
                mm={heightMm}
                unit={unit}
                onCommit={(mm) => resize('height', mm)}
              />
            </FieldPair>
          </div>
          <IconButton
            label={keepAspectRatio ? 'Proporção travada' : 'Proporção livre'}
            icon={keepAspectRatio ? Link2 : Link2Off}
            pressed={keepAspectRatio}
            tooltipSide="left"
            onClick={toggleKeepAspectRatio}
          />
        </div>
      </PropertySection>

      <PropertySection title={isImage ? 'Rotação e opacidade' : 'Rotação'}>
        <FieldPair>
          <TextField
            label="Rotação em graus"
            shortLabel="°"
            value={formatDecimal(transform.rotationDeg)}
            onCommit={(text) => {
              const parsed = parseDecimal(text);
              if (!parsed.ok) return parsed.error;
              return geometry('ElementRotated', {
                transform: { ...transform, rotationDeg: normalizeDegrees(parsed.value) },
              });
            }}
          />
          {element.type === 'image' && (
            <TextField
              label="Opacidade em porcentagem"
              shortLabel="%"
              value={formatDecimal(element.opacity * 100, 0)}
              onCommit={(text) => {
                const parsed = parseDecimal(text.replace('%', ''));
                if (!parsed.ok) return parsed.error;
                if (parsed.value < 0 || parsed.value > 100) return 'Use um valor entre 0 e 100.';
                const opacity = parsed.value / 100;
                if (opacity !== element.opacity) execute(elementOpacityChanged(element, opacity));
                return null;
              }}
            />
          )}
        </FieldPair>
      </PropertySection>

      {element.type === 'furniture' && <FurnitureSection furniture={element} />}

      {isImage && (
        <PropertySection title="Imagem original">
          {asset ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
              <dt className="text-muted">Arquivo</dt>
              <dd className="truncate" title={asset.fileName}>
                {asset.fileName}
              </dd>
              <dt className="text-muted">Pixels</dt>
              <dd className="tabular-nums">
                {asset.widthPx} × {asset.heightPx}
              </dd>
            </dl>
          ) : (
            <p className="text-xs text-muted">Arquivo da imagem indisponível nesta sessão.</p>
          )}
          {asset && (
            <TextField
              label="Tamanho de 1 pixel"
              shortLabel="1 px"
              value={formatLength(widthMm / asset.widthPx, 'cm', 3)}
              onCommit={(text) => {
                const parsed = parseLength(text, 'cm');
                if (!parsed.ok) return parsed.error;
                try {
                  const change = imageWithPixelSize(element, asset.widthPx, parsed.value);
                  execute(
                    elementsGeometryChanged('ImageCalibrated', [change], elementLabel(element)),
                  );
                  return null;
                } catch (error) {
                  if (error instanceof WallError) return error.message;
                  throw error;
                }
              }}
            />
          )}
          <Button
            icon={Ruler}
            onClick={() => {
              startCalibration(element.id);
            }}
          >
            Calibrar escala…
          </Button>
        </PropertySection>
      )}
    </>
  );
}
