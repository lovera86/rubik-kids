import { describe, expect, it } from 'vitest';
import { FACELETS } from './geometry';
import { dragToMove } from './drag';
import { SOLVED, applyMovesStr } from './moves';

const idx = (face: string, row: number, col: number) => FACELETS.find((f) => f.face === face && f.row === row && f.col === col)!.index;

describe('cubo de juguete: arrastrar una pegatina', () => {
  it('columna derecha de la cara delantera hacia arriba = R', () => {
    expect(dragToMove(idx('F', 1, 2), [0, 1, 0])).toEqual({ face: 'R', turns: 1 });
    expect(dragToMove(idx('F', 1, 2), [0, -1, 0])).toEqual({ face: 'R', turns: 3 });
  });
  it('fila de arriba de la cara delantera hacia la izquierda = U', () => {
    expect(dragToMove(idx('F', 0, 1), [-1, 0, 0])).toEqual({ face: 'U', turns: 1 });
  });
  it('columna izquierda hacia abajo = L, fila de abajo a la derecha = D', () => {
    expect(dragToMove(idx('F', 1, 0), [0, -1, 0])).toEqual({ face: 'L', turns: 1 });
    expect(dragToMove(idx('F', 2, 1), [1, 0, 0])).toEqual({ face: 'D', turns: 1 });
  });
  it('la capa del medio no hace nada', () => {
    expect(dragToMove(idx('F', 1, 1), [0, 1, 0])).toBeNull();
  });
  it('la pegatina arrastrada acaba donde iba el dedo (comprobado con el motor)', () => {
    // Marcamos una pegatina y comprobamos que, tras el giro, está en la cara hacia la que se arrastró.
    for (const f of FACELETS) for (const t of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as [number, number, number][]) {
      const m = dragToMove(f.index, t);
      if (!m) continue;
      const marked = SOLVED.split('').map((_, i) => (i === f.index ? 'X' : '.')).join('');
      const after = applyMovesStr(marked, [m]).indexOf('X');
      const g = FACELETS[after];
      // se ha desplazado en la dirección t (su posición avanza en t, o pasa a la cara de al lado en t)
      const moved = g.pos.map((v, k) => v - f.pos[k]);
      const progressed = moved[0] * t[0] + moved[1] * t[1] + moved[2] * t[2] > 0 || (g.normal[0] === t[0] && g.normal[1] === t[1] && g.normal[2] === t[2]);
      expect(progressed).toBe(true);
    }
  });
});
