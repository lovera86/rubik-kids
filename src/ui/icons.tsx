/**
 * Iconos propios de Rubik Kids (línea redondeada, 24×24), para que encajen con el tema "espacio".
 * Se pintan con currentColor; en los botones redondos de arriba usan el degradado #ico-grad.
 */
const P: Record<string, string> = {
  back: 'M19 12H5 M11 6l-6 6 6 6',
  forward: 'M5 12h14 M13 6l6 6-6 6',
  up: 'M12 19V5 M6 11l6-6 6 6',
  down: 'M12 5v14 M6 13l6 6 6-6',
  home: 'M3.5 11.2 12 4.5l8.5 6.7 M6 9.5V20h4.5v-5.5h3V20H18V9.5',
  sound: 'M4 9.5v5h3.5L12.5 19V5L7.5 9.5z M15.8 9a4.2 4.2 0 0 1 0 6 M18.5 6.3a8 8 0 0 1 0 11.4',
  mute: 'M4 9.5v5h3.5L12.5 19V5L7.5 9.5z M16.5 9.5l5 5 M21.5 9.5l-5 5',
  gear: 'M12 2.8v2.6 M12 18.6v2.6 M2.8 12h2.6 M18.6 12h2.6 M5.5 5.5l1.8 1.8 M16.7 16.7l1.8 1.8 M5.5 18.5l1.8-1.8 M16.7 7.3l1.8-1.8 M12 6.6a5.4 5.4 0 1 1 0 10.8 5.4 5.4 0 0 1 0-10.8z M12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  book: 'M12 6.5C10.3 5 7.8 4.5 4 4.8v13.5c3.8-.3 6.3.2 8 1.7 1.7-1.5 4.2-2 8-1.7V4.8c-3.8-.3-6.3.2-8 1.7z M12 6.5V20',
  play: 'M7.5 5v14l11-7z',
  pause: 'M8.5 5.5v13 M15.5 5.5v13',
  replay: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3 M4.5 4.5v4h4',
  check: 'M4.5 12.5l5 5L20 7',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.7.3-1.2 1-1.2 1.8v.5 M12 17.2v.1',
  letters: 'M2.5 18 7 6l4.5 12 M4.2 14h5.6 M20.5 12.5V18 M18 18a2.5 2.8 0 1 1 0-5.6 2.5 2.8 0 0 1 0 5.6z',
  eye: 'M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z M12 9.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6z',
  camera: 'M4.5 7h9a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 3 15.5v-7A1.5 1.5 0 0 1 4.5 7z M15 10.5 21 7v10l-6-3.5',
  pencil: 'M4 20l1.2-4.8L15.6 4.8a2.1 2.1 0 0 1 3 3L8.2 18.2z M13.8 6.6l3 3',
  timer: 'M12 21a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15z M12 13.5V10 M9.5 2.8h5 M12 2.8V6 M18.3 6.8l1.4-1.4',
  trophy: 'M7.5 4h9v5a4.5 4.5 0 0 1-9 0z M7.5 6H4.5a3 3 0 0 0 3.2 4 M16.5 6h3a3 3 0 0 1-3.2 4 M12 13.5V17 M8.5 20.5h7 M10 17h4v3.5h-4z',
  dice: 'M6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-11A2.5 2.5 0 0 1 6.5 4z M8.5 8.5h.01 M15.5 8.5h.01 M12 12h.01 M8.5 15.5h.01 M15.5 15.5h.01',
  gamepad: 'M7 8h10a4.5 4.5 0 0 1 4.4 5.4l-.7 3.3a2.4 2.4 0 0 1-4 1.2L14.6 16H9.4l-2.1 1.9a2.4 2.4 0 0 1-4-1.2l-.7-3.3A4.5 4.5 0 0 1 7 8z M8 10.8v3.4 M6.3 12.5h3.4 M15.5 11.5h.01 M17.5 13.5h.01',
  close: 'M6.5 6.5l11 11 M17.5 6.5l-11 11',
  warning: 'M12 4 21.5 20h-19z M12 10v4.5 M12 17.3v.1',
  sparkle: 'M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z',
  cube: 'M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z M4 7.4l8 4.6 8-4.6 M12 12v9.2',
  lock: 'M6.5 11h11a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5v-6A1.5 1.5 0 0 1 6.5 11z M8 11V8a4 4 0 0 1 8 0v3',
  mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M5.5 11a6.5 6.5 0 0 0 13 0 M12 17.5V21',
  thumbUp: 'M7 10.5V20H4v-9.5z M7 10.5 11 3.5c1.4 0 2.4 1.1 2.1 2.5l-.6 3.3H19a2 2 0 0 1 2 2.3l-1.2 6.6A2.2 2.2 0 0 1 17.6 20H7',
  thumbDown: 'M17 13.5V4h3v9.5z M17 13.5 13 20.5c-1.4 0-2.4-1.1-2.1-2.5l.6-3.3H5a2 2 0 0 1-2-2.3l1.2-6.6A2.2 2.2 0 0 1 6.4 4H17',
  undo: 'M9 13.5 4 8.5l5-5 M4 8.5h10a6 6 0 0 1 0 12h-3',
  rotateCw: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3 M19.5 4.5v4h-4',
  rotateCcw: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3 M4.5 4.5v4h4',
  question: 'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M9.8 8.6a2.3 2.3 0 1 1 3.2 2.1c-.6.3-1 .8-1 1.5v.3 M12 14.6v.1',
  heart: 'M12 20s-7.2-4.4-8.9-9C1.9 7.6 4 4.6 7.2 4.6c2 0 3.4 1.1 4.8 2.9 1.4-1.8 2.8-2.9 4.8-2.9 3.2 0 5.3 3 4.1 6.4C19.2 15.6 12 20 12 20z',
  shuffle: 'M3 7h3.5l11 10H21 M3 17h3.5l3.2-2.9 M14.3 9.9 17.5 7H21 M18.5 4.5 21 7l-2.5 2.5 M18.5 14.5 21 17l-2.5 2.5',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z M12 12.8a.8.8 0 1 0 0-1.6.8.8 0 0 0 0 1.6z',
  pair: 'M8.5 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M15.5 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
  edge: 'M3.5 16.5 16.5 3.5l4 4-13 13z M7.5 12.5l2 2 M10.5 9.5l2 2 M13.5 6.5l2 2',
  corner: 'M4 4v16h16z M8 12v4h4z',
  planet: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z M7.6 13.4C4.2 15.3 2.2 17.2 2.8 18.2c.9 1.6 6.4-.4 12.2-4.4 5.8-4 9.9-8.3 9-9.9-.6-1-3.1-.6-6.4.9',
  bulb: 'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z',
  touch: 'M9 12V5.5a1.5 1.5 0 0 1 3 0V11 M12 10V8.5a1.5 1.5 0 0 1 3 0V11 M15 10.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-.8a6 6 0 0 1-5-2.7L3.6 15.2A1.5 1.5 0 0 1 6 13.4L9 16',
  hand: 'M8 13V6a1.5 1.5 0 0 1 3 0v5 M11 10.5V4.5a1.5 1.5 0 0 1 3 0v6 M14 10.5v-4a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.6-2.2L3 16.2a1.5 1.5 0 0 1 2.2-2L8 16.5',
  party: 'M4 20 8.5 8.5l7 7z M13 4.5c.5 1.5 0 2.5-1 3.2 M19.5 11c-1.5-.5-2.5 0-3.2 1 M16.5 4.5l.01 0 M20 8l.01 0 M18 2.5l.01 0',
};
const FILLED = new Set(['play']);

