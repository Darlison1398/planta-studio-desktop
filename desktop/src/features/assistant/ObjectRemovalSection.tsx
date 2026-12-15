import { Brush, Eraser, RotateCcw, Undo2, Wand2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { elementLabel } from '@/domain/model/queries';
import { formatLength, parseLength } from '@/domain/units/length';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelection } from '../editor/selection/useSelection';
import {
  clearStrokes,
  currentStrokes,
  removeObjects,
  restoreOriginal,
  setBrushRadius,
  startBrush,
  stopBrush,
  undoStroke,
  useObjectRemoval,
} from './objectRemoval';
import { detectionTarget } from './wallDetection';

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
        Pinte sobre móveis, textos ou manchas; o fundo é reconstruído pelo entorno. Funciona melhor
        em fundo liso; sobre tapetes e texturas fica borrado.
      </p>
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
