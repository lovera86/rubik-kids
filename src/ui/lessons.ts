import type { Face } from '../core/geometry';
import type { Dir } from '../core/translator';

/**
 * Apartado "¿Cómo funciona el cubo?": lecciones cortas, cada una con su dibujo 3D y su frase.
 * {N} es el color neutro del cubo (blanco o negro).
 */
export interface Lesson {
  emoji: string;
  title: string;
  text: string;
  /** Qué piezas parpadean en el dibujo. */
  pulse?: 'centers' | 'edges' | 'corners';
  /** Giro que se anima en bucle. */
  demo?: { face: Face; dir: Dir };
  /** Mostrar el cubo mezclado en lugar de resuelto. */
  scrambled?: boolean;
}

export const LESSONS: Lesson[] = [
  { emoji: '🧊', title: 'El cubo de Rubik',
    text: 'Este es el cubo de Rubik. Lo inventó Erno Rubik, un profesor de Hungría, en el año mil novecientos setenta y cuatro. Tiene seis caras, y cada cara tiene un color.' },
  { emoji: '🎯', title: 'Los centros mandan', pulse: 'centers',
    text: 'Fíjate en la pieza del centro de cada cara. Los centros nunca cambian de sitio. Por eso el centro te dice de qué color tiene que quedar toda su cara.' },
  { emoji: '👫', title: 'Colores compañeros',
    text: 'Cada color tiene un compañero en la cara de enfrente: el {N} con el amarillo, el rojo con el naranja, y el azul con el verde. Dos compañeros nunca están juntos en la misma pieza.' },
  { emoji: '📏', title: 'Las aristas', pulse: 'edges',
    text: 'Las piezas de los bordes se llaman aristas. Hay doce, y cada una tiene dos colores.' },
  { emoji: '📐', title: 'Las esquinas', pulse: 'corners',
    text: 'Las piezas de las esquinas tienen tres colores. Hay ocho. Una esquina siempre es una esquina: nunca se convierte en arista.' },
  { emoji: '🔄', title: 'Las capas giran', demo: { face: 'R', dir: 'cw' },
    text: 'Cuando giras una capa, sus piezas viajan juntas a otro sitio. El centro de esa capa solo da vueltas, pero no se va.' },
  { emoji: '↩️', title: 'Todo se puede deshacer', demo: { face: 'U', dir: 'cw' },
    text: 'Cada giro tiene un giro contrario que lo deshace. Y si giras la misma capa cuatro veces seguidas, ¡vuelve a quedar como estaba!' },
  { emoji: '🌌', title: 'Muchísimas mezclas', scrambled: true,
    text: 'Hay más de cuarenta y tres trillones de formas de mezclar el cubo. ¡Son más que los granos de arena de todas las playas de la Tierra!' },
  { emoji: '✨', title: 'El número mágico: 20', scrambled: true,
    text: 'Pero no te asustes: cualquier cubo mezclado se puede resolver en veinte giros o menos. Lo descubrieron unos científicos con ordenadores en el año dos mil diez.' },
  { emoji: '🧠', title: 'Cómo se resuelve', demo: { face: 'F', dir: 'cw' },
    text: 'Para resolverlo, se van colocando las piezas poco a poco, sin romper lo que ya está bien. Esta aplicación mira tus colores, piensa un camino corto y te enseña los giros uno a uno. ¡Y con práctica, lo podrás hacer tú solo!' },
];

export const lessonText = (l: Lesson, neutralName: string) => l.text.replace('{N}', neutralName);
