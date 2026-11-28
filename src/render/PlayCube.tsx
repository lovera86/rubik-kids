import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FACELETS, FACES, FACE_NORMAL, Face, Vec3, dot } from '../core/geometry';
import { DISPLAY_HEX, bodyHex, faceStringToColors } from '../core/colors';
import { Move, SOLVED, applyMovesStr, isSolvedStr } from '../core/moves';
import { dragToMove } from '../core/drag';

/**
 * Cubo de juguete de la portada: se puede GIRAR ENTERO (arrastrando fuera del cubo) y MOVER SUS CAPAS
 * (arrastrando sobre una pegatina en la dirección en que quieres que vaya). Usa el mismo motor de giros
 * que el resto de la app, así que siempre es un cubo real.
 */
export interface PlayCubeHandle { scramble: () => void; reset: () => void }

interface Props {
  className?: string;
  /** Se llama cuando el niño deja el cubo resuelto después de haberlo mezclado. */
  onSolved?: () => void;
  /** Se llama la primera vez que el niño mueve algo (para dejar de mostrar la pista). */
  onInteract?: () => void;
}

const SCHEME = { U: 'white', R: 'red', F: 'green', D: 'yellow', L: 'orange', B: 'blue' } as const;
const TURN_MS = 230, FAST_MS = 90;

