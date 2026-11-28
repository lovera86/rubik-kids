import { COLORS, ColorName, Neutral, setNeutral } from '../core/colors';
import { FACES, FACE_NORMAL, rot90 } from '../core/geometry';

/**
 * ColorRecognition: clasificación de color de cada casilla.
 * Se trabaja en espacio CIELAB y se calibra con los centros fotografiados del propio cubo
 * (mismas condiciones de luz), que es lo más fiable sin red neuronal.
 */
export type RGB = [number, number, number];
export type Lab = [number, number, number];

function srgbToLinear(c: number) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export function rgbToLab([r, g, b]: RGB): Lab {
  const R = srgbToLinear(r), G = srgbToLinear(g), B = srgbToLinear(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(X), fy = f(Y), fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/**
 * Distancia centrada en el TONO: sombras, reflejos y la exposición de la cámara cambian sobre todo
 * la luminosidad y la saturación, pero poco el tono. Rojo y naranja se separan sobre todo por tono.
 */
export function labDistance(a: Lab, b: Lab): number {
  const dL = a[0] - b[0];
  const C1 = Math.hypot(a[1], a[2]), C2 = Math.hypot(b[1], b[2]);
  const dC = C1 - C2;
  const da = a[1] - b[1], db = a[2] - b[2];
  const dH2 = Math.max(0, da * da + db * db - dC * dC);
  return Math.sqrt(0.3 * dL * dL + 0.6 * dC * dC + 2.2 * dH2);
}

let NEUTRAL: Neutral = 'white';

/**
 * Distancia de una casilla al color `name` (con referencia `ref`). Igual que labDistance salvo para el
 * NEGRO: con la cámara del móvil el negro sale más o menos claro según la exposición, pero nunca tiene
 * color. Por eso para el negro casi no cuenta la claridad (solo si es mucho más clara) y cuenta mucho la
 * saturación: así un azul oscuro no se toma por negro.
 */
export function colorDistance(lab: Lab, ref: Lab, name: ColorName): number {
  if (name !== 'white' || NEUTRAL !== 'black') return labDistance(lab, ref);
  const brighter = Math.max(0, lab[0] - ref[0] - 15);
  const C = Math.hypot(lab[1], lab[2]), Cr = Math.hypot(ref[1], ref[2]);
  const dC = Math.max(0, C - Cr);
  return Math.sqrt(0.3 * brighter * brighter + 1.8 * dC * dC);
}

/** Referencias genéricas (cámara típica) usadas solo antes de conocer los centros reales. */
export const CANONICAL_RGB: Record<ColorName, RGB> = {
  white: [225, 228, 225], yellow: [215, 205, 40], red: [180, 25, 35], orange: [235, 110, 25], blue: [20, 80, 190], green: [20, 150, 70],
};
export const CANONICAL_LAB = Object.fromEntries(COLORS.map((c) => [c, rgbToLab(CANONICAL_RGB[c])])) as Record<ColorName, Lab>;

/** Cambia el color de la cara neutra (blanca o negra) en reconocimiento y en pantalla. */
export function applyNeutral(n: Neutral) {
  setNeutral(n);
  NEUTRAL = n;
  CANONICAL_RGB.white = n === 'black' ? [38, 38, 42] : [225, 228, 225];
  CANONICAL_LAB.white = rgbToLab(CANONICAL_RGB.white);
}

export function classify(lab: Lab, refs: Partial<Record<ColorName, Lab>>): ColorName {
  let best: ColorName = 'white', bd = Infinity;
  for (const c of COLORS) {
    const r = refs[c] ?? CANONICAL_LAB[c];
    const d = colorDistance(lab, r, c);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}
const PERMS = permutations(COLORS);

/** Esquema de colores estándar: blanco arriba y verde delante ⇒ rojo a la derecha. */
const WESTERN: ColorName[] = ['white', 'red', 'green', 'yellow', 'orange', 'blue']; // orden U R F D L B

/** Las 24 formas de sujetar un cubo estándar (giros, nunca reflejos). */
export const STANDARD_ORIENTATIONS: ColorName[][] = (() => {
  const key = (x: ColorName[]) => x.join(',');
  const seen = new Map<string, ColorName[]>([[key(WESTERN), WESTERN]]);
  const queue = [WESTERN];
  const faceOf = (n: number[]) => FACES.findIndex((f) => FACE_NORMAL[f].every((v, i) => v === n[i]));
  while (queue.length) {
    const cur = queue.shift()!;
    for (const axis of [FACE_NORMAL.R, FACE_NORMAL.U]) {
      const next: ColorName[] = Array(6);
      FACES.forEach((f, i) => { next[faceOf(rot90(FACE_NORMAL[f], axis, -1))] = cur[i]; });
      if (!seen.has(key(next))) { seen.set(key(next), next); queue.push(next); }
    }
  }
  return [...seen.values()];
})();

const cost = (labs: Lab[], names: ColorName[]) => names.reduce((acc, n, i) => acc + colorDistance(labs[i], CANONICAL_LAB[n], n), 0);

/**
 * Nombra los 6 centros (orden U R F D L B). Primero se buscan entre las 24 orientaciones de un cubo
 * estándar: así rojo y naranja (caras opuestas) nunca se intercambian, porque su posición queda fijada
 * por dónde están blanco/amarillo y azul/verde. Solo si el cubo no encaja en absoluto con el esquema
 * estándar se permite cualquier asignación.
 */
export function nameCenters(centerLabs: Lab[]): ColorName[] {
  let bestStd = STANDARD_ORIENTATIONS[0], cs = Infinity;
  for (const o of STANDARD_ORIENTATIONS) { const c = cost(centerLabs, o); if (c < cs) { cs = c; bestStd = o; } }
  let bestAny = PERMS[0], ca = Infinity;
  for (const p of PERMS) { const c = cost(centerLabs, p); if (c < ca) { ca = c; bestAny = p; } }
  // Si la única diferencia es rojo↔naranja, manda el esquema (es justo la confusión que queremos evitar).
  const swapRO = (n: ColorName) => (n === 'red' ? 'orange' : n === 'orange' ? 'red' : n);
  if (bestAny.every((n, i) => swapRO(n) === bestStd[i] || n === bestStd[i])) return bestStd;
  return cs <= ca * 1.6 + 30 ? bestStd : bestAny;
}

/** Mediana por canal de una región de la imagen. */
export function medianRGB(data: Uint8ClampedArray, width: number, x0: number, y0: number, w: number, h: number): RGB {
  const rs: number[] = [], gs: number[] = [], bs: number[] = [];
  const step = Math.max(1, Math.floor(Math.min(w, h) / 12));
  for (let y = Math.floor(y0); y < y0 + h; y += step) {
    for (let x = Math.floor(x0); x < x0 + w; x += step) {
      const i = (y * width + x) * 4;
      rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]);
    }
  }
  const med = (a: number[]) => { a.sort((p, q) => p - q); return a[Math.floor(a.length / 2)] ?? 0; };
  return [med(rs), med(gs), med(bs)];
}

/** Muestrea las 9 casillas de un recorte cuadrado (la guía de la cámara). Fila a fila, de arriba-izquierda. */
export function sampleGrid(data: Uint8ClampedArray, width: number, cropX: number, cropY: number, side: number): RGB[] {
  const cell = side / 3, inner = cell * 0.45, pad = (cell - inner) / 2;
  const out: RGB[] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    out.push(medianRGB(data, width, cropX + c * cell + pad, cropY + r * cell + pad, inner, inner));
  }
  return out;
}
