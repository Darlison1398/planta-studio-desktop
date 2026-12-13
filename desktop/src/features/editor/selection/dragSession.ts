import type { Vector2d } from 'konva/lib/types';

/**
 * Coordena o arraste de vários elementos selecionados.
 *
 * O Transformer do Konva arrasta todos os nós selecionados juntos, e cada um passaria
 * pelo próprio encaixe na grade, desalinhando a seleção. Aqui só o elemento que o
 * usuário pegou ("primário") encaixa; os outros seguem exatamente o mesmo deslocamento.
 * Posições em px absolutos da tela (como o Konva usa em dragBoundFunc).
 */
interface Session {
  primaryId: string;
  starts: Map<string, Vector2d>;
  delta: Vector2d;
}

let pressedId: string | null = null;
let session: Session | null = null;

export const dragSession = {
  /** Chamado ao pressionar o botão sobre um elemento. */
  press(id: string) {
    pressedId = id;
  },

  /** Chamado no início do arraste de cada nó; só o pressionado abre a sessão. */
  begin(id: string, positions: Map<string, Vector2d>) {
    if (id !== pressedId) return;
    session = { primaryId: id, starts: positions, delta: { x: 0, y: 0 } };
  },

  /** Posição final de um nó durante o arraste. `snap` só se aplica ao primário. */
  bound(id: string, pos: Vector2d, snap: (pos: Vector2d) => Vector2d): Vector2d {
    if (!session) return snap(pos);
    const start = session.starts.get(id);
    if (!start) return pos;
    if (id === session.primaryId) {
      const snapped = snap(pos);
      session.delta = { x: snapped.x - start.x, y: snapped.y - start.y };
      return snapped;
    }
    return { x: start.x + session.delta.x, y: start.y + session.delta.y };
  },

  /** Fim do arraste de um nó; devolve true para o primário (que deve registrar a mudança). */
  end(id: string): boolean {
    const isPrimary = session?.primaryId === id;
    if (isPrimary) {
      session = null;
      pressedId = null;
    }
    return isPrimary;
  },
};
