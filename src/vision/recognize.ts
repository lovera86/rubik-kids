import { COLORS, ColorName, ColorState } from '../core/colors';
import { validateColors } from '../core/validator';
import { Lab, RGB, colorDistance, nameCenters, rgbToLab } from './color';

/** Asignación de coste mínimo (algoritmo húngaro) para una matriz cuadrada. Devuelve col por fila. */
export function hungarian(cost: number[][]): number[] {
  const n = cost.length;
  const u = Array(n + 1).fill(0), v = Array(n + 1).fill(0), p = Array(n + 1).fill(0), way = Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = Array(n + 1).fill(Infinity), used = Array(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity, j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const ans = Array(n).fill(0);
  for (let j = 1; j <= n; j++) if (p[j]) ans[p[j] - 1] = j - 1;
  return ans;
}

/**
 * Reconocimiento del cubo entero tras las 6 fotos:
 * 1. Nombra los centros respetando el esquema real del cubo (rojo y naranja no se pueden cruzar).
 * 2. Reparte las casillas para que haya exactamente 9 de cada color, con el menor error total
 *    (si 3 rojas "parecen" naranjas, las que más se parecen al naranja se quedan en naranja y el resto vuelve a rojo).
 * 3. Si aun así el cubo es imposible, prueba a intercambiar las casillas más dudosas
 *    (una o dos parejas) hasta encontrar un cubo válido con el menor error.
 * Las casillas corregidas a mano nunca se tocan.
 */
export function recognizeCube(raw: (RGB | null)[], colors: ColorState, fixed: boolean[]): ColorState {
  const centerIdx = [4, 13, 22, 31, 40, 49];
  if (centerIdx.some((i) => !raw[i] && !fixed[i])) return colors;
  const out = colors.slice();
  const labs = raw.map((r) => (r ? rgbToLab(r) : null));

  const names = nameCenters(centerIdx.map((i) => labs[i] ?? [50, 0, 0]));
  centerIdx.forEach((i, k) => { if (!fixed[i]) out[i] = names[k]; });
  if (new Set(centerIdx.map((i) => out[i])).size !== 6) return out;

  const refs = {} as Record<ColorName, Lab>;
  centerIdx.forEach((i) => { refs[out[i]!] = labs[i] ?? refs[out[i]!]; });
  for (const c of COLORS) if (!refs[c]) return out;

  // Casillas a decidir y huecos libres por color
  const items = out.flatMap((_, i) => (!centerIdx.includes(i) && !fixed[i] && labs[i] ? [i] : []));
  const left: Record<ColorName, number> = Object.fromEntries(COLORS.map((c) => [c, 9])) as Record<ColorName, number>;
  out.forEach((c, i) => { if (c && (centerIdx.includes(i) || fixed[i])) left[c]--; });
  const dist = (i: number, c: ColorName) => colorDistance(labs[i]!, refs[c], c);
  const nearest = (i: number) => COLORS.reduce((b, c) => (dist(i, c) < dist(i, b) ? c : b), COLORS[0]);

  const slots = COLORS.flatMap((c) => Array(Math.max(0, left[c])).fill(c) as ColorName[]);
  if (slots.length !== items.length) {
    items.forEach((i) => { out[i] = nearest(i); }); // las correcciones a mano no cuadran: no forzamos nada
    return out;
  }
  const assign = hungarian(items.map((i) => slots.map((c) => dist(i, c))));
  items.forEach((i, k) => { out[i] = slots[assign[k]]; });
  if (validateColors(out).ok) return out;

  return repairWithValidator(out, items, dist);
}

/**
 * Si el cubo es imposible, prueba a intercambiar las casillas más dudosas (una o dos parejas)
 * y se queda con el cubo válido de menor error. Si no lo encuentra, lo devuelve tal cual.
 */
export function repairWithValidator(out: ColorState, items: number[], dist: (i: number, c: ColorName) => number): ColorState {
  if (validateColors(out).ok) return out;
  const margin = (i: number) => {
    const ds = COLORS.map((c) => dist(i, c)).sort((a, b) => a - b);
    return dist(i, out[i]!) - ds[0] + (ds[1] - ds[0]);
  };
  const doubtful = [...items].sort((a, b) => margin(a) - margin(b)).slice(0, 14);
  const pairs: { a: number; b: number; extra: number }[] = [];
  for (let x = 0; x < doubtful.length; x++) for (let y = x + 1; y < doubtful.length; y++) {
    const a = doubtful[x], b = doubtful[y], ca = out[a]!, cb = out[b]!;
    if (ca === cb) continue;
    pairs.push({ a, b, extra: dist(a, cb) + dist(b, ca) - dist(a, ca) - dist(b, cb) });
  }
  pairs.sort((p, q) => p.extra - q.extra);
  const swap = (s: ColorState, p: { a: number; b: number }) => { const t = s.slice(); [t[p.a], t[p.b]] = [t[p.b], t[p.a]]; return t; };
  for (const p of pairs) { const t = swap(out, p); if (validateColors(t).ok) return t; }
  let best: ColorState | null = null, bestExtra = Infinity;
  const top = pairs.slice(0, 60);
  for (let x = 0; x < top.length; x++) for (let y = x + 1; y < top.length; y++) {
    const p = top[x], q = top[y];
    if (new Set([p.a, p.b, q.a, q.b]).size < 4 || p.extra + q.extra >= bestExtra) continue;
    const t = swap(swap(out, p), q);
    if (validateColors(t).ok) { best = t; bestExtra = p.extra + q.extra; }
  }
  return best ?? out;
}
