import { Link } from 'lucide-react';
import { roomChanged, type Command } from '@/domain/commands/commands';
import { ROOM_COLORS, type RoomColor, type RoomElement } from '@/domain/model/elements';
import { labelPoint, perimeter, polygonArea } from '@/domain/rooms/polygon';
import { faceAt, roomPolygon } from '@/domain/rooms/rooms';
import { formatArea } from '@/domain/units/area';
import { formatLength } from '@/domain/units/length';
import { WallError } from '@/domain/walls/errors';
import { Button } from '@/components/ui/Button';
import { ColorChoice } from '@/components/ui/ColorChoice';
import { WALL_PAINTS } from '@/domain/scene3d/palettes';
import { view3dTheme } from '@/features/view3d/theme';
import { TextField } from '@/components/ui/TextField';
import { canvasTheme } from '@/features/editor/canvas/canvasTheme';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { PropertySection } from './PropertySection';

const NAME_SUGGESTIONS = [
  'Sala',
  'Cozinha',
  'Quarto',
  'Banheiro',
  'Área de serviço',
  'Varanda',
  'Garagem',
  'Circulação',
];

const COLOR_NAMES: Record<RoomColor, string> = {
  neutral: 'Neutro',
  sand: 'Areia',
  sage: 'Verde',
  sky: 'Azul',
  rose: 'Rosa',
  lavender: 'Lilás',
};

function tryExecute(command: Command): string | null {
  try {
    useDocumentStore.getState().execute(command);
    return null;
  } catch (error) {
    if (error instanceof WallError) return error.message;
    throw error;
  }
}

/** Propriedades de um ambiente: nome, cor do piso, área útil e perímetro, vínculo com paredes. */
export function RoomProperties({ room }: { room: RoomElement }) {
  const document = useDocumentStore((s) => s.document);
  const unit = document.settings.displayUnit;
  const polygon = roomPolygon(document, room);
  const linked = room.boundary.kind === 'walls';

  const rename = (name: string) => tryExecute(roomChanged(room.id, { name }, 'Renomear ambiente'));

  const relink = () => {
    const cycle = faceAt(document, labelPoint(polygon));
    const error = cycle
      ? tryExecute(
          roomChanged(room.id, { boundary: { kind: 'walls', nodeIds: cycle } }, 'Religar ambiente'),
        )
      : 'Não há região fechada por paredes neste lugar.';
    if (error) {
      useNotificationStore
        .getState()
        .notify({ kind: 'error', title: 'Não foi possível religar', description: error });
    }
  };

  return (
    <>
      <PropertySection title="Ambiente">
        <TextField label="Nome" shortLabel="Aa" value={room.name} onCommit={rename} />
        <div className="flex flex-wrap gap-1" role="group" aria-label="Sugestões de nome">
          {NAME_SUGGESTIONS.map((name) => (
            <button
              key={name}
              type="button"
              className="rounded border border-line px-1.5 py-0.5 text-[11px] text-muted hover:bg-hover hover:text-fg"
              onClick={() => {
                rename(name);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </PropertySection>
      <PropertySection title="Cor do piso">
        <div className="flex gap-1.5" role="radiogroup" aria-label="Cor do piso">
          {ROOM_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={room.color === color}
              aria-label={COLOR_NAMES[color]}
              title={COLOR_NAMES[color]}
              className={`size-6 rounded border ${room.color === color ? 'border-accent outline-2 outline-accent' : 'border-line'}`}
              style={{ background: canvasTheme.roomFill[color] }}
              onClick={() => {
                tryExecute(roomChanged(room.id, { color }, 'Cor do ambiente'));
              }}
            />
          ))}
        </div>
      </PropertySection>
      <PropertySection title="Paredes (vista 3D)">
        {linked ? (
          <ColorChoice
            label="Cor das paredes"
            value={room.wallColor}
            defaultHex={view3dTheme.material.wall}
            palette={WALL_PAINTS}
            onChange={(wallColor) => {
              tryExecute(roomChanged(room.id, { wallColor }, 'Cor das paredes'));
            }}
          />
        ) : (
          <p className="text-[11px] text-muted">
            Só ambientes ligados às paredes pintam as paredes.
          </p>
        )}
      </PropertySection>
      <PropertySection title="Medidas">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <dt className="text-muted">Área útil</dt>
          <dd aria-label="Área útil">{formatArea(polygonArea(polygon))}</dd>
          <dt className="text-muted">Perímetro</dt>
          <dd aria-label="Perímetro">{formatLength(perimeter(polygon), unit)}</dd>
        </dl>
      </PropertySection>
      <PropertySection title="Contorno">
        {linked ? (
          <p className="text-[11px] text-muted">
            Ligado às paredes: acompanha quando elas mudam. Medidas pela face interna.
          </p>
        ) : (
          <>
            <p className="text-[11px] text-muted">Polígono livre: não acompanha as paredes.</p>
            <Button icon={Link} onClick={relink}>
              Religar às paredes
            </Button>
          </>
        )}
      </PropertySection>
    </>
  );
}
