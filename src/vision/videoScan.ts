import { COLORS, ColorName, ColorState } from '../core/colors';
import { FACES, Face } from '../core/geometry';
import { CORNER_COLORS, CORNER_FACELETS, EDGE_COLORS, EDGE_FACELETS, validateColors } from '../core/validator';
import { CANONICAL_LAB, Lab, RGB, labDistance, rgbToLab } from './color';
import { hungarian, repairWithValidator } from './recognize';

/**
 * Escaneo por VÍDEO: el niño enseña las 6 caras en cualquier orden y girándolas como quiera.
 * Aquí se reconstruye el cubo:
 * 1. Cada centro dice qué cara es (esquema estándar: neutra arriba, verde delante, rojo a la derecha...).
 * 2. Se reparten las 48 casillas restantes con exactamente 8 por color (+ su centro = 9).
 * 3. Se prueba cada uno de los 4 giros posibles de cada cara (4⁶ = 4096 combinaciones) y se elige la que
 *    forma más piezas reales; rojo↔naranja también se prueban cruzados, porque solo uno de los dos da piezas reales.
 * 4. Si aún falta, se reparan las casillas dudosas con el validador.
 */
export const SCHEME_FACE: Record<ColorName, Face> = { white: 'U', red: 'R', green: 'F', yellow: 'D', orange: 'L', blue: 'B' };

/** Giro de una cuadrícula 3×3 un cuarto de vuelta en sentido horario. */
export const rotGridCW = <T,>(g: T[]): T[] => Array.from({ length: 9 }, (_, k) => g[(2 - (k % 3)) * 3 + Math.floor(k / 3)]);
export const rotGrid = <T,>(g: T[], q: number): T[] => { let r = g; for (let i = 0; i < q; i++) r = rotGridCW(r); return r; };

export interface AssembleResult {
  colors: ColorState;
  raw: (RGB | null)[];
  centerLab: Partial<Record<Face, Lab>>;
  valid: boolean;
  /** Más de una forma de encajar las caras da un cubo distinto: conviene que el niño lo confirme. */
  ambiguous: boolean;
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}
const PERMS = permutations(COLORS);

const CORNER_SETS = CORNER_COLORS.map((c) => [c, c.slice(1) + c[0], c.slice(2) + c.slice(0, 2)]);
function pieceScore(letters: string[]): number {
  let n = 0;
  for (const fl of CORNER_FACELETS) {
    const s = fl.map((i) => letters[i]).join('');
    if (CORNER_SETS.some((rots) => rots.includes(s))) n++;
  }
  for (const [a, b] of EDGE_FACELETS) {
    const s = letters[a] + letters[b], r = letters[b] + letters[a];
    if (EDGE_COLORS.includes(s) || EDGE_COLORS.includes(r)) n++;
  }
  return n; // máximo 20
}

