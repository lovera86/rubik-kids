import { useCallback, useEffect, useMemo, useState } from 'react';
import CubeView from './render/CubeView';
import Camera from './ui/Camera';
import { ColorPicker, FaceGrid, Net, Palette, SpeakButton, Sticker } from './ui/widgets';
import { COLOR_ES, ColorName, centersOf, faceStringToColors } from './core/colors';
import { FACES, Face } from './core/geometry';
import { SOLVED, applyMovesStr, invertMove, isSolvedStr } from './core/moves';
import { validateColors } from './core/validator';
import { Instruction, missionCount, translateSolution } from './core/translator';
import { checkFaceFor, diagnose, faceSlice } from './core/recovery';
import { Lab, RGB, classify, nameCenters, rgbToLab } from './vision/color';
import { SCAN_STEPS, Session, baseTurnsFor, clearSession, loadSession, newSession, saveSession } from './ui/session';
import { AudioSettings, loadAudio, saveAudio, speak, stopSpeaking } from './ui/speech';
import { solveInWorker, warmUpSolver } from './ui/solverClient';

const SOLVED_COLORS: ColorName[] = faceStringToColors(SOLVED, { U: 'white', R: 'red', F: 'green', D: 'yellow', L: 'orange', B: 'blue' });

/** Referencias de color calibradas con los centros fotografiados. */
function refsFrom(s: Session): Partial<Record<ColorName, Lab>> {
  const refs: Partial<Record<ColorName, Lab>> = {};
  FACES.forEach((f, fi) => {
    const lab = s.centerLab?.[f]; const name = s.colors[fi * 9 + 4];
    if (lab && name) refs[name] = lab;
  });
  return refs;
}

/** Tras las 6 fotos: nombra los centros (todos distintos) y reclasifica todo con esa calibración. */
function finalizeCameraScan(s: Session): Session {
  const labs = FACES.map((f) => s.centerLab?.[f]);
  if (labs.some((l) => !l)) return s;
  const names = nameCenters(labs as Lab[]);
  const colors = s.colors.slice();
  FACES.forEach((_, fi) => { if (!s.fixed[fi * 9 + 4]) colors[fi * 9 + 4] = names[fi]; });
  const refs: Partial<Record<ColorName, Lab>> = {};
  FACES.forEach((f, fi) => { refs[colors[fi * 9 + 4]!] = s.centerLab![f]!; });
  colors.forEach((c, i) => {
    if (i % 9 === 4 || s.fixed[i] || !s.raw[i]) return;
    colors[i] = classify(rgbToLab(s.raw[i]!), refs);
  });
  return { ...s, colors };
}

export default function App() {
  const [s, setS] = useState<Session>(() => newSession());
  const [saved] = useState(() => loadSession());
  const [audio, setAudio] = useState<AudioSettings>(loadAudio);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => { warmUpSolver(); }, []);
  useEffect(() => { if (s.phase !== 'welcome') saveSession(s); }, [s]);
  useEffect(() => saveAudio(audio), [audio]);

  const say = useCallback((t: string, force = false) => speak(t, audio, force), [audio]);
  const update = (p: Partial<Session>) => setS((o) => ({ ...o, ...p }));

  return (
    <div className="app">
      <header className="top">
        <div className="brand"><span className="logo">🧩</span> Rubik Kids</div>
        <div className="top-actions">
          <button className="icon-btn" aria-label={audio.enabled ? 'Quitar la voz' : 'Poner la voz'}
            onClick={() => { if (audio.enabled) stopSpeaking(); setAudio({ ...audio, enabled: !audio.enabled }); }}>
            {audio.enabled ? '🔊' : '🔇'}
          </button>
          <button className="icon-btn" aria-label="Ajustes para adultos" onClick={() => setShowSettings(!showSettings)}>⚙️</button>
        </div>
      </header>
      {showSettings && (
        <div className="settings">
          <label>Volumen de la voz
            <input type="range" min={0} max={1} step={0.1} value={audio.volume} onChange={(e) => setAudio({ ...audio, volume: Number(e.target.value) })} />
          </label>
          <p className="small">Las fotos se analizan en este dispositivo y no se guardan ni se envían. Solo se guarda el progreso aquí, sin cuenta.</p>
          <button className="btn" onClick={() => { clearSession(); setS(newSession()); setShowSettings(false); }}>Empezar de cero</button>
        </div>
      )}
      <main>
        <Screen s={s} setS={setS} update={update} say={say} saved={saved} />
      </main>
    </div>
  );
}

