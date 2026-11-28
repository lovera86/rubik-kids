import { FACELETS, FACES, FACE_NORMAL, Vec3, dot } from './geometry';
import type { Move } from './moves';

/**
 * Cubo de juguete: si el dedo arrastra la pegatina `facelet` en la dirección `t` (un eje del cubo, en la
 * superficie de esa cara), ¿qué giro de cara es? null si sería la capa del medio (no es un giro de cara).
 * La pegatina viaja hacia t: es una rotación de +90° alrededor de r = normal × t.
 */
export function dragToMove(facelet: number, t: Vec3): Move | null {
  const f = FACELETS[facelet];
  const n = f.normal;
  if (dot(n, t) !== 0) return null;
  const r: Vec3 = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
  const layer = dot(f.pos, r);
  if (layer === 0) return null;
  const normal: Vec3 = [r[0] * layer, r[1] * layer, r[2] * layer];
  const face = FACES.find((F) => dot(FACE_NORMAL[F], normal) === 1)!;
  // Respecto a la normal de esa cara el giro es de +90°·layer; horario (mirándola) = ángulo negativo.
  return { face, turns: layer === 1 ? 3 : 1 };
}
