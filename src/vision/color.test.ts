import { describe, expect, it } from 'vitest';
import { CANONICAL_RGB, RGB, STANDARD_ORIENTATIONS, classify, nameCenters, rgbToLab, sampleGrid } from './color';
import { COLORS } from '../core/colors';

const shade = ([r, g, b]: RGB, k: number): RGB => [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k)];

describe('reconocimiento de color', () => {
  it('clasifica colores canónicos con sombra y con brillo', () => {
    for (const c of COLORS) {
      for (const k of [0.6, 0.8, 1, 1.1]) expect(classify(rgbToLab(shade(CANONICAL_RGB[c], k)), {})).toBe(c);
    }
  });
  it('se calibra con los centros reales (luz cálida de interior)', () => {
    const warm = (x: RGB): RGB => [Math.min(255, x[0] * 1.1), x[1] * 0.95, x[2] * 0.7];
    const refs = Object.fromEntries(COLORS.map((c) => [c, rgbToLab(warm(CANONICAL_RGB[c]))]));
    for (const c of COLORS) expect(classify(rgbToLab(shade(warm(CANONICAL_RGB[c]), 0.85)), refs)).toBe(c);
  });
  it('da nombres distintos a los 6 centros en cualquier orientación del cubo', () => {
    for (const order of STANDARD_ORIENTATIONS) {
      expect(nameCenters(order.map((c) => rgbToLab(shade(CANONICAL_RGB[c], 0.9))))).toEqual(order);
    }
  });
  it('muestrea una cuadrícula 3×3 en orden fila a fila', () => {
    const W = 90, data = new Uint8ClampedArray(W * W * 4);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const cell = Math.floor(y / 30) * 3 + Math.floor(x / 30);
      const i = (y * W + x) * 4; data[i] = cell * 20; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 255;
    }
    expect(sampleGrid(data, W, 0, 0, W).map((p) => p[0])).toEqual([0, 20, 40, 60, 80, 100, 120, 140, 160]);
  });
});
