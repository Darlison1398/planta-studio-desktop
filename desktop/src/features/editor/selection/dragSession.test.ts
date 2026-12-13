import { describe, expect, it } from 'vitest';
import { dragSession } from './dragSession';

const snapTo100 = (p: { x: number; y: number }) => ({
  x: Math.round(p.x / 100) * 100,
  y: Math.round(p.y / 100) * 100,
});

describe('dragSession', () => {
  it('só o primário encaixa; os outros seguem o mesmo deslocamento', () => {
    dragSession.press('a');
    const starts = new Map([
      ['a', { x: 100, y: 100 }],
      ['b', { x: 137, y: 251 }],
    ]);
    dragSession.begin('a', starts);
    dragSession.begin('b', starts); // ignorado: não foi o pressionado

    expect(dragSession.bound('a', { x: 243, y: 160 }, snapTo100)).toEqual({ x: 200, y: 200 });
    expect(dragSession.bound('b', { x: 999, y: 999 }, snapTo100)).toEqual({ x: 237, y: 351 });

    expect(dragSession.end('b')).toBe(false);
    expect(dragSession.end('a')).toBe(true);
  });

  it('sem sessão, apenas aplica o encaixe', () => {
    expect(dragSession.bound('x', { x: 149, y: 51 }, snapTo100)).toEqual({ x: 100, y: 100 });
  });
});
