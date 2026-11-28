import { FACES, Face } from './geometry';
import { Move, applyMovesStr, moveToString } from './moves';

/**
 * Verificación real de un paso: compara la cara que mira al niño (F), fotografiada o marcada,
 * con lo esperado. Si no coincide, busca qué giro único explica lo que se ve.
 */
export type Diagnosis =
  | { kind: 'ok' }
  | { kind: 'not-done' }
  | { kind: 'wrong-move'; actual: Move; actualState: string }
  | { kind: 'unknown' };

/** Cara que sirve para comprobar un giro: la de atrás no cambia la cara F, así que se mira la de arriba. */
export const checkFaceFor = (m: Move): Face => (m.face === 'B' ? 'U' : 'F');
export const faceSlice = (state: string, face: Face) => state.slice(FACES.indexOf(face) * 9, FACES.indexOf(face) * 9 + 9);

export function diagnoseFront(prevState: string, expected: Move, observedFront: string): Diagnosis {
  return diagnose(prevState, expected, observedFront, 'F');
}

export function diagnose(prevState: string, expected: Move, observedFront: string, face: Face): Diagnosis {
  const frontOf = (s: string) => faceSlice(s, face);
  const expectedState = applyMovesStr(prevState, [expected]);
  const prevFront = frontOf(prevState);
  const expFront = frontOf(expectedState);
  if (observedFront === expFront) return { kind: 'ok' };
  if (observedFront === prevFront) return { kind: 'not-done' };

  const candidates: { move: Move; state: string }[] = [];
  for (const face of FACES as Face[]) {
    for (const turns of [1, 2, 3] as const) {
      const m: Move = { face, turns };
      if (moveToString(m) === moveToString(expected)) continue;
      const st = applyMovesStr(prevState, [m]);
      if (frontOf(st) === observedFront) candidates.push({ move: m, state: st });
    }
  }
  // Solo aceptamos un diagnóstico si es único y el giro cambia la cara F (si no, no es distinguible).
  if (candidates.length === 1) return { kind: 'wrong-move', actual: candidates[0].move, actualState: candidates[0].state };
  return { kind: 'unknown' };
}
