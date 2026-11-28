import { useEffect, useRef, useState } from 'react';
import { ColorName, DISPLAY_HEX } from '../core/colors';
import { CANONICAL_LAB, Lab, RGB, classify, colorDistance, rgbToLab, sampleGrid } from '../vision/color';
import { gridDelta } from '../vision/videoScan';

/**
 * CaptureFlow por VÍDEO: la cámara mira continuamente (unas 7 veces por segundo) los 9 cuadros de la guía.
 * Cuando una cara se queda quieta ~1,5 s en la guía se guarda sola, con la mediana de todos esos
 * fotogramas (más estable que una foto). No se guarda ninguna imagen: solo 9 colores medios.
 * Limitación declarada: no se detecta la cuadrícula ni se corrige la perspectiva automáticamente;
 * el encuadre lo da la guía.
 */
const GUIDE = 0.72;        // fracción del lado del vídeo visible que ocupa la guía
const EVERY_MS = 120;      // análisis por fotograma (~8 por segundo)
const STABLE_FRAMES = 12;  // ~1,5 s quieto: más lento pero más preciso
const MOVE_DIST = 9;      // cambio medio entre fotogramas que se considera "se está moviendo"
const SAME_DIST = 18;      // no repetir la cara recién guardada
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
  const lastFired = useRef<RGB[] | null>(null);
  const [live, setLive] = useState<ColorName[] | null>(null);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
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
      // ¿Hay una cara de cubo en la guía? Las casillas muy oscuras y sin color (negro) siempre valen:
      // con el autoexposición del móvil el negro sale gris y ruidoso.
      const isDark = (l: Lab) => l[0] < 45 && Math.hypot(l[1], l[2]) < 22;
      const clear = labs.every((l, i) => isDark(l) || colorDistance(l, refs[classes[i]] ?? CANONICAL_LAB[classes[i]], classes[i]) < MAX_DIST);
      const h = history.current;
      if (!clear) { h.length = 0; setProgress(0); if (lastFired.current) lastFired.current = null; return; }
      // Quieto = las 9 casillas casi iguales que en el fotograma anterior (por distancia, no por nombre,
      // así el ruido de las casillas oscuras no reinicia la cuenta).
      if (h.length && gridDelta(h[h.length - 1].rgbs, rgbs) > MOVE_DIST) h.length = 0;
      h.push({ key: '', rgbs });
      if (lastFired.current && gridDelta(lastFired.current, rgbs) < SAME_DIST) { setProgress(0); return; }
      setProgress(Math.min(1, h.length / STABLE_FRAMES));
      if (h.length >= STABLE_FRAMES && active) {
        const med = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
        const avg: RGB[] = Array.from({ length: 9 }, (_, k) => [0, 1, 2].map((ch) => med(h.map((f) => f.rgbs[k][ch]))) as RGB);
        lastFired.current = avg;
        h.length = 0;
        setProgress(0);
        onStable(avg);
      }
    }, EVERY_MS);
    return () => clearInterval(id);
  }, [ready]);

  return (
    <div className="camera">
      <div className="camera-box">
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
      <p className="hint">Pon una cara en los 9 cuadros y quédate quieto hasta que la barra verde se llene. Mejor con buena luz y sin brillos.</p>
    </div>
  );
}
