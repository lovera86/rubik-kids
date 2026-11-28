import { FACELETS, FACE_NORMAL, Face, dot, faceletAt, rot90 } from './geometry';

/** Un giro de cuarto de vuelta o media vuelta en notación técnica (solo uso interno, nunca se enseña al niño). */
export interface Move { face: Face; turns: 1 | 2 | 3 } // 1 = horario, 3 = antihorario, 2 = media vuelta

/** perm[i] = índice de origen cuyo contenido acaba en i tras un giro horario de la cara. */
function buildQuarterPerm(face: Face): number[] {
  const a = FACE_NORMAL[face];
  const perm = Array.from({ length: 54 }, (_, i) => i);
  for (const f of FACELETS) {
    if (dot(f.pos, a) !== 1) continue; // no pertenece a la capa
    const dest = faceletAt(rot90(f.pos, a, -1), rot90(f.normal, a, -1));
    perm[dest] = f.index;
  }
  return perm;
}

const QUARTER: Record<Face, number[]> = Object.fromEntries(
  (['U', 'R', 'F', 'D', 'L', 'B'] as Face[]).map((f) => [f, buildQuarterPerm(f)]),
) as Record<Face, number[]>;

export function applyQuarter<T>(state: readonly T[], face: Face): T[] {
  const p = QUARTER[face];
  return p.map((src) => state[src]);
}

export function applyMove<T>(state: readonly T[], m: Move): T[] {
  let s = state.slice();
  for (let i = 0; i < m.turns; i++) s = applyQuarter(s, m.face);
  return s;
}

export function applyMoves<T>(state: readonly T[], ms: readonly Move[]): T[] {
  return ms.reduce<T[]>((s, m) => applyMove(s, m), state.slice());
}

export const invertMove = (m: Move): Move => ({ face: m.face, turns: (4 - m.turns) as 1 | 2 | 3 });

export function parseMoves(s: string): Move[] {
  return s.trim().split(/\s+/).filter(Boolean).map((tok) => {
    const face = tok[0] as Face;
    if (!'URFDLB'.includes(face)) throw new Error(`Movimiento desconocido: ${tok}`);
    const suf = tok.slice(1);
    const turns = suf === '' ? 1 : suf === '2' ? 2 : suf === "'" ? 3 : NaN;
    if (Number.isNaN(turns)) throw new Error(`Movimiento desconocido: ${tok}`);
    return { face, turns: turns as 1 | 2 | 3 };
  });
}

export const moveToString = (m: Move) => m.face + (m.turns === 1 ? '' : m.turns === 2 ? '2' : "'");

/** Estado resuelto como cadena de letras de cara (54). */
export const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

export const applyMovesStr = (state: string, ms: readonly Move[]) => applyMoves(state.split(''), ms).join('');

export function isSolvedStr(state: string): boolean {
  for (let f = 0; f < 6; f++) {
    const c = state[f * 9 + 4];
    for (let k = 0; k < 9; k++) if (state[f * 9 + k] !== c) return false;
  }
  return true;
}
