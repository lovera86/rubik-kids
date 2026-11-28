import Cube from 'cubejs';
import { Move, applyMovesStr, isSolvedStr, parseMoves } from './moves';
import { validateFaceString } from './validator';

/**
 * Solver: envuelve la implementación de Kociemba (dos fases) de la librería cubejs.
 * Nunca se devuelve una solución sin verificarla con nuestro propio motor de giros.
 */
let ready = false;
export function initSolver() {
  if (!ready) { Cube.initSolver(); ready = true; }
}

export type SolveResult =
  | { ok: true; moves: Move[] }
  | { ok: false; reason: 'invalid' | 'no-solution' | 'verify-failed'; message: string };

export function solveFaceString(str: string): SolveResult {
  const v = validateFaceString(str);
  if (!v.ok) return { ok: false, reason: 'invalid', message: v.errors[0]?.message ?? 'Cubo no válido' };
  if (isSolvedStr(str)) return { ok: true, moves: [] };
  initSolver();
  let raw: string;
  try {
    raw = Cube.fromString(str).solve();
  } catch {
    return { ok: false, reason: 'no-solution', message: 'No se ha encontrado solución.' };
  }
  const moves = parseMoves(raw ?? '');
  if (!isSolvedStr(applyMovesStr(str, moves))) {
    return { ok: false, reason: 'verify-failed', message: 'La solución calculada no resuelve el cubo; no se mostrará.' };
  }
  return { ok: true, moves };
}
