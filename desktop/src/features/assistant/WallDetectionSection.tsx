import { useMemo } from 'react';
import { BoxSelect, Check, ScanLine, Trash2, Unlink, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { formatLength, parseLength } from '@/domain/units/length';
import { elementLabel } from '@/domain/model/queries';
import { looseSuggestions } from '@/domain/vision/detectedWalls';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelection } from '../editor/selection/useSelection';
import { startCalibration } from '../editor/tools/calibrate/calibrateTool';
import {
  acceptAllSuggestions,
  cancelRegionPick,
  clearRegion,
  currentRegion,
  currentSuggestions,
  detectionTarget,
  detectWalls,
  discardAllSuggestions,
  discardLooseSuggestions,
  setDetectParams,
  setWallRange,
  startRegionPick,
  useWallDetection,
} from './wallDetection';

function RangeField({
  label,
  shortLabel,
  mm,
  onCommit,
}: {
  label: string;
  shortLabel: string;
  mm: number;
  onCommit: (mm: number) => string | null;
}) {
  return (
    <TextField
      label={label}
      shortLabel={shortLabel}
      value={formatLength(mm, 'cm', 0)}
      onCommit={(text) => {
        const parsed = parseLength(text, 'cm');
        return parsed.ok ? onCommit(parsed.value) : parsed.error;
      }}
    />
  );
}

function CheckOption({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-fg">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
        className="accent-accent"
      />
      {label}
    </label>
  );
}

/** Detectar paredes na imagem e revisar as sugestões (com o serviço pronto). */
export function WallDetectionSection() {
  const state = useWallDetection();
  const document = useDocumentStore((s) => s.document);
  useSelection();
  const target = detectionTarget();
  const suggestions = currentSuggestions(state);
  const { params, detecting, wallRangeMm, pickingRegion } = state;
  const region = currentRegion(state);
  const n = suggestions.length;
  const loose = useMemo(
    () => (suggestions.length ? looseSuggestions(document, suggestions).length : 0),
    [document, suggestions],
  );

  return (
    <section aria-label="Detectar paredes" className="space-y-3 border-t border-line pt-3">
      <h3 className="text-[11px] font-semibold tracking-wide uppercase">Detectar paredes</h3>
      {target ? (
        <p className="truncate text-fg" title={elementLabel(target)}>
          Imagem: {elementLabel(target)}
        </p>
      ) : (
        <p>Selecione a planta importada (ou importe uma).</p>
      )}
      {target && !target.calibrated && (
        <div className="space-y-2 rounded border border-amber-400/40 p-2">
          <p>A escala desta imagem ainda não foi calibrada: as medidas sairiam erradas.</p>
          <Button
            onClick={() => {
              startCalibration(target.id);
            }}
          >
            Calibrar escala…
          </Button>
        </div>
      )}

      <fieldset className="space-y-1">
        <legend className="text-fg">Espessura das paredes</legend>
        <div className="grid grid-cols-2 gap-2">
          <RangeField
            label="Espessura mínima"
            shortLabel="de"
            mm={wallRangeMm.minMm}
            onCommit={(minMm) => setWallRange({ minMm })}
          />
          <RangeField
            label="Espessura máxima"
            shortLabel="até"
            mm={wallRangeMm.maxMm}
            onCommit={(maxMm) => setWallRange({ maxMm })}
          />
        </div>
        <p className="text-[11px]">
          Pela escala da imagem: ignora o que é mais fino (móveis, texto) ou mais grosso (manchas).
        </p>
      </fieldset>

      <div className="space-y-1">
        <p className="text-fg">
          Região:{' '}
          {pickingRegion
            ? 'arraste sobre a planta (Esc cancela)'
            : region
              ? 'escolhida'
              : 'imagem inteira'}
        </p>
        <div className="flex flex-wrap gap-1">
          {pickingRegion ? (
            <Button icon={X} onClick={cancelRegionPick}>
              Cancelar
            </Button>
          ) : (
            <Button icon={BoxSelect} disabled={!target} onClick={startRegionPick}>
              Escolher região…
            </Button>
          )}
          {region && !pickingRegion && (
            <Button icon={X} onClick={clearRegion}>
              Imagem inteira
            </Button>
          )}
        </div>
      </div>

      <label className="block space-y-1">
        <span className="flex justify-between text-fg">
          Sensibilidade{' '}
          <span className="tabular-nums">{Math.round(params.sensitivity * 100)}%</span>
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={params.sensitivity}
          onChange={(e) => {
            setDetectParams({ sensitivity: Number(e.target.value) });
          }}
          className="w-full accent-accent"
        />
        <span className="text-[11px]">Mais alta pega traços mais claros (e mais ruído).</span>
      </label>
      <CheckOption
        label="Só paredes retas (horizontais e verticais)"
        checked={params.orthogonal}
        onChange={(orthogonal) => {
          setDetectParams({ orthogonal });
        }}
      />
      <CheckOption
        label="Unir através de portas e janelas"
        checked={params.joinGaps}
        onChange={(joinGaps) => {
          setDetectParams({ joinGaps });
        }}
      />
      <Button
        icon={ScanLine}
        variant="primary"
        className="w-full justify-center"
        disabled={detecting || !target?.calibrated}
        onClick={() => void detectWalls()}
      >
        {detecting ? 'Detectando…' : 'Detectar paredes'}
      </Button>

      {n > 0 && (
        <div className="space-y-2 border-t border-line pt-3" aria-live="polite">
          <p className="text-fg">
            {n === 1 ? '1 parede sugerida' : `${String(n)} paredes sugeridas`}
          </p>
          <p>Clique numa sugestão (rosa, no desenho) para descartá-la.</p>
          <div className="flex flex-col gap-1">
            <Button
              icon={Check}
              variant="primary"
              className="justify-center"
              onClick={acceptAllSuggestions}
            >
              Aceitar todas
            </Button>
            <Button
              icon={Unlink}
              className="justify-center"
              disabled={loose === 0}
              title="Sugestões que não encostam em nenhuma outra parede (traços de móveis, textos, cotas)"
              onClick={() => {
                discardLooseSuggestions();
              }}
            >
              {loose === 0 ? 'Nenhuma sugestão solta' : `Descartar soltas (${String(loose)})`}
            </Button>
            <Button icon={Trash2} className="justify-center" onClick={discardAllSuggestions}>
              Descartar todas
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
