import { COLORS, COLOR_ES, ColorName, setNeutral } from '../core/colors';
import { FACES, Face } from '../core/geometry';
import { Dir, phraseFor } from '../core/translator';
import { SCAN_STEPS } from './session';
import { allLearnPhrases } from '../core/notation';
import { LESSONS, lessonText } from './lessons';

/**
 * Frases habladas que dependen de datos (colores, números...). Están aquí para que el generador de audios
 * (scripts/list-phrases.ts) pueda recorrer TODAS las variantes y grabarlas con la voz de IA.
 * Las frases fijas se sacan directamente de App.tsx (los say('...') literales).
 */

/** Texto tal como se graba y se busca: sin símbolos ni espacios de más. */
export const normPhrase = (t: string) => t.replace(/[○●☀♥◆★▲👆📸]/g, '').replace(/\s+/g, ' ').trim();

/** Identificador estable de una frase (FNV-1a de 32 bits, en hexadecimal) = nombre del audio. */
export function phraseId(text: string): string {
  const s = normPhrase(text);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

export const holdText = (c: Record<Face, ColorName>) =>
  `Sujeta el cubo con el centro ${COLOR_ES[c.F]} mirando hacia ti y el centro ${COLOR_ES[c.U]} arriba. No lo gires entero: solo moveremos una parte cada vez.`;

export function videoCountPhrase(n: number, dudosas: number): string {
  const aviso = dudosas ? ` Hay ${dudosas === 1 ? 'una casilla' : `${dudosas} casillas`} con interrogación: tócala y elige su color.` : '';
  return (n < 6 ? `¡Bien, llevamos ${n}!` : '¡Ya tengo las seis!') + aviso;
}

export const checkPhrase = (face: Face) => `Mira ${face === 'F' ? 'la cara delantera' : 'la cara de arriba'}. ¿Se ve así?`;

export const manualScanSay = (i: number) =>
  SCAN_STEPS[i].say.replace(/(mirando )?(hacia|a) la cámara/g, (_m, g) => `${g ?? ''}hacia ti`);

export const TEST_PHRASE = '¡Hola! Así sueno yo.';

/** Todas las variantes de las frases con datos (para cubos con blanco y con negro). */
export function dynamicPhrases(): string[] {
  const out = new Set<string>([TEST_PHRASE, ...allLearnPhrases()]);
  for (const f of FACES) for (const d of ['cw', 'ccw'] as Dir[]) {
    out.add(phraseFor(f, d));
    out.add(`¡Otra vez igual! ${phraseFor(f, d)}`);
  }
  for (let n = 1; n <= 6; n++) for (let k = 0; k <= 8; k++) out.add(videoCountPhrase(n, k));
  for (const f of ['F', 'U'] as Face[]) out.add(checkPhrase(f));
  SCAN_STEPS.forEach((_, i) => out.add(manualScanSay(i)));
  for (const n of ['white', 'black'] as const) {
    setNeutral(n);
    for (const l of LESSONS) out.add(lessonText(l, COLOR_ES.white));
    for (const front of COLORS) for (const up of COLORS) {
      if (front === up) continue;
      const opp: Record<ColorName, ColorName> = { white: 'yellow', yellow: 'white', red: 'orange', orange: 'red', blue: 'green', green: 'blue' };
      if (opp[front] === up) continue;
      out.add(holdText({ F: front, U: up } as Record<Face, ColorName>));
    }
  }
  setNeutral('white');
  return [...out].map(normPhrase);
}

/** Frases fijas: los say('...') y las constantes text/intro de App.tsx. */
export function staticPhrasesFrom(source: string): string[] {
  const out = new Set<string>();
  for (const line of source.split('\n')) {
    if (!/\bsay\(/.test(line)) continue;
    // Todas las cadenas '…' de la línea, en orden; se quedan las que parecen frases (con espacio o ¡!).
    for (const m of line.matchAll(/'([^'\n]*)'/g)) if (/[ ¡!¿]/.test(m[1]) && /^[¡¿A-ZÁÉÍÓÚÑ]/.test(m[1])) out.add(m[1]);
  }
  for (const m of source.matchAll(/const (?:text|intro) = '([^']+)'/g)) out.add(m[1]);
  return [...out].map(normPhrase);
}
