import { FACES, Face } from './geometry';
import { Dir, phraseFor } from './translator';

/**
 * Nivel 3: aprender la notación estándar de los giros (R, U, F, L, D, B y la prima ′).
 * La letra es la de la notación internacional; el nombre y la frase son para niños en español.
 * Giro "horario" = como las agujas del reloj mirando ESA cara de frente; con prima, al revés.
 */
export const LETTER_SPOKEN: Record<Face, string> = { R: 'Erre', L: 'Ele', U: 'U', D: 'De', F: 'Efe', B: 'Be' };
export const LETTER_NAME: Record<Face, string> = { R: 'derecha', L: 'izquierda', U: 'arriba', D: 'abajo', F: 'delante', B: 'detrás' };
const LETTER_ORIGIN: Record<Face, string> = { R: 'Right', L: 'Left', U: 'Up', D: 'Down', F: 'Front', B: 'Back' };

/** "R" o "R′" */
export const notation = (face: Face, dir: Dir) => face + (dir === 'ccw' ? '′' : '');
/** "derecha" o "derecha al revés" */
export const notationName = (face: Face, dir: Dir) => LETTER_NAME[face] + (dir === 'ccw' ? ' al revés' : '');
export const letterOrigin = (face: Face) => LETTER_ORIGIN[face];

/**
 * Frase del nivel 3. Con `how` se explica además cómo es el giro (mientras se aprende o al pedir pista);
 * sin `how` solo se dice la letra, que es lo que el niño ya debe saber hacer.
 */
export function learnPhrase(face: Face, dir: Dir, repeat: boolean, how: boolean): string {
  const name = `${LETTER_SPOKEN[face]}${dir === 'ccw' ? ' prima' : ''}.`;
  return `${repeat ? '¡Otra vez igual! ' : ''}${name}${how ? ' ' + phraseFor(face, dir) : ''}`;
}

export const LEGEND_PHRASE =
  'Cada letra es una parte del cubo. Erre, la derecha. Ele, la izquierda. U, arriba. De, abajo. Efe, delante. Be, detrás. ' +
  'Si la letra lleva una rayita, se llama prima, y se gira hacia el otro lado.';


export function allLearnPhrases(): string[] {
  const out: string[] = [LEGEND_PHRASE];
  for (const f of FACES) for (const d of ['cw', 'ccw'] as Dir[]) for (const r of [false, true]) for (const h of [false, true]) out.push(learnPhrase(f, d, r, h));
  return out;
}
