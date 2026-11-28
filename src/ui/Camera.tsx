import { useEffect, useRef, useState } from 'react';
import { ColorName, DISPLAY_HEX } from '../core/colors';
import { Lab, RGB, classify, rgbToLab, sampleGrid } from '../vision/color';

/**
 * CaptureFlow (cámara): vista en vivo con una guía 3×3 fija.
 * El niño (o el adulto) encaja la cara dentro de la guía; se mide el color del centro de cada casilla.
 * Limitación declarada: no se detecta la cuadrícula ni se corrige la perspectiva automáticamente;
 * el encuadre lo da la guía y cualquier casilla se puede corregir a mano.
 */
const GUIDE = 0.72; // fracción del lado del vídeo visible que ocupa la guía

interface Props {
  refs: Partial<Record<ColorName, Lab>>;
  onCapture: (rgbs: RGB[]) => void;
  onError: (msg: string) => void;
  label?: string;
}

export default function Camera({ refs, onCapture, onError, label = 'HACER FOTO' }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [live, setLive] = useState<ColorName[] | null>(null);
  const [ready, setReady] = useState(false);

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
    const S = 240;
    c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    // Recorte central (el contenedor es cuadrado con object-fit: cover)
    g.drawImage(v, (v.videoWidth - crop) / 2, (v.videoHeight - crop) / 2, crop, crop, 0, 0, S, S);
    const img = g.getImageData(0, 0, S, S);
    return sampleGrid(img.data, S, 0, 0, S); // la imagen se descarta aquí; solo quedan 9 colores medios
  }

  useEffect(() => {
    if (!ready) return;
    const id = setInterval(() => {
      const s = grab();
      if (s) setLive(s.map((rgb) => classify(rgbToLab(rgb), refs)));
    }, 350);
    return () => clearInterval(id);
  }, [ready, refs]);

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
        {!ready && <div className="camera-wait">Abriendo la cámara…</div>}
      </div>
      <p className="hint">Encaja la cara dentro de los 9 cuadros. Mejor con buena luz y sin brillos.</p>
      <button className="btn big primary" disabled={!ready} onClick={() => { const s = grab(); if (s) onCapture(s); }}>
        📸 {label}
      </button>
    </div>
  );
}
