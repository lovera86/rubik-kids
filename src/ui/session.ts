import type { ColorName, ColorState, Neutral } from '../core/colors';
import type { Face } from '../core/geometry';
import type { Instruction } from '../core/translator';
import type { Lab, RGB } from '../vision/color';
import type { Rot } from '../render/CubeView';

export type Phase = 'learn' | 'timer' | 'welcome' | 'scan-intro' | 'scan' | 'review' | 'solving' | 'hold' | 'teach' | 'check' | 'help' | 'done';

export interface Session {
  phase: Phase;
  mode: 'video' | 'manual';
  scanStep: number;
  colors: ColorState;
  /** RGB medido de cada casilla (null si se pintó a mano). Las fotos nunca se guardan. */
  raw: (RGB | null)[];
  /** Casillas corregidas a mano: no se reclasifican. */
  fixed: boolean[];
  centerLab: Partial<Record<Face, Lab>> | null;
  centers: Record<Face, ColorName> | null;
  /** Estado actual (letras URFDLB) del cubo físico según lo comprobado. */
  current: string | null;
  plan: Instruction[];
  step: number;
  totalMissions: number;
  /** Para avisar de que se repite el escaneo durante la enseñanza. */
  rescan: boolean;
  /** Aviso del reconocimiento para la pantalla de revisión. */
  scanNote?: string | null;
}

export const newSession = (): Session => ({
  phase: 'welcome', mode: 'video', scanStep: 0, colors: Array(54).fill(null), raw: Array(54).fill(null),
  fixed: Array(54).fill(false), centerLab: null, centers: null, current: null, plan: [], step: 0, totalMissions: 0, rescan: false,
});

/** Pasos del escaneo guiado. Los giros son del cubo ENTERO, vistos desde la cámara / los ojos del niño. */
export const SCAN_STEPS: { face: Face; turns: Rot[]; say: string; short: string }[] = [
  { face: 'F', turns: [], short: 'Cara 1', say: 'Elige una cara y ponla mirando hacia la cámara, con el cubo recto.' },
  { face: 'R', turns: [{ axis: 'y', deg: -90 }], short: 'Cara 2', say: 'Gira el cubo entero hacia la izquierda, como en el dibujo. La cara de la derecha queda delante.' },
  { face: 'B', turns: [{ axis: 'y', deg: -90 }], short: 'Cara 3', say: 'Otra vez: gira el cubo entero hacia la izquierda.' },
  { face: 'L', turns: [{ axis: 'y', deg: -90 }], short: 'Cara 4', say: 'Y otra vez más: gira el cubo entero hacia la izquierda.' },
  { face: 'U', turns: [{ axis: 'y', deg: -90 }, { axis: 'x', deg: 90 }], short: 'Cara 5', say: 'Gira hacia la izquierda una vez más y luego inclina el cubo hacia ti: la cara de arriba mira a la cámara.' },
  { face: 'D', turns: [{ axis: 'x', deg: -90 }, { axis: 'x', deg: -90 }], short: 'Cara 6', say: 'Ahora inclina el cubo hacia atrás dos veces, hasta que la cara de abajo mire a la cámara.' },
];

export const baseTurnsFor = (step: number): Rot[] => SCAN_STEPS.slice(0, step).flatMap((s) => s.turns);

/** ProgressManager: guarda el progreso en este dispositivo (sin cuenta). */
const KEY = 'rubik-kids-session-v1';
export function saveSession(s: Session) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* almacenamiento lleno o bloqueado */ }
}
export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    return s && Array.isArray(s.colors) && s.colors.length === 54 ? s : null;
  } catch { return null; }
}
export function clearSession() { try { localStorage.removeItem(KEY); } catch { /* */ } }

/** Preferencia: ¿el cubo tiene blanco o negro? */
const NKEY = 'rubik-kids-neutral';
export function loadNeutral(): Neutral { try { return localStorage.getItem(NKEY) === 'black' ? 'black' : 'white'; } catch { return 'white'; } }
export function saveNeutral(n: Neutral) { try { localStorage.setItem(NKEY, n); } catch { /* */ } }

/**
 * Nivel: 1 = se comprueba cada paso ("¿Se ve así?"); 2 = sin comprobación, se pasa al siguiente giro;
 * 3 = como el 2, pero aprendiendo el nombre de cada giro (R, U′...); 4 = cronómetro (lo resuelve solo).
 */
export type Level = 1 | 2 | 3 | 4;
const LKEY = 'rubik-kids-level';
export function loadLevel(): Level { try { const v = Number(localStorage.getItem(LKEY)); return v === 2 || v === 3 || v === 4 ? v : 1; } catch { return 1; } }
export function saveLevel(l: Level) { try { localStorage.setItem(LKEY, String(l)); } catch { /* */ } }

/** Nivel 3: cuántas veces ha hecho el niño cada giro (por su letra, p. ej. "R′") sin pedir pista. */
const LEARN_KEY = 'rubik-kids-learned';
export const LEARNED_AFTER = 3;
export function loadLearned(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(LEARN_KEY) ?? '{}') ?? {}; } catch { return {}; }
}
export function bumpLearned(token: string) {
  const l = loadLearned(); l[token] = (l[token] ?? 0) + 1;
  try { localStorage.setItem(LEARN_KEY, JSON.stringify(l)); } catch { /* */ }
}
export function resetLearned() { try { localStorage.removeItem(LEARN_KEY); } catch { /* */ } }
