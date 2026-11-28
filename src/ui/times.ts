/** Nivel 4: tiempos guardados en este dispositivo (sin cuenta). */
export interface Solve { ms: number; at: string }

const KEY = 'rubik-kids-times';
export function loadTimes(): Solve[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x?.ms === 'number' && typeof x?.at === 'string') : [];
  } catch { return []; }
}
export function saveTimes(t: Solve[]) { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* */ } }

/** "23,4 s" o "1:05,3" (décimas, como los cronómetros de cubos). */
export function formatTime(ms: number): string {
  const tenths = Math.floor(ms / 100);
  const s = Math.floor(tenths / 10), d = tenths % 10;
  if (s < 60) return `${s},${d} s`;
  const m = Math.floor(s / 60), r = s % 60;
  return `${m}:${String(r).padStart(2, '0')},${d}`;
}

export const best = (t: Solve[]) => (t.length ? Math.min(...t.map((x) => x.ms)) : null);
/** Media de los últimos n (o de los que haya si hay menos). */
export function average(t: Solve[], n = 5): number | null {
  const last = t.slice(-n);
  return last.length ? last.reduce((a, x) => a + x.ms, 0) / last.length : null;
}

/** Mezcla aleatoria en notación (sin repetir cara seguida), para quien quiera mezclar "como los mayores". */
export function randomScramble(n = 12, rnd = Math.random): string[] {
  const faces = ['R', 'L', 'U', 'D', 'F', 'B'], suf = ['', '′', '2'];
  const out: string[] = [];
  let last = '';
  while (out.length < n) {
    const f = faces[Math.floor(rnd() * 6)];
    if (f === last) continue;
    last = f;
    out.push(f + suf[Math.floor(rnd() * 3)]);
  }
  return out;
}
