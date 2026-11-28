import { useEffect, useMemo, useState } from 'react';
import CubeView from '../render/CubeView';
import { COLOR_ES, ColorName, faceStringToColors } from '../core/colors';
import { SOLVED, applyMovesStr, parseMoves } from '../core/moves';
import { LESSONS, lessonText } from './lessons';
import { SpeakButton } from './widgets';
import { Icon } from './icons';

const SCHEME = { U: 'white', R: 'red', F: 'green', D: 'yellow', L: 'orange', B: 'blue' } as const;
const PIECES = {
  centers: [4],
  edges: [1, 3, 5, 7],
  corners: [0, 2, 6, 8],
};

/** "¿Cómo funciona el cubo?": lecciones cortas con dibujo 3D y voz, una por pantalla. */
export default function Learn({ say, onBack }: { say: (t: string, force?: boolean) => void; onBack: () => void }) {
  const [i, setI] = useState(0);
  const [playKey, setPlayKey] = useState(0);
  const l = LESSONS[i];
  const text = lessonText(l, COLOR_ES.white);
  const solved = useMemo(() => faceStringToColors(SOLVED, { ...SCHEME }) as ColorName[], []);
  const mixed = useMemo(() => faceStringToColors(applyMovesStr(SOLVED, parseMoves("R U F' L2 D B' U2 R' F2 L D'")), { ...SCHEME }) as ColorName[], []);
  const pulse = l.pulse ? Array.from({ length: 54 }, (_, k) => k).filter((k) => PIECES[l.pulse!].includes(k % 9)) : undefined;

  useEffect(() => { say(text); setPlayKey((k) => k + 1); }, [i]);

  return (
    <section className="screen learn">
      <div className="steps-dots" aria-label={`Lección ${i + 1} de ${LESSONS.length}`}>
        {LESSONS.map((_, k) => (
          <button key={k} className={`dot ${k < i ? 'done' : k === i ? 'now' : ''}`} onClick={() => setI(k)} aria-label={`Lección ${k + 1}`}>{k + 1}</button>
        ))}
      </div>
      <h2><Icon name={l.icon} /> {l.title}</h2>
      <CubeView key={i} colors={l.scrambled ? mixed : solved} spin={!l.demo} orbit
        demo={l.demo ? { ...l.demo, playKey, paused: false } : null} glowFacelets={pulse}
        view={l.demo ? 'teach' : 'front'} className="cube-view big" />
      <div className="say">
        <p className="lead">{text}</p>
        <SpeakButton onClick={() => say(text, true)} />
      </div>
      <div className="row">
        <button className="btn big" disabled={i === 0} onClick={() => setI(i - 1)}><Icon name="back" /> Antes</button>
        {i < LESSONS.length - 1
          ? <button className="btn big primary" onClick={() => setI(i + 1)}>Siguiente <Icon name="forward" /></button>
          : <button className="btn big primary" onClick={onBack}><Icon name="gamepad" /> ¡A jugar!</button>}
      </div>
      <button className="btn link" onClick={onBack}><Icon name="home" /> Volver al inicio</button>
    </section>
  );
}
