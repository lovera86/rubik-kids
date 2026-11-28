import { afterAll, describe, expect, it } from 'vitest';
import { ColorName, faceStringToColors } from '../core/colors';
import { SOLVED, applyMovesStr, parseMoves } from '../core/moves';
import { RGB, applyNeutral } from './color';
import { assembleCube, isSameFace, rotGrid, rotGridCW } from './videoScan';

const SCHEME = { U: 'white', R: 'red', F: 'green', D: 'yellow', L: 'orange', B: 'blue' } as const;
let seed = 99;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const jitter = ([r, g, b]: RGB, k: number): RGB => [r * k + (rand() - 0.5) * 14, g * k + (rand() - 0.5) * 14, b * k + (rand() - 0.5) * 14].map((x) => Math.max(0, Math.min(255, x))) as RGB;
const WARM: Record<ColorName, RGB> = {
  white: [235, 220, 190], yellow: [230, 200, 40], red: [215, 70, 35], orange: [240, 125, 30], blue: [40, 80, 150], green: [60, 150, 70],
};

/** Simula lo que ve la cámara: caras en orden aleatorio y cada una girada al azar. */
function film(truth: ColorName[], palette: Record<ColorName, RGB>): RGB[][] {
  const order = [0, 1, 2, 3, 4, 5].sort(() => rand() - 0.5);
  return order.map((f) => rotGrid(truth.slice(f * 9, f * 9 + 9), Math.floor(rand() * 4)).map((c) => jitter(palette[c], 0.8 + rand() * 0.3)));
}

describe('escaneo por vídeo', () => {
  afterAll(() => applyNeutral('white'));

  it('girar una cuadrícula 4 veces la deja igual', () => {
    const g = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    expect(rotGridCW(g)).toEqual([6, 3, 0, 7, 4, 1, 8, 5, 2]);
    expect(rotGrid(g, 4)).toEqual(g);
  });

  it('reconstruye el cubo con caras en cualquier orden y giro (luz cálida)', () => {
    for (const alg of ["R U F' L2 D B' U2 R'", "F2 L' D R U' B2 L F", "U R2 F B' L D2 R' U' F L2 B", "R U R' U'"]) {
      const truth = faceStringToColors(applyMovesStr(SOLVED, parseMoves(alg)), { ...SCHEME });
      const r = assembleCube(film(truth, WARM));
      expect(r.valid).toBe(true);
      expect(r.colors).toEqual(truth);
    }
  });

  it('funciona con un cubo NEGRO en lugar de blanco', () => {
    applyNeutral('black');
    const dark = { ...WARM, white: [35, 33, 36] as RGB };
    for (const alg of ["R U F' L2 D B' U2 R'", "B2 D' L F2 U R' D2"]) {
      const truth = faceStringToColors(applyMovesStr(SOLVED, parseMoves(alg)), { ...SCHEME });
      const r = assembleCube(film(truth, dark));
      expect(r.valid).toBe(true);
      expect(r.colors).toEqual(truth);
    }
  });
});

describe('ambigüedad', () => {
  it('no avisa de ambigüedad en cubos mezclados normales', () => {
    applyNeutral('white');
    for (const alg of ["F2 L' D R U' B2 L F U2 R", "R U F' L2 D B' U2 R' F2 L", "D' F R2 U L' B D2"]) {
      const truth = faceStringToColors(applyMovesStr(SOLVED, parseMoves(alg)), { ...SCHEME });
      const r = assembleCube(film(truth, WARM));
      expect(r.colors).toEqual(truth);
      expect(r.ambiguous).toBe(false);
    }
  });
});

describe('caras repetidas', () => {
  it('reconoce la misma cara girada y no confunde negro con azul oscuro', () => {
    const face: RGB[] = [[30, 30, 34], [40, 60, 120], [200, 60, 40], [30, 30, 34], [32, 31, 35], [60, 140, 70], [230, 200, 40], [30, 30, 34], [40, 60, 120]];
    expect(isSameFace(face, rotGrid(face, 1).map((c) => c.map((x) => x + 4) as RGB))).toBe(true);
    const other: RGB[] = [[40, 60, 120], [40, 60, 120], [30, 30, 34], [200, 60, 40], [35, 55, 110], [230, 200, 40], [60, 140, 70], [30, 30, 34], [200, 60, 40]];
    expect(isSameFace(face, other)).toBe(false);
  });
});

describe('correcciones a mano durante el escaneo', () => {
  it('una casilla corregida manda sobre lo que ve la cámara', () => {
    applyNeutral('white');
    const truth = faceStringToColors(applyMovesStr(SOLVED, parseMoves("R U F' L2 D B'")), { ...SCHEME });
    const faces = [0, 1, 2, 3, 4, 5].map((f) => truth.slice(f * 9, f * 9 + 9));
    // La cámara ve mal una casilla roja: la lee como naranja pura
    const caps = faces.map((g) => g.map((c) => WARM[c]));
    const f = faces.findIndex((g) => g.some((c, i) => i !== 4 && c === 'red'));
    const k = faces[f].findIndex((c, i) => i !== 4 && c === 'red');
    caps[f][k] = WARM.orange;
    const fixes = faces.map(() => Array(9).fill(null) as (ColorName | null)[]);
    fixes[f][k] = 'red';
    const r = assembleCube(caps, fixes);
    expect(r.colors).toEqual(truth);
    expect(r.fixed.filter(Boolean).length).toBe(1);
  });
});

describe('negro frente a azul oscuro', () => {
  it('un azul oscuro no se toma por negro, y un negro aclarado por la cámara sigue siendo negro', async () => {
    const { classify, rgbToLab } = await import('./color');
    applyNeutral('black');
    for (const b of [[20, 40, 90], [25, 45, 100], [15, 30, 70], [30, 55, 110]] as RGB[]) expect(classify(rgbToLab(b), {})).toBe('blue');
    for (const k of [[30, 30, 34], [55, 55, 60], [20, 20, 25], [70, 70, 78]] as RGB[]) expect(classify(rgbToLab(k), {})).toBe('white');
    applyNeutral('white');
  });
});
