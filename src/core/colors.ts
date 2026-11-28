import { FACES, Face } from './geometry';

export type ColorName = 'white' | 'yellow' | 'red' | 'orange' | 'blue' | 'green';
export const COLORS: ColorName[] = ['white', 'yellow', 'red', 'orange', 'blue', 'green'];

/** Colores de pantalla (vivos, con buen contraste) usados en el 3D y en la interfaz. */
export const DISPLAY_HEX: Record<ColorName, string> = {
  white: '#f8f8f4', yellow: '#ffd400', red: '#e0262f', orange: '#ff8a00', blue: '#1f6fe0', green: '#16a34a',
};
export const COLOR_ES: Record<ColorName, string> = {
  white: 'blanco', yellow: 'amarillo', red: 'rojo', orange: 'naranja', blue: 'azul', green: 'verde',
};
/** Símbolo para no depender solo del color (accesibilidad). */
export const COLOR_SYMBOL: Record<ColorName, string> = {
  white: '○', yellow: '☀', red: '♥', orange: '◆', blue: '★', green: '▲',
};

/**
 * Cara "neutra" (la opuesta al amarillo): en la mayoría de cubos es blanca, en algunos es NEGRA.
 * Internamente siempre se llama 'white'; aquí cambian su color en pantalla, su nombre y su símbolo.
 */
export type Neutral = 'white' | 'black';
let neutral: Neutral = 'white';
export const getNeutral = () => neutral;
export function setNeutral(n: Neutral) {
  neutral = n;
  DISPLAY_HEX.white = n === 'black' ? '#202024' : '#f8f8f4';
  COLOR_ES.white = n === 'black' ? 'negro' : 'blanco';
  COLOR_SYMBOL.white = n === 'black' ? '●' : '○';
}
/** Tinta oscura sobre pegatinas claras. */
export const inkDark = (c: ColorName | null) => !c || c === 'yellow' || (c === 'white' && neutral === 'white');
/** Cuerpo del cubo en 3D: oscuro normalmente, claro si las pegatinas son negras (para que se vean). */
export const bodyHex = () => (neutral === 'black' ? '#d9dbe2' : '#1c1d26');

/** Estado escaneado: 54 colores en el orden de facelets de geometry.ts (null = sin rellenar). */
export type ColorState = (ColorName | null)[];

export const centerColor = (s: ColorState, face: Face) => s[FACES.indexOf(face) * 9 + 4];

/** Convierte colores a letras de cara usando los centros. Devuelve null si los centros no son 6 distintos. */
export function colorsToFaceString(s: ColorState): string | null {
  const map = new Map<ColorName, Face>();
  for (const f of FACES) {
    const c = centerColor(s, f);
    if (!c || map.has(c)) return null;
    map.set(c, f);
  }
  let out = '';
  for (const c of s) {
    const f = c ? map.get(c) : undefined;
    if (!f) return null;
    out += f;
  }
  return out;
}

/** Inverso: letras de cara → colores, usando los colores de los centros. */
export function faceStringToColors(str: string, centers: Record<Face, ColorName>): ColorName[] {
  return str.split('').map((f) => centers[f as Face]);
}

export function centersOf(s: ColorState): Record<Face, ColorName> {
  return Object.fromEntries(FACES.map((f) => [f, centerColor(s, f)])) as Record<Face, ColorName>;
}