const PlayCube = forwardRef<PlayCubeHandle, Props>(function PlayCube({ className, onSolved, onInteract }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const cb = useRef({ onSolved, onInteract });
  cb.current = { onSolved, onInteract };
  const ctl = useRef<PlayCubeHandle>({ scramble: () => {}, reset: () => {} });
  useImperativeHandle(ref, () => ({ scramble: () => ctl.current.scramble(), reset: () => ctl.current.reset() }), []);

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    const canvas = renderer.domElement;
    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight('#ffffff', 1.6));
    const dl = new THREE.DirectionalLight('#ffffff', 1.6); dl.position.set(4, 8, 6); scene.add(dl);
    const rim = new THREE.DirectionalLight('#9db4ff', 1.2); rim.position.set(-6, 3, -5); scene.add(rim);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 0, 11.5); camera.lookAt(0, 0, 0);
    const root = new THREE.Group(); scene.add(root);
    root.quaternion.setFromEuler(new THREE.Euler(0.5, -0.65, 0));
    const pivot = new THREE.Group(); root.add(pivot);

    const bodyGeo = new RoundedBoxGeometry(0.97, 0.97, 0.97, 3, 0.1);
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex(), roughness: 0.6 });
    const stickerGeo = new THREE.PlaneGeometry(0.82, 0.82);
    const cubies: THREE.Group[] = [];
    const cubieAt = new Map<string, THREE.Group>();
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      if (!x && !y && !z) continue;
      const g = new THREE.Group(); g.position.set(x, y, z); g.userData.pos = [x, y, z];
      g.add(new THREE.Mesh(bodyGeo, bodyMat));
      root.add(g); cubies.push(g); cubieAt.set(`${x},${y},${z}`, g);
    }
    const stickers = FACELETS.map((f, i) => {
      const m = new THREE.Mesh(stickerGeo, new THREE.MeshStandardMaterial({ roughness: 0.35 }));
      const n = new THREE.Vector3(...f.normal);
      m.position.copy(n.clone().multiplyScalar(0.49));
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      m.userData.facelet = i;
      cubieAt.get(f.pos.join(','))!.add(m);
      return m;
    });

    // ---------- Estado ----------
    let state = SOLVED;
    let scrambled = false;
    let anim: { face: Face; sign: number; t0: number; ms: number; move: Move } | null = null;
    const queue: { move: Move; ms: number }[] = [];
    const paint = () => {
      bodyMat.color.set(bodyHex());
      const cols = faceStringToColors(state, { ...SCHEME });
      stickers.forEach((m, i) => (m.material as THREE.MeshStandardMaterial).color.set(DISPLAY_HEX[cols[i]!]));
    };
    paint();

    const start = (move: Move, ms: number) => {
      const axis = FACE_NORMAL[move.face];
      for (const c of cubies) if (dot(c.userData.pos, axis) === 1) pivot.attach(c);
      // horario mirando esa cara = ángulo negativo alrededor de su normal (igual que CubeView)
      anim = { face: move.face, sign: move.turns === 1 ? -1 : 1, t0: performance.now(), ms, move };
    };
    const finish = () => {
      const a = anim!; anim = null;
      for (const c of [...pivot.children]) root.attach(c);
      pivot.quaternion.identity();
      for (const c of cubies) { const p = c.userData.pos; c.position.set(p[0], p[1], p[2]); c.quaternion.identity(); }
      state = applyMovesStr(state, [a.move]);
      paint();
      if (!queue.length && scrambled && isSolvedStr(state)) { scrambled = false; cb.current.onSolved?.(); }
    };
    const enqueue = (move: Move, ms = TURN_MS) => { queue.push({ move, ms }); };

    ctl.current = {
      scramble: () => {
        if (queue.length) return;
        let last: Face | null = null;
        for (let i = 0; i < 20; i++) {
          let f: Face; do { f = FACES[Math.floor(Math.random() * 6)]; } while (f === last);
          last = f;
          enqueue({ face: f, turns: Math.random() < 0.5 ? 1 : 3 }, FAST_MS);
        }
        scrambled = true;
      },
      reset: () => { queue.length = 0; if (anim) finish(); state = SOLVED; scrambled = false; paint(); },
    };

    // ---------- Interacción ----------
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let drag: { x: number; y: number; hit: { facelet: number; point: THREE.Vector3 } | null; done: boolean; lastX: number; lastY: number } | null = null;
    const toNdc = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      toNdc(e); ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects(stickers, false);
      const h = hits[0];
      drag = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, done: false, hit: h ? { facelet: h.object.userData.facelet, point: h.point.clone() } : null };
      cb.current.onInteract?.();
    };
    const project = (v: THREE.Vector3) => {
      const p = v.clone().project(camera);
      const r = canvas.getBoundingClientRect();
      return new THREE.Vector2((p.x + 1) / 2 * r.width, (1 - p.y) / 2 * r.height);
    };
    const onMove = (e: PointerEvent) => {
      if (!drag) return;
      if (!drag.hit) {
        // Girar el cubo entero
        const dx = e.clientX - drag.lastX, dy = e.clientY - drag.lastY;
        drag.lastX = e.clientX; drag.lastY = e.clientY;
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dx * 0.01)
          .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), dy * 0.01));
        root.quaternion.premultiply(q);
        return;
      }
      if (drag.done || anim || queue.length) return;
      const d = new THREE.Vector2(e.clientX - drag.x, e.clientY - drag.y);
      if (d.length() < 14) return;
      drag.done = true;
      // ¿Hacia cuál de las 4 direcciones de la cara tocada va el dedo?
      const f = FACELETS[drag.hit.facelet];
      const n = f.normal as Vec3;
      const cands: Vec3[] = ([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as Vec3[]).filter((t) => dot(t, n) === 0);
      const p0 = project(drag.hit.point);
      let best: Vec3 = cands[0], bestScore = -Infinity;
      for (const t of cands) {
        const worldT = new THREE.Vector3(...t).applyQuaternion(root.quaternion);
        const s = project(drag.hit.point.clone().add(worldT.multiplyScalar(0.6))).sub(p0).normalize().dot(d.clone().normalize());
        if (s > bestScore) { bestScore = s; best = t; }
      }
      const m = dragToMove(drag.hit.facelet, best);
      if (m) enqueue(m);
    };
    const onUp = () => { drag = null; };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);

    const resize = () => {
      const w = el.clientWidth || 300, h = el.clientHeight || 300;
      renderer.setSize(w, h); camera.aspect = w / h;
      camera.fov = 32 * Math.min(1.6, Math.max(1, 1 / camera.aspect)); camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!anim && queue.length) { const q = queue.shift()!; start(q.move, q.ms); }
      if (anim) {
        const k = Math.min(1, (performance.now() - anim.t0) / anim.ms);
        const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        pivot.quaternion.setFromAxisAngle(new THREE.Vector3(...FACE_NORMAL[anim.face]), anim.sign * (Math.PI / 2) * e);
        if (k >= 1) finish();
      } else if (!drag) {
        // Flota suavemente cuando nadie lo toca
        root.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), 0.0015);
      }
      renderer.render(scene, camera);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp);
      renderer.dispose(); el.removeChild(canvas);
    };
  }, []);

  return <div ref={host} className={className ?? 'cube-view'} />;
});

export default PlayCube;
