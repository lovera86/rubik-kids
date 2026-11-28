import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FACELETS, FACE_NORMAL, Face, dot } from '../core/geometry';
import { ColorName, DISPLAY_HEX, bodyHex } from '../core/colors';
import type { Dir } from '../core/translator';

/**
 * CubeRenderer: dibuja el estado (54 pegatinas) con la convención de geometry.ts.
 * - demo: anima en bucle el giro de UNA capa (lento, pausable) con flecha curva y mano.
 * - wholeTurns: anima giros del cubo entero (guía de escaneo), sobre ejes de pantalla.
 */
export type Rot = { axis: 'x' | 'y'; deg: number };

export interface CubeViewProps {
  colors: (ColorName | null)[];
  demo?: { face: Face; dir: Dir; playKey: number; paused: boolean } | null;
  /** Giros de cubo entero ya hechos (estáticos) y los que se animan en bucle. */
  baseTurns?: Rot[];
  wholeTurns?: Rot[];
  pulseFace?: Face | null;
  pulseFacelets?: number[];
  /** Casillas que brillan (sin cambiar de color) y crecen un poco: para señalar piezas al explicar. */
  glowFacelets?: number[];
  orbit?: boolean;
  view?: 'teach' | 'front';
  spin?: boolean;
  className?: string;
}

const GREY = new THREE.Color('#9aa0ad');
const AXIS: Record<'x' | 'y', THREE.Vector3> = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0) };
const TURN_SECONDS = 1.8, REST = 0.7, HOLD = 1.1;

function handTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.font = '96px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('👆', 64, 70);
  return new THREE.CanvasTexture(c);
}

function makeArrow(axis: THREE.Vector3, camDir: THREE.Vector3, dir: Dir, overTop: boolean): THREE.Group {
  const group = new THREE.Group();
  // Capas de delante/atrás: la flecha pasa por arriba, igual que dice la frase ("su parte de arriba va hacia…").
  const u = overTop ? new THREE.Vector3(0, 1, 0) : camDir.clone().sub(axis.clone().multiplyScalar(camDir.dot(axis))).normalize();
  if (u.lengthSq() < 0.01) u.set(0, 1, 0);
  const w = new THREE.Vector3().crossVectors(axis, u);
  const center = axis.clone();
  // Cola lejos, punta cerca del punto más cercano a la cámara: así la punta apunta "a lo ancho" de la pantalla.
  const r = 2.35, tail = THREE.MathUtils.degToRad(85), tip = THREE.MathUtils.degToRad(30);
  const [t0, t1] = dir === 'cw' ? [tail, -tip] : [-tail, tip];
  const at = (t: number) => center.clone().add(u.clone().multiplyScalar(r * Math.cos(t))).add(w.clone().multiplyScalar(r * Math.sin(t)));
  const arc = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => at(t0 + (t1 - t0) * (i / 24) * 0.9)));
  const mk = (radius: number, color: string, order: number) => {
    const m = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(arc, 48, radius, 10, false), m);
    tube.renderOrder = order;
    const head = new THREE.Mesh(new THREE.ConeGeometry(radius * 3.2, radius * 7, 20), m);
    const end = at(t1), before = at(t1 - (t1 - t0) * 0.07);
    head.position.copy(before);
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(before).normalize());
    head.position.add(end.clone().sub(before).multiplyScalar(0.6));
    head.renderOrder = order;
    group.add(tube, head);
  };
  mk(0.12, '#ffffff', 10);
  mk(0.08, '#d6249f', 11);
  return group;
}