interface ScreenProps {
  s: Session; setS: React.Dispatch<React.SetStateAction<Session>>; update: (p: Partial<Session>) => void;
  say: (t: string, force?: boolean) => void; saved: Session | null;
}

function Screen(p: ScreenProps) {
  switch (p.s.phase) {
    case 'welcome': return <Welcome {...p} />;
    case 'scan-intro': return <ScanIntro {...p} />;
    case 'scan': return <Scan {...p} />;
    case 'review': return <Review {...p} />;
    case 'solving': return <Solving {...p} />;
    case 'hold': return <Hold {...p} />;
    case 'teach': return <Teach {...p} />;
    case 'check': return <Check {...p} />;
    case 'help': return <Help {...p} />;
    case 'done': return <Done {...p} />;
  }
}

/* ---------------- 3.1 Inicio ---------------- */
function Welcome({ update, say, saved, setS }: ScreenProps) {
  const canResume = saved && ['hold', 'teach', 'check', 'help', 'review', 'scan'].includes(saved.phase);
  useEffect(() => { say('¡Vamos a resolver tu cubo!'); }, []);
  return (
    <section className="screen center">
      <CubeView colors={SOLVED_COLORS} spin view="front" className="cube-view hero" />
      <h1>¡Vamos a resolver tu cubo!</h1>
      <button className="btn huge primary" onClick={() => update({ ...newSession(), phase: 'scan-intro' })}>EMPEZAR</button>
      {canResume && (
        <button className="btn big" onClick={() => setS({ ...saved!, phase: saved!.phase === 'check' || saved!.phase === 'help' ? 'teach' : saved!.phase })}>
          ⏯️ Seguir donde lo dejé
        </button>
      )}
    </section>
  );
}

/* ---------------- Permiso de cámara explicado ---------------- */
function ScanIntro({ s, update, say }: ScreenProps) {
  const text = 'Primero voy a mirar tu cubo. Le haremos una foto a cada una de sus 6 caras.';
  useEffect(() => { say(text); }, []);
  const start = (mode: 'camera' | 'manual') =>
    update({ mode, phase: 'scan', scanStep: 0, colors: Array(54).fill(null), raw: Array(54).fill(null), fixed: Array(54).fill(false), centerLab: null });
  return (
    <section className="screen center">
      <h2>{s.rescan ? 'Vamos a mirar tu cubo otra vez' : 'Vamos a mirar tu cubo'}</h2>
      <p className="lead">{text}</p>
      <div className="note">📷 Usaremos la cámara solo para ver los colores. Las fotos se miran aquí y <b>no se guardan ni se envían</b>.</div>
      <button className="btn huge primary" onClick={() => start('camera')}>📷 Usar la cámara</button>
      <button className="btn big" onClick={() => start('manual')}>🖍️ Pintar los colores a mano</button>
    </section>
  );
}

