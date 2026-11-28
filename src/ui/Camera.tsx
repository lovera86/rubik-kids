import { useEffect, useRef, useState } from 'react';
import { ColorName, DISPLAY_HEX } from '../core/colors';
import { CANONICAL_LAB, Lab, RGB, classify, labDistance, rgbToLab, sampleGrid } from '../vision/color';

/**
 * CaptureFlow por VÍDEO: la cámara mira continuamente (unas 7 veces por segundo) los 9 cuadros de la guía.
 * Cuando la lectura se mantiene igual ~1 segundo, se "captura" sola, con la mediana de todos esos
 * fotogramas (más estable que una foto). No se guarda ninguna imagen: solo 9 colores medios.
 * Limitación declarada: no se detecta la cuadrícula ni se corrige la perspectiva automáticamente;
 * el encuadre lo da la guía.
 */
const GUIDE = 0.72;        // fracción del lado del vídeo visible que ocupa la guía
const EVERY_MS = 140;      // análisis por fotograma
const STABLE_FRAMES = 7;   // ~1 s quieto
const MAX_DIST = 48;       // cada casilla debe parecerse a algún color de cubo (evita capturar el fondo)

interface Props {
  refs: Partial<Record<ColorName, Lab>>;
  /** Se llama cuando una cara se ha visto quieta y clara. */
  onStable: (rgbs: RGB[]) => void;
  onError: (msg: string) => void;
  /** Mientras sea false no se captura (p. ej. mientras se procesa la anterior). */
  active?: boolean;
}

export default function Camera({ refs, onStable, onError, active = true }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const history = useRef<{ key: string; rgbs: RGB[] }[]>([]);
  const lastFired = useRef<string | null>(null);
  const [live, setLive] = useState<ColorName[] | null>(null);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [flash, setFlash] = useState(false);
  const cb = useRef({ onStable, refs, active });
  cb.current = { onStable, refs, active };

  useEffect(() => {
    let stream: MediaStream | null = null, stopped = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { onError('Este navegador no permite usar la cámara.'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        setReady(true);
      } catch {
        onError('No hemos podido abrir la cámara. Puedes pintar los colores a mano.');
      }
    })();
    return () => { stopped = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  function grab(): RGB[] | null {
    const v = video.current;
    if (!v || !v.videoWidth) return null;
    const side = Math.min(v.videoWidth, v.videoHeight);
    const crop = side * GUIDE;
    const c = (canvas.current ??= document.createElement('canvas'));
    const S = 180;
    c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(v, (v.videoWidth - crop) / 2, (v.videoHeight - crop) / 2, crop, crop, 0, 0, S, S);
    return sampleGrid(g.getImageData(0, 0, S, S).data, S, 0, 0, S); // la imagen se descarta aquí
  }

  useEffect(() => {
    if (!ready) return;
    const id = setInterval(() => {
      const rgbs = grab();
      if (!rgbs) return;
      const { refs, active, onStable } = cb.current;
      const labs = rgbs.map(rgbToLab);
      const classes = labs.map((l) => classify(l, refs));
      setLive(classes);
      const clear = labs.every((l, i) => labDistance(l, refs[classes[i]] ?? CANONICAL_LAB[classes[i]]) < MAX_DIST);
      const key = classes.join(',');
      const h = history.current;
      if (!clear) { h.length = 0; lastFired.current = null; setProgress(0); return; } // se apartó el cubo: se puede volver a capturar
      if (h.length && h[h.length - 1].key !== key) h.length = 0;
      h.push({ key, rgbs });
      // No repetir la misma cara sin haberla movido
      if (key === lastFired.current) { setProgress(0); return; }
      setProgress(Math.min(1, h.length / STABLE_FRAMES));
      if (h.length >= STABLE_FRAMES && active) {
        const med = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
        const avg: RGB[] = Array.from({ length: 9 }, (_, k) => [0, 1, 2].map((ch) => med(h.map((f) => f.rgbs[k][ch]))) as RGB);
        lastFired.current = key;
        h.length = 0;
        setProgress(0);
        setFlash(true); setTimeout(() => setFlash(false), 350);
        onStable(avg);
      }
    }, EVERY_MS);
    return () => clearInterval(id);
  }, [ready]);

  return (
    <div className="camera">
      <div className={`camera-box ${flash ? 'flash' : ''}`}>
        <video ref={video} playsInline muted />
        <div className="guide" style={{ width: `${GUIDE * 100}%`, height: `${GUIDE * 100}%` }}>
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="guide-cell">
              {live && <span className="live-dot" style={{ background: DISPLAY_HEX[live[i]] }} />}
            </div>
          ))}
        </div>
        <div className="stable-bar" style={{ width: `${progress * 100}%` }} />
        {!ready && <div className="camera-wait">Abriendo la cámara…</div>}
      </div>
      <p className="hint">Encaja la cara en los 9 cuadros y quédate quieto un momento. Mejor con buena luz y sin brillos.</p>
    </div>
  );
}