export function assembleCube(caps: RGB[][]): AssembleResult {
  if (caps.length !== 6) throw new Error('Hacen falta 6 caras');
  const labs = caps.map((c) => c.map(rgbToLab));
  const centerLabs = labs.map((l) => l[4]);

  // Nombres candidatos para los centros: el mejor reparto y el mismo con rojo↔naranja cruzados.
  let best = PERMS[0], bc = Infinity;
  for (const p of PERMS) {
    const c = p.reduce((acc, n, i) => acc + labDistance(centerLabs[i], CANONICAL_LAB[n]), 0);
    if (c < bc) { bc = c; best = p; }
  }
  const swapRO = (n: ColorName): ColorName => (n === 'red' ? 'orange' : n === 'orange' ? 'red' : n);
  const namings = [best, best.map(swapRO)];

  let top: { score: number; colors: ColorName[]; faceOf: Face[]; rot: number[]; perFace: ColorName[][]; ambiguous: boolean; naming: ColorName[] } | null = null;

  for (const naming of namings) {
    const refs = {} as Record<ColorName, Lab>;
    naming.forEach((n, i) => { refs[n] = centerLabs[i]; });
    // Reparto equilibrado de las 48 casillas no centrales
    const items: [number, number][] = [];
    caps.forEach((_, f) => { for (let k = 0; k < 9; k++) if (k !== 4) items.push([f, k]); });
    const slots = COLORS.flatMap((c) => Array(8).fill(c) as ColorName[]);
    const assign = hungarian(items.map(([f, k]) => slots.map((c) => labDistance(labs[f][k], refs[c]))));
    const perFace: ColorName[][] = caps.map((_, f) => Array.from({ length: 9 }, (_, k) => (k === 4 ? naming[f] : 'white')));
    items.forEach(([f, k], idx) => { perFace[f][k] = slots[assign[idx]]; });

    const faceOf = naming.map((n) => SCHEME_FACE[n]);
    const letterOf = (c: ColorName) => SCHEME_FACE[c];
    const rotated = perFace.map((g) => [0, 1, 2, 3].map((q) => rotGrid(g, q)));
    let bestScore = -1, bestRot: number[] = [], seenColors = new Set<string>();
    const ties: { rot: number[]; colors: ColorName[] }[] = [];
    const rot = [0, 0, 0, 0, 0, 0];
    const letters: string[] = Array(54);
    const colorsArr: ColorName[] = Array(54);
    for (let code = 0; code < 4096; code++) {
      for (let f = 0; f < 6; f++) rot[f] = (code >> (2 * f)) & 3;
      for (let f = 0; f < 6; f++) {
        const base = FACES.indexOf(faceOf[f]) * 9, g = rotated[f][rot[f]];
        for (let k = 0; k < 9; k++) { colorsArr[base + k] = g[k]; letters[base + k] = letterOf(g[k]); }
      }
      const sc = pieceScore(letters);
      if (sc > bestScore) { bestScore = sc; ties.length = 0; }
      if (sc === bestScore && ties.length < 64) ties.push({ rot: rot.slice(), colors: colorsArr.slice() });
    }
    // Entre los empates, solo cuentan los cubos que pasan el validador completo (paridad, orientación...).
    const validTies = ties.filter((t) => validateColors(t.colors).ok);
    const pickTie = validTies[0] ?? ties[0];
    bestRot = pickTie.rot;
    seenColors = new Set((validTies.length ? validTies : ties.slice(0, 1)).map((t) => t.colors.join()));
    if (!top || bestScore > top.score) {
      const colors: ColorName[] = Array(54);
      for (let f = 0; f < 6; f++) {
        const base = FACES.indexOf(faceOf[f]) * 9, g = rotated[f][bestRot[f]];
        for (let k = 0; k < 9; k++) colors[base + k] = g[k];
      }
      top = { score: bestScore, colors, faceOf, rot: bestRot, perFace, ambiguous: seenColors.size > 1, naming };
    }
  }

  // Colocar también las medidas (RGB) en su sitio, para la reparación y para guardar la calibración
  const t = top!;
  const raw: (RGB | null)[] = Array(54).fill(null);
  const labAt: Lab[] = Array(54);
  const centerLab: Partial<Record<Face, Lab>> = {};
  for (let f = 0; f < 6; f++) {
    const base = FACES.indexOf(t.faceOf[f]) * 9;
    const g = rotGrid(caps[f], t.rot[f]), gl = rotGrid(labs[f], t.rot[f]);
    for (let k = 0; k < 9; k++) { raw[base + k] = g[k]; labAt[base + k] = gl[k]; }
    centerLab[t.faceOf[f]] = centerLabs[f];
  }
  const refs = {} as Record<ColorName, Lab>;
  t.naming.forEach((n, i) => { refs[n] = centerLabs[i]; });
  const items = Array.from({ length: 54 }, (_, i) => i).filter((i) => i % 9 !== 4);
  const colors = repairWithValidator(t.colors, items, (i, c) => labDistance(labAt[i], refs[c]));
  return { colors, raw, centerLab, valid: validateColors(colors).ok, ambiguous: t.ambiguous };
}

/** ¿Es esta cara (por su centro) una que ya tenemos? */
export function isSameCenter(a: RGB, b: RGB): boolean {
  return labDistance(rgbToLab(a), rgbToLab(b)) < 18;
}

/** Distancia media entre dos lecturas de 9 casillas (en el mismo orden). */
export function gridDelta(a: RGB[], b: RGB[]): number {
  let s = 0;
  for (let k = 0; k < 9; k++) s += labDistance(rgbToLab(a[k]), rgbToLab(b[k]));
  return s / 9;
}

/**
 * ¿Es la misma cara que otra ya vista, aunque esté girada? Se comparan las 9 casillas en los 4 giros,
 * no solo el centro: así una cara negra y una azul oscura con poca luz no se confunden.
 */
export function isSameFace(a: RGB[], b: RGB[]): boolean {
  return [0, 1, 2, 3].some((q) => gridDelta(rotGrid(a, q), b) < 16);
}