/* ---------------- 3.2 Escaneo guiado ---------------- */
function Scan({ s, setS, update, say }: ScreenProps) {
  const base = SCAN_STEPS[s.scanStep];
  const step = s.mode === 'manual' ? { ...base, say: base.say.replace(/(mirando )?(hacia|a) la cámara/g, (_m, g) => `${g ?? ''}hacia ti`) } : base;
  const [preview, setPreview] = useState<{ colors: ColorName[]; rgbs: RGB[] } | null>(null);
  const [manual, setManual] = useState<(ColorName | null)[]>(Array(9).fill(null));
  const [brush, setBrush] = useState<ColorName | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const refs = useMemo(() => refsFrom(s), [s.centerLab, s.colors]);

  useEffect(() => { setPreview(null); setManual(Array(9).fill(null)); say(step.say); }, [s.scanStep, s.mode]);

  const faceIdx = FACES.indexOf(step.face) * 9;
  const repeatedCenter = (c: ColorName | null) =>
    !!c && SCAN_STEPS.slice(0, s.scanStep).some((st) => s.colors[FACES.indexOf(st.face) * 9 + 4] === c);

  function accept(colors: (ColorName | null)[], rgbs: (RGB | null)[]) {
    setS((o) => {
      const next = { ...o, colors: o.colors.slice(), raw: o.raw.slice(), fixed: o.fixed.slice(), centerLab: { ...(o.centerLab ?? {}) } };
      for (let k = 0; k < 9; k++) {
        next.colors[faceIdx + k] = colors[k];
        next.raw[faceIdx + k] = rgbs[k];
        next.fixed[faceIdx + k] = o.mode === 'manual' || (preview ? preview.colors[k] !== colors[k] : false);
      }
      if (rgbs[4]) next.centerLab[step.face] = rgbToLab(rgbs[4]);
      if (o.scanStep < 5) return { ...next, scanStep: o.scanStep + 1 };
      const fin = o.mode === 'camera' ? finalizeCameraScan(next) : next;
      return { ...fin, phase: 'review' };
    });
  }

  const shown = s.colors.map((c, i) => (Math.floor(i / 9) === FACES.indexOf(step.face) ? null : c));
  const current = preview ? preview.colors : manual;
  const editColors = (i: number, c: ColorName) => {
    if (preview) setPreview({ ...preview, colors: preview.colors.map((x, k) => (k === i ? c : x)) });
    else setManual(manual.map((x, k) => (k === i ? c : x)));
  };

  return (
    <section className="screen">
      <div className="steps-dots" aria-label={`Cara ${s.scanStep + 1} de 6`}>
        {SCAN_STEPS.map((st, i) => <span key={st.face} className={`dot ${i < s.scanStep ? 'done' : i === s.scanStep ? 'now' : ''}`}>{i < s.scanStep ? '✓' : i + 1}</span>)}
      </div>
      <div className="scan-top">
        <CubeView colors={shown} baseTurns={baseTurnsFor(s.scanStep)} wholeTurns={step.turns} pulseFace={step.face} view="front" className="cube-view small" />
        <div className="say">
          <p className="lead">{step.say}</p>
          <SpeakButton onClick={() => say(step.say, true)} />
          {s.scanStep > 0 && <p className="small">La cara que brilla en el dibujo es la que tiene que mirar {s.mode === 'camera' ? 'a la cámara' : 'hacia ti'}.</p>}
        </div>
      </div>

      {s.mode === 'camera' && !preview && !camError && (
        <Camera refs={refs} onError={(m) => setCamError(m)} onCapture={(rgbs) => setPreview({ rgbs, colors: rgbs.map((x) => classify(rgbToLab(x), refs)) })} />
      )}
      {s.mode === 'camera' && camError && !preview && (
        <div className="note warn">
          {camError}
          <button className="btn big primary" onClick={() => update({ mode: 'manual' })}>🖍️ Pintar a mano</button>
        </div>
      )}

      {(preview || s.mode === 'manual') && (
        <div className="preview">
          <p className="lead">{preview ? '¿Se ven así los colores? Toca una casilla para cambiarla.' : 'Elige un color y toca las casillas para pintarlas como tu cubo.'}</p>
          {!preview && <Palette value={brush} onPick={setBrush} />}
          <FaceGrid colors={current} onTap={(i) => (preview || !brush ? setPick(i) : editColors(i, brush))} />
          {repeatedCenter(current[4]) && (
            <div className="note warn">El centro {COLOR_ES[current[4]!]} ya salió en otra cara. ¿Seguro que has girado el cubo como en el dibujo?</div>
          )}
          <div className="row">
            {preview && <button className="btn big" onClick={() => setPreview(null)}>🔁 Repetir foto</button>}
            <button className="btn big primary" disabled={current.some((c) => !c)}
              onClick={() => accept(current, preview ? preview.rgbs : Array(9).fill(null))}>
              {s.scanStep < 5 ? '¡Está bien! Siguiente' : '¡Está bien! Terminar'}
            </button>
          </div>
        </div>
      )}
      {s.scanStep > 0 && !preview && (
        <button className="btn link" onClick={() => update({ scanStep: s.scanStep - 1 })}>← Volver a la cara anterior</button>
      )}
      {pick !== null && <ColorPicker current={current[pick]} onPick={(c) => editColors(pick, c)} onClose={() => setPick(null)} />}
    </section>
  );
}

