import { COLORS, ColorName } from '../core/colors';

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

/** Distancia con menos peso en la luminosidad: sombras y reflejos cambian sobre todo L. */
export function labDistance(a: Lab, b: Lab): number {
  return Math.sqrt(0.35 * (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

/** Referencias genéricas (cámara típica) usadas solo antes de conocer los centros reales. */
export const CANONICAL_RGB: Record<ColorName, RGB> = {
  white: [225, 228, 225], yellow: [215, 205, 40], red: [180, 25, 35], orange: [235, 110, 25], blue: [20, 80, 190], green: [20, 150, 70],
};
export const CANONICAL_LAB = Object.fromEntries(COLORS.map((c) => [c, rgbToLab(CANONICAL_RGB[c])])) as Record<ColorName, Lab>;

export function classify(lab: Lab, refs: Partial<Record<ColorName, Lab>>): ColorName {
  let best: ColorName = 'white', bd = Infinity;
  for (const c of COLORS) {
    const r = refs[c] ?? CANONICAL_LAB[c];
    const d = labDistance(lab, r);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}
const PERMS = permutations(COLORS);

/** Asigna un nombre de color distinto a cada uno de los 6 centros (mínimo coste global). */
export function nameCenters(centerLabs: Lab[]): ColorName[] {
  let best = PERMS[0], bc = Infinity;
  for (const p of PERMS) {
    let c = 0;
    for (let i = 0; i < 6; i++) c += labDistance(centerLabs[i], CANONICAL_LAB[p[i]]);
    if (c < bc) { bc = c; best = p; }
  }
  return best;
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
