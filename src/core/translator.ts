import { FACELETS, FACE_NORMAL, Face, dot } from './geometry';
import { Move, applyQuarter } from './moves';

/**
 * MoveTranslator: convierte la solución técnica en instrucciones visuales de UN cuarto de vuelta.
 * Perspectiva fija: el niño sujeta el cubo con la cara F mirándole y la cara U arriba
 * (los colores de esos centros se le muestran al empezar). Nunca se pide girar el cubo entero
 * durante la enseñanza: todas las capas se ven desde esa posición (las de atrás/abajo por sus bordes).
 */
export type Dir = 'cw' | 'ccw';
export type ScreenMotion = 'up' | 'down' | 'left' | 'right';

export interface Instruction {
  id: string;
  face: Face;
  dir: Dir;
  /** Movimiento técnico de cuarto de vuelta (solo interno / modo adulto). */
  move: Move;
  phrase: string;
  /** Dirección en pantalla en la que se mueve la pegatina de referencia. */
  motion: ScreenMotion;
  /** true si es la segunda mitad de una media vuelta. */
  repeatOfPrevious: boolean;
  mission: number;
}

const LAYER_NAME: Record<Face, string> = {
  U: 'la fila de arriba', D: 'la fila de abajo', R: 'la columna de la derecha', L: 'la columna de la izquierda',
  F: 'la cara que te mira', B: 'la cara de atrás',
};

const MOTION_ES: Record<ScreenMotion, string> = { up: 'hacia arriba', down: 'hacia abajo', left: 'hacia la izquierda', right: 'hacia la derecha' };

/** Pegatina de referencia de cada capa, visible desde la posición del niño. */
function referenceFacelet(face: Face): number {
  // Para capas laterales/horizontales seguimos la pegatina central de la fila/columna de la cara F;
  // para F y B seguimos la pegatina central de su fila en la cara U.
  const a = FACE_NORMAL[face];
  const onFace: Face = face === 'F' || face === 'B' ? 'U' : 'F';
  const f = FACELETS.find((x) => x.face === onFace && dot(x.pos, a) === 1 && (onFace === 'F'
    ? (face === 'U' || face === 'D' ? x.col === 1 : x.row === 1)
    : x.col === 1))!;
  return f.index;
}

/** Dirección en pantalla en que se mueve la pegatina de referencia, calculada con el motor real. */
export function screenMotion(face: Face, dir: Dir): ScreenMotion {
  const ref = referenceFacelet(face);
  const marker = Array.from({ length: 54 }, (_, i) => i === ref);
  let s = applyQuarter(marker, face);
  if (dir === 'ccw') s = applyQuarter(applyQuarter(s, face), face);
  const dest = FACELETS[s.indexOf(true)];
  // La pegatina sale de F (o de U) hacia una cara vecina; esa cara indica la dirección en pantalla.
  const src = FACELETS[ref].face;
  if (src === 'F') {
    return ({ U: 'up', D: 'down', L: 'left', R: 'right' } as Record<string, ScreenMotion>)[dest.face];
  }
  // src === 'U': la pegatina va a R (derecha) o a L (izquierda).
  return dest.face === 'R' ? 'right' : 'left';
}

export function phraseFor(face: Face, dir: Dir): string {
  const m = screenMotion(face, dir);
  if (face === 'F') return `Gira ${LAYER_NAME.F} ${MOTION_ES[m]}, como un volante.`;
  if (face === 'B') return `Gira ${LAYER_NAME.B}: su parte de arriba va ${MOTION_ES[m]}.`;
  return `Gira ${LAYER_NAME[face]} ${MOTION_ES[m]}.`;
}

export const MISSION_SIZE = 5;

export function translateSolution(moves: Move[], startMission = 0): Instruction[] {
  const out: Instruction[] = [];
  moves.forEach((m, mi) => {
    const quarters: Dir[] = m.turns === 1 ? ['cw'] : m.turns === 3 ? ['ccw'] : ['cw', 'cw'];
    quarters.forEach((dir, qi) => {
      out.push({
        id: `${mi}-${qi}-${m.face}${dir}`,
        face: m.face,
        dir,
        move: { face: m.face, turns: dir === 'cw' ? 1 : 3 },
        phrase: qi === 1 ? `¡Otra vez igual! ${phraseFor(m.face, dir)}` : phraseFor(m.face, dir),
        motion: screenMotion(m.face, dir),
        repeatOfPrevious: qi === 1,
        mission: 0,
      });
    });
  });
  out.forEach((ins, i) => { ins.mission = startMission + Math.floor(i / MISSION_SIZE); });
  return out;
}

export const missionCount = (ins: Instruction[]) => (ins.length ? ins[ins.length - 1].mission + 1 : 0);
