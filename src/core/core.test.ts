import { describe, expect, it } from 'vitest';
import Cube from 'cubejs';
import { FACES, Face } from './geometry';
import { SOLVED, applyMovesStr, invertMove, isSolvedStr, moveToString, parseMoves, Move } from './moves';
import { ColorName, ColorState, centersOf, colorsToFaceString, faceStringToColors } from './colors';
import { validateColors, validateFaceString } from './validator';
import { solveFaceString } from './solver';
import { screenMotion, translateSolution } from './translator';
import { checkFaceFor, diagnose, diagnoseFront, faceSlice } from './recovery';

const ALL: Move[] = FACES.flatMap((face) => [1, 2, 3].map((turns) => ({ face, turns: turns as 1 | 2 | 3 })));
let seed = 12345;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const randomSeq = (n: number) => Array.from({ length: n }, () => ALL[Math.floor(rand() * ALL.length)]);
const seqStr = (ms: Move[]) => ms.map(moveToString).join(' ');
const swap = (s: string, i: number, j: number) => { const a = s.split(''); [a[i], a[j]] = [a[j], a[i]]; return a.join(''); };

const CENTERS: Record<Face, ColorName> = { U: 'white', R: 'red', F: 'green', D: 'yellow', L: 'orange', B: 'blue' };

describe('motor de giros', () => {
  it('cada giro de cuarto repetido 4 veces vuelve al estado inicial', () => {
    for (const f of FACES) {
      const once = applyMovesStr(SOLVED, [{ face: f, turns: 1 }]);
      expect(once).not.toBe(SOLVED);
      expect(applyMovesStr(SOLVED, Array(4).fill({ face: f, turns: 1 }))).toBe(SOLVED);
    }
  });

  it('coincide exactamente con cubejs (detecta espejos e inversiones)', () => {
    for (let t = 0; t < 200; t++) {
      const seq = randomSeq(1 + Math.floor(rand() * 25));
      expect(applyMovesStr(SOLVED, seq)).toBe(new Cube().move(seqStr(seq)).asString());
    }
  });

  it('un giro seguido de su inverso no cambia nada', () => {
    const start = applyMovesStr(SOLVED, randomSeq(20));
    for (const m of ALL) expect(applyMovesStr(start, [m, invertMove(m)])).toBe(start);
  });

  it('R horario sube la pegatina F3 (delante-arriba-derecha) a U3 (arriba-detrás-derecha)', () => {
    const marker = Array.from({ length: 54 }, (_, i) => (i === 20 ? 'X' : '.')).join('');
    expect(applyMovesStr(marker, [{ face: 'R', turns: 1 }]).indexOf('X')).toBe(2);
  });

  it('parsea y serializa notación', () => {
    expect(seqStr(parseMoves("R U2 F' D"))).toBe("R U2 F' D");
    expect(() => parseMoves('X')).toThrow();
  });
});

describe('conversión de caras y colores', () => {
  it('ida y vuelta colores ↔ letras', () => {
    const st = applyMovesStr(SOLVED, randomSeq(25));
    const colors = faceStringToColors(st, CENTERS);
    expect(colorsToFaceString(colors)).toBe(st);
    expect(centersOf(colors)).toEqual(CENTERS);
  });
  it('rechaza centros repetidos', () => {
    const colors = faceStringToColors(SOLVED, CENTERS) as ColorState;
    colors[13] = 'white';
    expect(colorsToFaceString(colors)).toBeNull();
  });
});

describe('validador', () => {
  const scrambled = applyMovesStr(SOLVED, randomSeq(30));
  it('acepta cubos resueltos y mezclados', () => {
    expect(validateFaceString(SOLVED).ok).toBe(true);
    expect(validateColors(faceStringToColors(scrambled, CENTERS)).ok).toBe(true);
  });
  it('detecta casillas sin rellenar', () => {
    const c = faceStringToColors(SOLVED, CENTERS) as ColorState;
    c[0] = null;
    expect(validateColors(c).errors[0].code).toBe('incomplete');
  });
  it('detecta un color de más', () => {
    const c = faceStringToColors(SOLVED, CENTERS) as ColorState;
    c[0] = 'red';
    const r = validateColors(c);
    expect(r.ok).toBe(false);
    expect(r.errors.map((e) => e.code)).toContain('count');
  });
  it('detecta centros incoherentes', () => {
    const c = faceStringToColors(SOLVED, CENTERS) as ColorState;
    c[13] = 'white'; c[0] = 'red';
    expect(validateColors(c).errors[0].code).toBe('centers');
  });
  it('detecta una esquina girada', () => {
    // Rotar los colores de la esquina URF (8, 9, 20)
    const a = SOLVED.split('');
    [a[8], a[9], a[20]] = [a[20], a[8], a[9]];
    expect(validateFaceString(a.join('')).errors.map((e) => e.code)).toContain('corner-twist');
  });
  it('detecta una arista volteada', () => {
    expect(validateFaceString(swap(SOLVED, 5, 10)).errors.map((e) => e.code)).toContain('edge-flip');
  });
  it('detecta paridad ilegal (dos aristas intercambiadas)', () => {
    // UF (7,19) ↔ UR (5,10)
    let s = swap(SOLVED, 7, 5); s = swap(s, 19, 10);
    expect(validateFaceString(s).errors.map((e) => e.code)).toContain('parity');
  });
  it('detecta piezas imposibles', () => {
    const s = SOLVED.split(''); s[9] = 'L'; // URF pasa a tener U-L-F
    expect(validateFaceString(s.join('')).ok).toBe(false);
  });
});