/* ---------------- 3.3 Confirmación del cubo + validación ---------------- */
function Review({ s, setS, update, say }: ScreenProps) {
  const [pick, setPick] = useState<number | null>(null);
  const v = useMemo(() => validateColors(s.colors), [s.colors]);
  const colors = s.colors;
  useEffect(() => {
    say(v.ok ? 'Este es tu cubo. Gíralo con el dedo y compáralo con el tuyo.' : 'Hay algo que no cuadra. Revisa las casillas que parpadean.');
  }, [v.ok]);
  const bad = v.errors.flatMap((e) => e.facelets);
  const fix = (i: number, c: ColorName) => setS((o) => {
    const colors = o.colors.slice(); const fixed = o.fixed.slice();
    colors[i] = c; fixed[i] = true;
    return { ...o, colors, fixed };
  });
  return (
    <section className="screen">
      <h2>{v.ok ? '¿Es este tu cubo?' : 'Vamos a revisar los colores'}</h2>
      <CubeView colors={colors} orbit pulseFacelets={bad} view="teach" className="cube-view medium" />
      <p className="small center-text">👆 Mueve el cubo con el dedo para verlo por todos lados.</p>
      {!v.ok && (
        <div className="note warn">
          {v.errors.map((e, i) => <p key={i}>{e.message}</p>)}
          <p className="small">Las casillas que parpadean son las sospechosas. Si no ves el fallo, repite las fotos.</p>
        </div>
      )}
      <p className="small center-text">Toca cualquier casilla para cambiar su color:</p>
      <Net colors={colors} pulse={bad} onTap={setPick} />
      <div className="col">
        <button className="btn huge primary" disabled={!v.ok} onClick={() => update({ phase: 'solving', current: v.faceString!, centers: centersOf(colors) as Record<Face, ColorName> })}>
          ✅ Sí, es mi cubo
        </button>
        <button className="btn big" onClick={() => say('Toca la casilla que esté mal y elige su color.', true)}>✏️ Quiero corregir un color</button>
        <button className="btn link" onClick={() => update({ phase: 'scan-intro' })}>📷 Volver a hacer las fotos</button>
      </div>
      {pick !== null && <ColorPicker current={colors[pick]} onPick={(c) => fix(pick, c)} onClose={() => setPick(null)} />}
    </section>
  );
}

/* ---------------- 3.4 Cálculo de la solución ---------------- */
function Solving({ s, update, say }: ScreenProps) {
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    say('Estoy pensando cómo resolverlo…');
    let alive = true;
    solveInWorker(s.current!).then((r) => {
      if (!alive) return;
      if (!r.ok) { setErr(r.message); return; }
      if (r.moves.length === 0) { update({ phase: 'done', plan: [], step: 0 }); return; }
      const plan = translateSolution(r.moves);
      // Doble comprobación con el motor propio antes de enseñar nada.
      if (!isSolvedStr(applyMovesStr(s.current!, plan.map((i) => i.move)))) { setErr('La solución no se ha podido comprobar.'); return; }
      update({ phase: 'hold', plan, step: 0, totalMissions: missionCount(plan) });
    });
    return () => { alive = false; };
  }, []);
  return (
    <section className="screen center">
      {!err ? (<>
        <CubeView colors={s.colors} spin view="front" className="cube-view medium" />
        <h2>Estoy pensando…</h2>
        <div className="spinner" aria-hidden />
      </>) : (<>
        <h2>Hmm, no me sale</h2>
        <div className="note warn">{err} Hay que revisar las fotos: puede que algún color se haya leído mal.</div>
        <button className="btn huge primary" onClick={() => update({ phase: 'review' })}>Revisar los colores</button>
      </>)}
    </section>
  );
}

