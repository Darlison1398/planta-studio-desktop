import { Brush, Eraser, RotateCcw, Undo2, Wand2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { elementLabel } from '@/domain/model/queries';
import { formatLength, parseLength } from '@/domain/units/length';
import type { InpaintEngine } from '@/domain/ports/VisionService';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelection } from '../editor/selection/useSelection';
import {
  clearStrokes,
  currentStrokes,
  effectiveEngine,
  lamaAvailable,
  removeObjects,
  restoreOriginal,
  setBrushRadius,
  setEngine,
  startBrush,
  stopBrush,
  undoStroke,
  useObjectRemoval,
} from './objectRemoval';
import { useVisionStore } from './visionStore';
import { detectionTarget } from './wallDetection';

const ENGINES: { value: InpaintEngine; label: string; hint: string }[] = [
  {
    value: 'lama',
    label: 'Melhor (LaMa)',
    hint: 'Refaz tapete e piso; ~3 s por área. Cubra o objeto inteiro: sobras viram rabiscos.',
  },
  {
    value: 'opencv',
    label: 'Rápida (OpenCV)',
    hint: 'Instantânea; bom em fundo liso, sobre texturas fica borrado.',
  },
];

function EngineChoice() {
  const state = useObjectRemoval();
  useVisionStore((s) => s.status);
  const installed = lamaAvailable();
  const current = effectiveEngine(state);
  return (
    <fieldset className="space-y-1">
      <legend className="text-fg">Qualidade</legend>
      {ENGINES.map((e) => {
        const disabled = e.value === 'lama' && !installed;
        return (
          <label
            key={e.value}
            className={`flex items-start gap-2 ${disabled ? 'opacity-50' : 'text-fg'}`}
          >
            <input
              type="radio"
              name="inpaint-engine"
              value={e.value}
              checked={current === e.value}
              disabled={disabled}
              onChange={() => {
                setEngine(e.value);
              }}
              className="mt-0.5 accent-accent"
            />
            <span>
              {e.label}
              <span className="block text-[11px] text-muted">{e.hint}</span>
            </span>
          </label>
        );
      })}
      {!installed && (
        <p className="text-[11px]">
          LaMa não instalado. No terminal, uma vez (baixa ~226 MB):{' '}
          <code className="text-fg">npm run vision:setup-lama</code>; depois reinicie o serviço.
        </p>
      )}
    </fieldset>
  );
}

/** Pintar a área de móveis, textos ou manchas e reconstruir o fundo (com o serviço pronto). */
export function ObjectRemovalSection() {
  const state = useObjectRemoval();
  useDocumentStore((s) => s.document);
  useSelection();
  const target = detectionTarget();
  const strokes = currentStrokes(state);
  const { brushing, removing, radiusMm } = state;

  return (
    <section aria-label="Remover objetos" className="space-y-3 border-t border-line pt-3">
      <h3 className="text-[11px] font-semibold tracking-wide uppercase">Remover objetos</h3>
      {target ? (
        <p className="truncate text-fg" title={elementLabel(target)}>
          Imagem: {elementLabel(target)}
        </p>
      ) : (
        <p>Selecione a planta importada (ou importe uma).</p>
      )}
      <p className="text-[11px]">
        Pinte sobre móveis, textos ou manchas; o fundo é reconstruído pelo entorno.
      </p>
      <EngineChoice />
      <TextField
        label="Tamanho do pincel"
        shortLabel="pincel"
        value={formatLength(radiusMm * 2, 'cm', 0)}
        onCommit={(text) => {
          const parsed = parseLength(text, 'cm');
          return parsed.ok ? setBrushRadius(parsed.value / 2) : parsed.error;
        }}
      />
      <div className="flex flex-wrap gap-1">
        {brushing ? (
          <Button icon={X} onClick={stopBrush}>
            Parar de pintar
          </Button>
        ) : (
          <Button icon={Brush} disabled={!target} onClick={startBrush}>
            Pintar área
          </Button>
        )}
        <Button icon={Undo2} disabled={strokes.length === 0} onClick={undoStroke}>
          Desfazer pincelada
        </Button>
        <Button icon={Eraser} disabled={strokes.length === 0} onClick={clearStrokes}>
          Limpar
        </Button>
      </div>
      {brushing && (
        <p className="text-fg" aria-live="polite">
          Arraste sobre o desenho para pintar (Esc para).
        </p>
      )}
      <Button
        icon={Wand2}
        variant="primary"
        className="w-full justify-center"
        disabled={removing || strokes.length === 0 || !target}
        onClick={() => void removeObjects()}
      >
        {removing ? 'Removendo…' : 'Remover área pintada'}
      </Button>
      {target?.originalAssetId && (
        <Button icon={RotateCcw} className="w-full justify-center" onClick={restoreOriginal}>
          Voltar à original
        </Button>
      )}
    </section>
  );
}