export type IconName = keyof typeof P;

export function Icon({ name, className = '', title }: { name: IconName; className?: string; title?: string }) {
  return (
    <svg className={`ico ${FILLED.has(name) ? 'ico-fill' : ''} ${className}`} viewBox="0 0 24 24" aria-hidden={!title} role={title ? 'img' : undefined}>
      {title && <title>{title}</title>}
      <path d={P[name]} />
    </svg>
  );
}

/** Estrella dorada rellena (niveles y misiones). */
export function Star({ className = '' }: { className?: string }) {
  return (
    <svg className={`star-ico ${className}`} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" />
    </svg>
  );
}

/** Degradado compartido (rosa → azul) para los iconos de la barra de arriba. Se pinta una vez. */
export function IconDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <linearGradient id="ico-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffd166" />
          <stop offset="0.5" stopColor="#ff7ad9" />
          <stop offset="1" stopColor="#8ab4ff" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Cohete de colores para la portada. */
export function Rocket({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden>
      <path d="M24 6c6 4 9 11 8.5 19L28 31h-8l-4.5-6C15 17 18 10 24 6z" fill="#eef2ff" stroke="#c7d2fe" strokeWidth="1.2" />
      <circle cx="24" cy="18" r="3.6" fill="#38bdf8" stroke="#1e3a8a" strokeWidth="1.2" />
      <path d="M15.6 25 10 31l7 1 3-1z M32.4 25 38 31l-7 1-3-1z" fill="#ff5fa2" />
      <path d="M20 31h8l-1.5 4h-5z" fill="#94a3b8" />
      <path d="M21.5 35c.5 3 1.5 5 2.5 7 1-2 2-4 2.5-7z" fill="#ffb347" />
    </svg>
  );
}