/* ---------------- Cómo sujetar el cubo (orientación antes de girar) ---------------- */
function HoldBadge({ centers }: { centers: Record<Face, ColorName> }) {
  return (
    <div className="hold-badge" aria-label={`Delante el centro ${COLOR_ES[centers.F]}, arriba el centro ${COLOR_ES[centers.U]}`}>
      <span>Delante</span><Sticker c={centers.F} size="sm" />
      <span>Arriba</span><Sticker c={centers.U} size="sm" />
    </div>
  );
}

const holdText = (c: Record<Face, ColorName>) =>
  `Sujeta el cubo con el centro ${COLOR_ES[c.F]} mirando hacia ti y el centro ${COLOR_ES[c.U]} arriba. No lo gires entero: solo moveremos una parte cada vez.`;

function Hold({ s, update, say }: ScreenProps) {
  const colors = useMemo(() => faceStringToColors(s.current!, s.centers!), [s.current, s.centers]);
  useEffect(() => { say(holdText(s.centers!)); }, []);
  return (
    <section className="screen">
      <h2>Así se sujeta el cubo</h2>
      <CubeView colors={colors} pulseFace="F" view="teach" className="cube-view medium" />
      <div className="hold-big">
        <div><Sticker c={s.centers!.F} size="lg" /><p>Este centro <b>mirando hacia ti</b></p></div>
        <div><Sticker c={s.centers!.U} size="lg" /><p>Este centro <b>arriba</b></p></div>
      </div>
      <p className="lead">{holdText(s.centers!)} <SpeakButton onClick={() => say(holdText(s.centers!), true)} /></p>
      <button className="btn huge primary" onClick={() => update({ phase: 'teach' })}>👍 ¡Ya lo tengo así!</button>
    </section>
  );
}

/* ---------------- 3.5 / 3.6 Un movimiento por pantalla ---------------- */
function Progress({ s }: { s: Session }) {
  const ins = s.plan[s.step];
  const inMission = s.plan.filter((i) => i.mission === ins.mission);
  const pos = inMission.indexOf(ins);
  return (
    <div className="progress">
      <div className="stars" aria-label={`Misión ${ins.mission + 1} de ${s.totalMissions}`}>
        {Array.from({ length: s.totalMissions }, (_, m) => <span key={m} className={m < ins.mission ? 'star on' : m === ins.mission ? 'star now' : 'star'}>★</span>)}
      </div>
      <div className="mini-dots">{inMission.map((_, i) => <span key={i} className={i < pos ? 'on' : i === pos ? 'now' : ''} />)}</div>
    </div>
  );
}

