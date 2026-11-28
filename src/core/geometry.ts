/**
 * CONVENCIÓN ÚNICA DE ORIENTACIÓN (compartida por motor, 3D, escaneo y solver)
 *
 * Ejes: x = derecha, y = arriba, z = hacia quien mira el cubo (delante).
 * Caras (normal exterior): U +y, R +x, F +z, D -y, L -x, B -z.
 * Orden de facelets (Kociemba / cubejs): U0..8, R9..17, F18..26, D27..35, L36..44, B45..53.
 * Cada cara se lee fila a fila (fila 0 arriba, columna 0 a la izquierda) MIRÁNDOLA DESDE FUERA:
 *   U: vista desde arriba, con B arriba de la imagen y F abajo.
 *   R, F, L, B: vistas de frente, con U arriba de la imagen.
 *   D: vista desde abajo, con F arriba de la imagen y B abajo.
 * Esta es exactamente la imagen que ve la cámara en cada paso del escaneo guiado.
 * Un giro "horario" de una cara es horario mirándola desde fuera (notación estándar).
 */
export type Face = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';
export const FACES: Face[] = ['U', 'R', 'F', 'D', 'L', 'B'];
export type Vec3 = [number, number, number];

export const FACE_NORMAL: Record<Face, Vec3> = {
  U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1],
};

/** Posición (coordenadas de cubie -1..1) del facelet en fila r, columna c de la cara. */
export function faceletCubiePos(face: Face, r: number, c: number): Vec3 {
  switch (face) {
    case 'U': return [-1 + c, 1, -1 + r];
    case 'D': return [-1 + c, -1, 1 - r];
    case 'F': return [-1 + c, 1 - r, 1];
    case 'B': return [1 - c, 1 - r, -1];
    case 'R': return [1, 1 - r, 1 - c];
    case 'L': return [-1, 1 - r, -1 + c];
  }
}

export interface FaceletGeom { index: number; face: Face; row: number; col: number; pos: Vec3; normal: Vec3 }

export const FACELETS: FaceletGeom[] = FACES.flatMap((face, fi) =>
  Array.from({ length: 9 }, (_, k) => {
    const row = Math.floor(k / 3), col = k % 3;
    return { index: fi * 9 + k, face, row, col, pos: faceletCubiePos(face, row, col), normal: FACE_NORMAL[face] };
  }),
);

const key = (p: Vec3, n: Vec3) => `${p.join(',')}|${n.join(',')}`;
const LOOKUP = new Map(FACELETS.map((f) => [key(f.pos, f.normal), f.index]));

export function faceletAt(pos: Vec3, normal: Vec3): number {
  const i = LOOKUP.get(key(pos, normal));
  if (i === undefined) throw new Error(`No facelet at ${key(pos, normal)}`);
  return i;
}

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];

/** Rota v 90° alrededor del eje unitario a. dir = -1 horario (visto desde la punta de a), +1 antihorario. */
export function rot90(v: Vec3, a: Vec3, dir: 1 | -1): Vec3 {
  const c = cross(a, v), d = dot(a, v);
  return [c[0] * dir + a[0] * d, c[1] * dir + a[1] * d, c[2] * dir + a[2] * d];
}