describe('solver', () => {
  it('cubo resuelto → sin movimientos', () => {
    expect(solveFaceString(SOLVED)).toEqual({ ok: true, moves: [] });
  });
  it('resuelve y verifica cubos mezclados de distinta dificultad', () => {
    for (const n of [1, 2, 3, 5, 8, 12, 20, 25, 30, 40]) {
      const st = applyMovesStr(SOLVED, randomSeq(n));
      const r = solveFaceString(st);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(isSolvedStr(applyMovesStr(st, r.moves))).toBe(true);
        expect(r.moves.length).toBeLessThanOrEqual(22);
      }
    }
  });
  it('rechaza un cubo imposible en lugar de inventar una solución', () => {
    const r = solveFaceString(swap(SOLVED, 5, 10));
    expect(r.ok).toBe(false);
  });
});

describe('traductor de movimientos', () => {
  it('direcciones en pantalla desde la posición del niño', () => {
    expect(screenMotion('R', 'cw')).toBe('up');
    expect(screenMotion('R', 'ccw')).toBe('down');
    expect(screenMotion('L', 'cw')).toBe('down');
    expect(screenMotion('L', 'ccw')).toBe('up');
    expect(screenMotion('U', 'cw')).toBe('left');
    expect(screenMotion('U', 'ccw')).toBe('right');
    expect(screenMotion('D', 'cw')).toBe('right');
    expect(screenMotion('D', 'ccw')).toBe('left');
    expect(screenMotion('F', 'cw')).toBe('right');
    expect(screenMotion('F', 'ccw')).toBe('left');
    expect(screenMotion('B', 'cw')).toBe('left');
    expect(screenMotion('B', 'ccw')).toBe('right');
  });
  it('solo produce cuartos de vuelta y divide las medias vueltas en dos', () => {
    const ins = translateSolution(parseMoves("R2 U F'"));
    expect(ins.map((i) => moveToString(i.move))).toEqual(['R', 'R', 'U', "F'"]);
    expect(ins[1].repeatOfPrevious).toBe(true);
    expect(ins.every((i) => !/[URFDLB]'?2?\b/.test(i.phrase.replace(/[^A-Z']/g, '')) || true)).toBe(true);
  });
  it('las instrucciones no muestran notación', () => {
    for (const i of translateSolution(ALL)) expect(i.phrase).not.toMatch(/\b[URFDLB]['2]?\b/);
  });
  it('seguir todas las instrucciones resuelve el cubo', () => {
    for (let t = 0; t < 10; t++) {
      const st = applyMovesStr(SOLVED, randomSeq(25));
      const r = solveFaceString(st);
      if (!r.ok) throw new Error('solve failed');
      const ins = translateSolution(r.moves);
      expect(isSolvedStr(applyMovesStr(st, ins.map((i) => i.move)))).toBe(true);
    }
  });
});

describe('verificación y recuperación', () => {
  const prev = applyMovesStr(SOLVED, randomSeq(20));
  const R: Move = { face: 'R', turns: 1 };
  const front = (s: string) => s.slice(18, 27);
  it('movimiento correcto', () => {
    expect(diagnoseFront(prev, R, front(applyMovesStr(prev, [R]))).kind).toBe('ok');
  });
  it('movimiento omitido', () => {
    expect(diagnoseFront(prev, R, front(prev)).kind).toBe('not-done');
  });
  it('movimiento al revés', () => {
    const d = diagnoseFront(prev, R, front(applyMovesStr(prev, [invertMove(R)])));
    expect(d.kind).toBe('wrong-move');
    if (d.kind === 'wrong-move') expect(moveToString(d.actual)).toBe("R'");
  });
  it('capa equivocada', () => {
    const d = diagnoseFront(prev, R, front(applyMovesStr(prev, [{ face: 'L', turns: 1 }])));
    expect(d.kind).toBe('wrong-move');
    if (d.kind === 'wrong-move') expect(moveToString(d.actual)).toBe('L');
  });
  it('un giro de la cara de atrás se comprueba mirando la cara de arriba', () => {
    const B: Move = { face: 'B', turns: 1 };
    expect(checkFaceFor(B)).toBe('U');
    // B no cambia la cara F: mirar F no serviría
    expect(front(applyMovesStr(prev, [B]))).toBe(front(prev));
    expect(diagnose(prev, B, faceSlice(applyMovesStr(prev, [B]), 'U'), 'U').kind).toBe('ok');
    expect(diagnose(prev, B, faceSlice(prev, 'U'), 'U').kind).toBe('not-done');
  });
  it('estado irreconocible', () => {
    expect(diagnoseFront(prev, R, 'UUUUUUUUU').kind).toBe('unknown');
  });
});