export default function CubeView(props: CubeViewProps) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{
    stickers: THREE.Mesh[]; bodyMat: THREE.MeshStandardMaterial; cubies: THREE.Object3D[]; root: THREE.Group; pivot: THREE.Group;
    camera: THREE.PerspectiveCamera; controls?: OrbitControls; arrow?: THREE.Group; hand: THREE.Sprite;
    props: CubeViewProps | null; t0: number; pausedAt: number | null; wholeT0: number;
  } | null>(null);

  // Montaje único de la escena
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight('#ffffff', 1.6));
    const dl = new THREE.DirectionalLight('#ffffff', 1.6); dl.position.set(4, 8, 6); scene.add(dl);
    // Luz azulada de contorno: separa el cuerpo oscuro del cubo del cielo de noche.
    const rim = new THREE.DirectionalLight('#9db4ff', 1.2); rim.position.set(-6, 3, -5); scene.add(rim);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    const root = new THREE.Group(); scene.add(root);
    const pivot = new THREE.Group(); root.add(pivot);

    const body = new RoundedBoxGeometry(0.97, 0.97, 0.97, 3, 0.1);
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#1c1d26', roughness: 0.6 });
    const stickerGeo = new THREE.PlaneGeometry(0.82, 0.82);
    const cubieMap = new Map<string, THREE.Object3D>();
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      if (!x && !y && !z) continue;
      const g = new THREE.Group(); g.position.set(x, y, z);
      g.add(new THREE.Mesh(body, bodyMat));
      g.userData.pos = [x, y, z];
      root.add(g); cubieMap.set(`${x},${y},${z}`, g);
    }
    const stickers = FACELETS.map((f) => {
      const m = new THREE.Mesh(stickerGeo, new THREE.MeshStandardMaterial({ color: GREY, roughness: 0.35, emissive: '#000000' }));
      const n = new THREE.Vector3(...f.normal);
      m.position.copy(n.clone().multiplyScalar(0.49));
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      cubieMap.get(f.pos.join(','))!.add(m);
      return m;
    });
    const hand = new THREE.Sprite(new THREE.SpriteMaterial({ map: handTexture(), depthTest: false, transparent: true }));
    hand.scale.set(0.9, 0.9, 0.9); hand.renderOrder = 20; hand.visible = false;

    api.current = { stickers, bodyMat, cubies: [...cubieMap.values()], root, pivot, camera, hand, props: null, t0: performance.now(), pausedAt: null, wholeT0: performance.now() };

    const resize = () => {
      const w = el.clientWidth || 300, h = el.clientHeight || 300;
      renderer.setSize(w, h); camera.aspect = w / h;
      const fit = Math.max(1, 1 / camera.aspect);
      camera.fov = 32 * Math.min(1.6, fit); camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      frame();
      renderer.render(scene, camera);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); api.current?.controls?.dispose();
      renderer.dispose(); el.removeChild(renderer.domElement); api.current = null;
    };
  }, []);

  function resetLayer() {
    const a = api.current!;
    for (const c of [...a.pivot.children]) if (c !== a.hand) { a.root.attach(c); }
    a.pivot.rotation.set(0, 0, 0);
    for (const c of a.cubies) { const p = c.userData.pos; c.position.set(p[0], p[1], p[2]); c.rotation.set(0, 0, 0); }
    a.pivot.remove(a.hand); a.hand.visible = false;
  }

  function frame() {
    const a = api.current; if (!a) return;
    const p = a.props; if (!p) return;
    const now = performance.now();
    if (a.controls) a.controls.update();
    // Pulso de resaltado
    const pulse = 0.5 + 0.5 * Math.sin(now / 260);
    FACELETS.forEach((f, i) => {
      const mat = a.stickers[i].material as THREE.MeshStandardMaterial;
      const isErr = p.pulseFacelets?.includes(i);
      const isFace = p.pulseFace === f.face;
      mat.emissive.setRGB(isFace ? 0.25 * pulse : 0, isFace ? 0.25 * pulse : 0, isFace ? 0.25 * pulse : 0);
      if (isErr) mat.emissive.setRGB(0.9 * pulse, 0.1 * pulse, 0.5 * pulse);
      const glow = !!p.glowFacelets?.includes(i);
      if (glow) {
        // Brillo: se ilumina con su propio color (más un poco de blanco), así no cambia de tono.
        const c = mat.color;
        mat.emissive.setRGB((c.r * 0.55 + 0.12) * pulse, (c.g * 0.55 + 0.12) * pulse, (c.b * 0.55 + 0.12) * pulse);
      }
      const k = glow ? 1 + 0.1 * pulse : 1;
      a.stickers[i].scale.set(k, k, 1);
    });
    // Giros de cubo entero (guía de escaneo)
    const base = new THREE.Quaternion();
    for (const r of p.baseTurns ?? []) base.premultiply(new THREE.Quaternion().setFromAxisAngle(AXIS[r.axis], THREE.MathUtils.degToRad(r.deg)));
    const whole = p.wholeTurns ?? [];
    if (whole.length) {
      const per = 1.3, cycle = REST + whole.length * per + 1.6;
      const t = ((now - a.wholeT0) / 1000) % cycle;
      const q = base.clone();
      whole.forEach((r, i) => {
        const k = THREE.MathUtils.clamp((t - REST - i * per) / per, 0, 1);
        const e = k * k * (3 - 2 * k);
        q.premultiply(new THREE.Quaternion().setFromAxisAngle(AXIS[r.axis], THREE.MathUtils.degToRad(r.deg) * e));
      });
      a.root.quaternion.copy(q);
    } else if (p.spin) {
      a.root.quaternion.setFromEuler(new THREE.Euler(0.3 * Math.sin(now / 1400), now / 2200, 0));
    } else if (!p.orbit) {
      a.root.quaternion.copy(base);
    }
    // Demostración de giro de capa
    if (p.demo) {
      const d = p.demo;
      const elapsed = ((a.pausedAt ?? now) - a.t0) / 1000;
      const cycle = REST + TURN_SECONDS + HOLD;
      const t = elapsed % cycle;
      const k = THREE.MathUtils.clamp((t - REST) / TURN_SECONDS, 0, 1);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const axis = new THREE.Vector3(...FACE_NORMAL[d.face]);
      a.pivot.quaternion.setFromAxisAngle(axis, (d.dir === 'cw' ? -1 : 1) * (Math.PI / 2) * e);
    }
  }

  // Sincronizar props → escena
  useEffect(() => {
    const a = api.current; if (!a) return;
    const prev = a.props; a.props = props;
    const p = props;
    a.bodyMat.color.set(bodyHex());
    // Colores y atenuado de lo que no se mueve
    const layer = p.demo ? FACE_NORMAL[p.demo.face] : null;
    FACELETS.forEach((f, i) => {
      const c = p.colors[i];
      const col = c ? new THREE.Color(DISPLAY_HEX[c]) : GREY.clone();
      if (layer && dot(f.pos, layer) !== 1) col.lerp(new THREE.Color('#5b6070'), 0.55);
      (a.stickers[i].material as THREE.MeshStandardMaterial).color.copy(col);
    });
    // Cámara
    const camPos = p.view === 'front' ? new THREE.Vector3(1.6, 2.6, 9.5) : new THREE.Vector3(4.6, 4.4, 8.6);
    if (!prev || prev.view !== p.view || !a.controls) {
      a.camera.position.copy(camPos); a.camera.lookAt(0, 0, 0);
    }
    // Órbita con el dedo
    if (p.orbit && !a.controls) {
      const canvas = host.current!.querySelector('canvas')!;
      a.controls = new OrbitControls(a.camera, canvas);
      a.controls.enablePan = false; a.controls.enableZoom = false; a.controls.enableDamping = true;
    } else if (!p.orbit && a.controls) {
      a.controls.dispose(); a.controls = undefined; a.camera.position.copy(camPos); a.camera.lookAt(0, 0, 0);
    }
    // Demo: reconstruir capa, flecha y mano cuando cambia el movimiento o se pide "ver otra vez"
    const demoChanged = !prev || prev.demo?.face !== p.demo?.face || prev.demo?.dir !== p.demo?.dir || prev.demo?.playKey !== p.demo?.playKey || prev.colors !== p.colors;
    if (demoChanged) {
      resetLayer();
      if (a.arrow) { a.root.remove(a.arrow); a.arrow = undefined; }
      if (p.demo) {
        const axis = FACE_NORMAL[p.demo.face];
        for (const c of a.cubies) if (dot(c.userData.pos, axis) === 1) a.pivot.attach(c);
        const camDir = camPos.clone().normalize();
        a.arrow = makeArrow(new THREE.Vector3(...axis), camDir, p.demo.dir, p.demo.face === 'F' || p.demo.face === 'B');
        a.root.add(a.arrow);
        // La mano va sobre la pegatina más visible de la capa y gira con ella
        let best = -Infinity, bestPos = new THREE.Vector3();
        for (const f of FACELETS) {
          if (dot(f.pos, axis) !== 1) continue;
          const n = new THREE.Vector3(...f.normal);
          if (n.equals(new THREE.Vector3(...axis)) && p.demo.face !== 'F' && p.demo.face !== 'U' && p.demo.face !== 'R') continue;
          const pos = new THREE.Vector3(...f.pos).add(n.clone().multiplyScalar(0.75));
          const score = n.dot(camDir) * 2 + pos.dot(camDir);
          if (score > best) { best = score; bestPos = pos; }
        }
        a.hand.position.copy(bestPos); a.hand.visible = true; a.pivot.add(a.hand);
        a.t0 = performance.now(); a.pausedAt = null;
      }
    }
    if (p.demo) {
      if (p.demo.paused && a.pausedAt === null) a.pausedAt = performance.now();
      if (!p.demo.paused && a.pausedAt !== null) { a.t0 += performance.now() - a.pausedAt; a.pausedAt = null; }
    }
    const wholeKey = JSON.stringify([p.baseTurns, p.wholeTurns]);
    if (!prev || JSON.stringify([prev.baseTurns, prev.wholeTurns]) !== wholeKey) a.wholeT0 = performance.now();
  });

  return <div ref={host} className={props.className ?? 'cube-view'} aria-hidden="true" />;
}