function Teach({ s, update, say }: ScreenProps) {
  const ins: Instruction | undefined = s.plan[s.step];
  const [playKey, setPlayKey] = useState(0);
  const [paused, setPaused] = useState(false);
  const colors = useMemo(() => faceStringToColors(s.current!, s.centers!), [s.current, s.centers]);
  useEffect(() => { if (ins) say(ins.phrase); else update({ phase: 'done' }); setPaused(false); }, [s.step, ins?.id]);
  if (!ins) return null;
  return (
    <section className="screen teach">
      <Progress s={s} />
      <HoldBadge centers={s.centers!} />
      <CubeView colors={colors} demo={{ face: ins.face, dir: ins.dir, playKey, paused }} view="teach" className="cube-view big" />
      <div className="phrase">
        <MotionIcon motion={ins.motion} face={ins.face} />
        <p>{ins.phrase}</p>
        <SpeakButton onClick={() => say(ins.phrase, true)} />
      </div>
      <div className="row">
        <button className="btn big" onClick={() => { setPlayKey(playKey + 1); setPaused(false); say(ins.phrase); }}>🔁 VER OTRA VEZ</button>
        <button className="btn big" aria-label={paused ? 'Seguir la animación' : 'Pausar la animación'} onClick={() => setPaused(!paused)}>{paused ? '▶️' : '⏸️'}</button>
      </div>
      <button className="btn huge primary" onClick={() => update({ phase: 'check' })}>✅ YA LO HE HECHO</button>
      <button className="btn big help" onClick={() => update({ phase: 'help' })}>🙋 NECESITO AYUDA</button>
    </section>
  );
}

function MotionIcon({ motion, face }: { motion: Instruction['motion']; face: Face }) {
  const arrow = face === 'F' ? (motion === 'right' ? '↻' : '↺') : { up: '⬆️', down: '⬇️', left: '⬅️', right: '➡️' }[motion];
  return <span className="motion-icon" aria-hidden>{arrow}</span>;
}

/* ---------------- 3.7 Verificación y recuperación ---------------- */
function advance(s: Session): Partial<Session> {
  const ins = s.plan[s.step];
  const current = applyMovesStr(s.current!, [ins.move]);
  const step = s.step + 1;
  if (step >= s.plan.length) return { current, step, phase: 'done' };
  return { current, step, phase: 'teach' };
}

/** Inserta giros para deshacer un giro equivocado y vuelve a la instrucción pendiente. */
function withCorrection(s: Session, actualState: string, wrong: Instruction['move']): Partial<Session> {
  const ins = s.plan[s.step];
  const fix = translateSolution([invertMove(wrong)]).map((f, k) => ({
    ...f, id: `fix-${Date.now()}-${k}`, mission: ins.mission, phrase: `Para arreglarlo: ${f.phrase.charAt(0).toLowerCase()}${f.phrase.slice(1)}`,
  }));
  const plan = [...s.plan.slice(0, s.step), ...fix, ...s.plan.slice(s.step)];
  return { plan, current: actualState, phase: 'teach' };
}

function Check({ s, update, say }: ScreenProps) {
  const ins = s.plan[s.step];
  const face = checkFaceFor(ins.move);
  const expected = applyMovesStr(s.current!, [ins.move]);
  const expColors = faceStringToColors(faceSlice(expected, face), s.centers!);
  const [cam, setCam] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const refs = useMemo(() => refsFrom(s), [s.centerLab, s.colors]);
  const where = face === 'F' ? 'la cara que te mira' : 'la cara de arriba';
  useEffect(() => { say(`Mira ${where}. ¿Se ve así?`); }, []);

  function onPhoto(rgbs: RGB[]) {
    const toFace = new Map<ColorName, Face>(FACES.map((f) => [s.centers![f], f]));
    const observed = rgbs.map((x) => toFace.get(classify(rgbToLab(x), refs))).join('');
    const d = diagnose(s.current!, ins.move, observed, face);
    setCam(false);
    if (d.kind === 'ok') { say('¡Perfecto!'); update(advance(s)); }
    else if (d.kind === 'not-done') { setMsg('Parece que esa parte todavía no se ha movido. ¡Prueba otra vez!'); say('Parece que todavía no se ha movido. ¡Prueba otra vez!'); }
    else if (d.kind === 'wrong-move') { say('Se ha movido otra cosa. No pasa nada, vamos a arreglarlo.'); update(withCorrection(s, d.actualState, d.actual)); }
    else { setMsg('No he podido ver bien tu cubo. Puedes hacer otra foto o volver a mirarlo entero.'); say('No he podido verlo bien.'); }
  }

  return (
    <section className="screen">
      <h2>¿Se ve así {where}?</h2>
      {face === 'U' && <p className="lead">Inclina un poco el cubo para mirar la cara de arriba, sin girar ninguna parte.</p>}
      {!cam && <FaceGrid colors={expColors} size="lg" />}
      {cam && (<>
        <p className="lead">{face === 'F' ? 'Pon la cara que te mira delante de la cámara, con el centro de arriba hacia arriba.' : 'Pon la cara de arriba mirando a la cámara (la cara que te miraba queda abajo).'}</p>
        <Camera refs={refs} label="COMPROBAR" onCapture={onPhoto} onError={(m) => { setCam(false); setMsg(m); }} />
      </>)}
      {msg && <div className="note warn">{msg}</div>}
      {!cam && (
        <div className="col">
          <button className="btn huge primary" onClick={() => { say('¡Muy bien!'); update(advance(s)); }}>👍 ¡Sí!</button>
          <button className="btn big" onClick={() => update({ phase: 'help' })}>👎 No</button>
          <button className="btn big" onClick={() => { setMsg(null); setCam(true); }}>📷 Comprobar con la cámara</button>
          <button className="btn link" onClick={() => update({ phase: 'teach' })}>← Volver a ver el giro</button>
        </div>
      )}
    </section>
  );
}

