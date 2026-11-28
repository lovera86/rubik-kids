import { describe, expect, it } from 'vitest';
import { ColorName, faceStringToColors } from '../core/colors';
import { SOLVED, applyMovesStr, parseMoves } from '../core/moves';
import { CANONICAL_RGB, RGB, STANDARD_ORIENTATIONS, nameCenters, rgbToLab } from './color';
import { hungarian, recognizeCube } from './recognize';

const SCHEME = { U: 'white', R: 'red', F: 'green', D: 'yellow', L: 'orange', B: 'blue' } as const;
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const jitter = ([r, g, b]: RGB, k = 1): RGB => [r * k + (rand() - 0.5) * 16, g * k + (rand() - 0.5) * 16, b * k + (rand() - 0.5) * 16].map((x) => Math.max(0, Math.min(255, x))) as RGB;

// Luz cálida de interior: el rojo se acerca al naranja (caso real de confusión).
const WARM: Record<ColorName, RGB> = {
  white: [235, 220, 190], yellow: [230, 200, 40], red: [215, 70, 35], orange: [240, 125, 30], blue: [40, 80, 150], green: [60, 150, 70],
};

describe('reconocimiento del cubo completo', () => {
  it('hay 24 orientaciones estándar', () => {
    expect(STANDARD_ORIENTATIONS.length).toBe(24);
  });

  it('no intercambia los centros rojo y naranja aunque se parezcan', () => {
    // El centro de R (rojo de verdad) se ve anaranjado y el de L (naranja) se ve rojizo.
    const labs = [CANONICAL_RGB.white, [232, 105, 30], CANONICAL_RGB.green, CANONICAL_RGB.yellow, [195, 50, 30], CANONICAL_RGB.blue]
      .map((x) => rgbToLab(x as RGB));
    const names = nameCenters(labs);
    expect(names[1]).toBe('red');
    expect(names[4]).toBe('orange');
  });

  it('la asignación húngara encuentra el mínimo', () => {
    expect(hungarian([[4, 1, 3], [2, 0, 5], [3, 2, 2]])).toEqual([1, 0, 2]);
  });

  it('reconoce cubos mezclados con luz cálida y ruido', () => {
    for (const alg of ["R U F' L2 D B' U2 R'", "F2 L' D R U' B2 L F", "U R2 F B' L D2 R' U'", 'R']) {
      const truth = faceStringToColors(applyMovesStr(SOLVED, parseMoves(alg)), { ...SCHEME });
      const raw = truth.map((c) => jitter(WARM[c], 0.8 + rand() * 0.35));
      const got = recognizeCube(raw, Array(54).fill(null), Array(54).fill(false));
      expect(got).toEqual(truth);
    }
  });

  it('respeta las casillas corregidas a mano', () => {
    const truth = faceStringToColors(applyMovesStr(SOLVED, parseMoves("R U R' U'")), { ...SCHEME });
    const raw = truth.map((c) => jitter(WARM[c]));
    const colors = Array(54).fill(null); const fixed = Array(54).fill(false);
    colors[0] = 'blue'; fixed[0] = true; // corrección (aunque sea errónea) del adulto
    expect(recognizeCube(raw, colors, fixed)[0]).toBe('blue');
  });
});
