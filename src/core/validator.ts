import { COLORS, COLOR_ES, ColorState, colorsToFaceString } from './colors';
import { FACES } from './geometry';

// Tablas de Kociemba (idénticas a las de cubejs): facelets de cada esquina y arista.
export const CORNER_FACELETS = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11], [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
export const CORNER_COLORS = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
export const EDGE_FACELETS = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25], [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
export const EDGE_COLORS = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export type ValidationCode =
  | 'incomplete' | 'centers' | 'count' | 'bad-corner' | 'bad-edge' | 'duplicate-corner' | 'duplicate-edge'
  | 'corner-twist' | 'edge-flip' | 'parity';

export interface ValidationError { code: ValidationCode; message: string; facelets: number[] }
export interface ValidationResult { ok: boolean; errors: ValidationError[]; faceString?: string }

function parity(p: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) s ^= 1;
  return s;
}

/** CubeValidator: comprueba que el estado escaneado sea un cubo 3×3 físicamente posible. */
export function validateColors(s: ColorState): ValidationResult {
  const errors: ValidationError[] = [];
  const missing = s.flatMap((c, i) => (c ? [] : [i]));
  if (s.length !== 54 || missing.length) {
    return { ok: false, errors: [{ code: 'incomplete', message: 'Faltan casillas por rellenar.', facelets: missing }] };
  }
  const centers = FACES.map((_, fi) => s[fi * 9 + 4]!);
  if (new Set(centers).size !== 6) {
    return {
      ok: false,
      errors: [{
        code: 'centers',
        message: 'Los seis centros deben tener seis colores distintos. Revisa el centro de cada cara.',
        facelets: FACES.map((_, fi) => fi * 9 + 4),
      }],
    };
  }
  for (const c of COLORS) {
    const idx = s.flatMap((x, i) => (x === c ? [i] : []));
    if (idx.length !== 9) {
      errors.push({
        code: 'count',
        message: `El color ${COLOR_ES[c]} aparece ${idx.length} veces y debería aparecer 9.`,
        facelets: idx.length > 9 ? idx.filter((i) => i % 9 !== 4) : [],
      });
    }
  }
  if (errors.length) return { ok: false, errors };

  const str = colorsToFaceString(s)!;
  return { ...validateFaceString(str), faceString: str };
}

/** Validación de legalidad física sobre la cadena de letras URFDLB. */
export function validateFaceString(str: string): ValidationResult {
  const errors: ValidationError[] = [];
  const cp: number[] = [], co: number[] = [], ep: number[] = [], eo: number[] = [];

  for (let i = 0; i < 8; i++) {
    const fl = CORNER_FACELETS[i];
    let ori = 0;
    while (ori < 3 && str[fl[ori]] !== 'U' && str[fl[ori]] !== 'D') ori++;
    const c1 = str[fl[(ori + 1) % 3]], c2 = str[fl[(ori + 2) % 3]];
    const j = ori < 3 ? CORNER_COLORS.findIndex((cc) => cc[1] === c1 && cc[2] === c2) : -1;
    if (j < 0) {
      errors.push({ code: 'bad-corner', message: 'Hay una esquina con una mezcla de colores que no existe en un cubo.', facelets: fl });
      continue;
    }
    cp[i] = j; co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const [a, b] = EDGE_FACELETS[i];
    let found = false;
    for (let j = 0; j < 12; j++) {
      if (str[a] === EDGE_COLORS[j][0] && str[b] === EDGE_COLORS[j][1]) { ep[i] = j; eo[i] = 0; found = true; break; }
      if (str[a] === EDGE_COLORS[j][1] && str[b] === EDGE_COLORS[j][0]) { ep[i] = j; eo[i] = 1; found = true; break; }
    }
    if (!found) errors.push({ code: 'bad-edge', message: 'Hay una arista (pieza de dos colores) con una mezcla que no existe.', facelets: [a, b] });
  }
  if (errors.length) return { ok: false, errors };

  const dupC = cp.flatMap((j, i) => (cp.indexOf(j) !== i ? [i] : []));
  if (dupC.length) {
    const all = cp.flatMap((j, i) => (dupC.some((d) => cp[d] === j) ? [i] : []));
    errors.push({ code: 'duplicate-corner', message: 'Hay dos esquinas con los mismos colores; alguna casilla está mal.', facelets: all.flatMap((i) => CORNER_FACELETS[i]) });
  }
  const dupE = ep.flatMap((j, i) => (ep.indexOf(j) !== i ? [i] : []));
  if (dupE.length) {
    const all = ep.flatMap((j, i) => (dupE.some((d) => ep[d] === j) ? [i] : []));
    errors.push({ code: 'duplicate-edge', message: 'Hay dos aristas con los mismos colores; alguna casilla está mal.', facelets: all.flatMap((i) => EDGE_FACELETS[i]) });
  }
  if (errors.length) return { ok: false, errors };

  if (co.reduce((a, b) => a + b, 0) % 3 !== 0) {
    errors.push({ code: 'corner-twist', message: 'Una esquina parece girada sobre sí misma. Puede ser una casilla mal leída o una pieza retorcida.', facelets: [] });
  }
  if (eo.reduce((a, b) => a + b, 0) % 2 !== 0) {
    errors.push({ code: 'edge-flip', message: 'Una arista parece dada la vuelta. Puede ser una casilla mal leída o una pieza montada al revés.', facelets: [] });
  }
  if (parity(cp) !== parity(ep)) {
    errors.push({ code: 'parity', message: 'Dos piezas parecen intercambiadas. Revisa los colores de las fotos.', facelets: [] });
  }
  return { ok: errors.length === 0, errors };
}