function Help({ s, update, say }: ScreenProps) {
  const ins = s.plan[s.step];
  useEffect(() => { say('No pasa nada. ¿Qué ha pasado?'); }, []);
  const rescan = () => update({ phase: 'scan-intro', rescan: true, plan: [], step: 0 });
  return (
    <section className="screen">
      <h2>No pasa nada 💛 ¿Qué ha pasado?</h2>
      <div className="col">
        <button className="btn big" onClick={() => update({ phase: 'teach' })}>👀 Quiero ver el giro otra vez</button>
        <button className="btn big" onClick={() => update({ phase: 'teach' })}>✋ Todavía no lo he girado</button>
        <button className="btn big" onClick={() => {
          const wrong = invertMove(ins.move);
          say('Vale. Lo arreglamos girando hacia el otro lado.');
          update(withCorrection(s, applyMovesStr(s.current!, [wrong]), wrong));
        }}>↩️ Lo giré hacia el otro lado</button>
        <button className="btn big" onClick={() => update({ phase: 'hold' })}>🔄 He girado el cubo entero sin querer</button>
        <button className="btn big" onClick={rescan}>🤔 No sé qué ha pasado (mirar el cubo otra vez)</button>
      </div>
      <p className="small">Si miramos el cubo otra vez, buscaremos un nuevo camino desde cómo esté ahora. No hay que empezar de cero.</p>
    </section>
  );
}

/* ---------------- 3.8 Final ---------------- */
function Done({ s, update, say }: ScreenProps) {
  const colors = useMemo(() => (s.current && s.centers ? faceStringToColors(s.current, s.centers) : SOLVED_COLORS), [s.current, s.centers]);
  useEffect(() => { say('¡Lo has conseguido! ¡Has resuelto tu Rubik!'); }, []);
  return (
    <section className="screen center">
      <div className="confetti" aria-hidden>{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.25}s`, background: ['#e0262f', '#ffd400', '#1f6fe0', '#16a34a', '#ff8a00', '#d6249f'][i % 6] }} />)}</div>
      <h1>¡Lo has conseguido! 🎉</h1>
      <p className="lead">¡Has resuelto tu Rubik!</p>
      <CubeView colors={colors} orbit view="teach" className="cube-view medium" />
      <p className="small center-text">👆 Gíralo con el dedo para verlo entero.</p>
      <button className="btn huge primary" onClick={() => { clearSession(); update({ ...newSession(), phase: 'scan-intro' }); }}>🔀 Mezclarlo y jugar otra vez</button>
      <button className="btn big" onClick={() => { clearSession(); update({ ...newSession(), phase: 'scan-intro' }); }}>🧊 Escanear otro cubo</button>
    </section>
  );
}
