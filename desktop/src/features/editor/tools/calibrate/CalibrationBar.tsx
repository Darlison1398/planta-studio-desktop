import { useEffect, useRef, useState } from 'react';
import { Ruler } from 'lucide-react';
import { formatLength } from '@/domain/units/length';
import { Button } from '@/components/ui/Button';
import { useDocumentStore } from '@/stores/documentStore';
import { applyCalibration, endCalibration, useCalibrationStore } from './calibrateTool';

/**
 * Barra da calibração, no topo do canvas: instruções e, depois do 2º ponto, o campo da distância
 * real (Enter aplica, Esc cancela).
 */
export function CalibrationBar() {
  const { a, b } = useCalibrationStore();
  const unit = useDocumentStore((s) => s.document.settings.displayUnit);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const measured = a && b ? Math.hypot(b.x - a.x, b.y - a.y) : null;
  const input = useRef<HTMLInputElement>(null);
  // O clique no canvas termina depois de o campo aparecer: foca no quadro seguinte.
  useEffect(() => {
    if (!b) return;
    const timer = setTimeout(() => input.current?.focus(), 0);
    return () => {
      clearTimeout(timer);
    };
  }, [b]);

  const apply = () => {
    const problem = applyCalibration(text);
    setError(problem);
  };

  return (
    <div
      role="dialog"
      aria-label="Calibrar escala"
      className="absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-3 rounded border border-line bg-panel px-3 py-2 text-xs shadow-lg"
    >
      <Ruler size={14} aria-hidden className="text-muted" />
      {!b ? (
        <span>
          {a ? 'Clique no 2º ponto' : 'Clique no 1º ponto de uma medida conhecida na imagem'}
          <span className="text-muted"> · Shift alinha · Esc cancela</span>
        </span>
      ) : (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
        >
          <label htmlFor="calibration-distance">Distância real</label>
          <input
            id="calibration-distance"
            ref={input}
            value={text}
            placeholder={measured ? formatLength(measured, unit) : ''}
            aria-invalid={!!error}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
            className="h-7 w-24 rounded border border-line bg-canvas px-2 text-fg outline-none focus:border-accent aria-invalid:border-red-500"
          />
          <Button type="submit" variant="primary">
            Aplicar
          </Button>
          <Button type="button" onClick={endCalibration}>
            Cancelar
          </Button>
          {error && (
            <span role="alert" className="text-red-400">
              {error}
            </span>
          )}
        </form>
      )}
    </div>
  );
}
