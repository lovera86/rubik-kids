import { useCallback, useEffect, useMemo, useState } from 'react';
import CubeView from './render/CubeView';
import Camera from './ui/Camera';
import { ColorPicker, FaceGrid, Net, Palette, SpeakButton, Sticker } from './ui/widgets';
import { COLORS, COLOR_ES, ColorName, Neutral, centersOf, faceStringToColors } from './core/colors';
import { FACES, Face } from './core/geometry';
import { SOLVED, applyMovesStr, invertMove, isSolvedStr } from './core/moves';
import { validateColors } from './core/validator';
import { Instruction, missionCount, translateSolution } from './core/translator';
import { checkFaceFor, diagnose, faceSlice } from './core/recovery';
import { Lab, RGB, applyNeutral, classify, rgbToLab } from './vision/color';
import { assembleCube, centerRefs, isSameFace, previewFaces } from './vision/videoScan';
import { SCAN_STEPS, Session, baseTurnsFor, clearSession, loadNeutral, loadSession, newSession, saveNeutral, saveSession } from './ui/session';
import { AudioSettings, loadAudio, saveAudio, spanishVoices, speak, stopSpeaking, testVoice } from './ui/speech';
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

export default function App() {
  const [s, setS] = useState<Session>(() => newSession());
  const [saved] = useState(() => loadSession());
  const [audio, setAudio] = useState<AudioSettings>(loadAudio);
  const [showSettings, setShowSettings] = useState(false);
  const [voiceInfo, setVoiceInfo] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => spanishVoices());
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const upd = () => setVoices(spanishVoices());
    speechSynthesis.addEventListener?.('voiceschanged', upd);
    return () => speechSynthesis.removeEventListener?.('voiceschanged', upd);
  }, []);
  useEffect(() => { if (showSettings) setVoices(spanishVoices()); }, [showSettings]);
  const [neutral, setNeutralState] = useState<Neutral>(() => { const n = loadNeutral(); applyNeutral(n); return n; });
  const setNeutral = (n: Neutral) => { applyNeutral(n); saveNeutral(n); setNeutralState(n); };
  useEffect(() => { document.documentElement.dataset.neutral = neutral; }, [neutral]);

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
          <button className="btn" onClick={() => { if (!audio.enabled) setAudio({ ...audio, enabled: true }); setVoiceInfo(testVoice(audio)); }}>🔊 Probar la voz</button>
          {voices.length > 0 && (
            <label>Voz
              <select value={audio.voiceURI ?? ''} onChange={(e) => { const a = { ...audio, voiceURI: e.target.value || undefined }; setAudio(a); setVoiceInfo(testVoice(a)); }}>
                <option value="">Automática (la más natural)</option>
                {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}
              </select>
            </label>
          )}
          <label>Tono de la voz
            <input type="range" min={0.8} max={1.5} step={0.05} value={audio.pitch ?? 1.1} onChange={(e) => setAudio({ ...audio, pitch: Number(e.target.value) })}
              onPointerUp={(e) => setVoiceInfo(testVoice({ ...audio, pitch: Number(e.currentTarget.value) }))} />
          </label>
          {voiceInfo && <p className="small">{voiceInfo} Si no se oye: sube el volumen multimedia del móvil y revisa el modo silencio.</p>}
          <div className="row">
            <button className={`btn ${neutral === 'white' ? 'chosen' : ''}`} onClick={() => setNeutral('white')}>⬜ Cubo con blanco</button>
            <button className={`btn ${neutral === 'black' ? 'chosen' : ''}`} onClick={() => setNeutral('black')}>⬛ Cubo con negro</button>
          </div>
          <p className="small">El vídeo de la cámara se analiza en este dispositivo y no se graba, no se guarda ni se envía. Solo se guarda el progreso aquí, sin cuenta.</p>
          <button className="btn" onClick={() => { clearSession(); setS(newSession()); setShowSettings(false); }}>Empezar de cero</button>
        </div>
      )}
      <main>
        <Screen key={neutral} s={s} setS={setS} update={update} say={say} saved={saved} neutral={neutral} setNeutral={setNeutral} />
      </main>
    </div>
  );
}

interface ScreenProps {
  s: Session; setS: React.Dispatch<React.SetStateAction<Session>>; update: (p: Partial<Session>) => void;
  say: (t: string, force?: boolean) => void; saved: Session | null;
  neutral: Neutral; setNeutral: (n: Neutral) => void;
}

function Screen(p: ScreenProps) {
  switch (p.s.phase) {
    case 'welcome': return <Welcome {...p} />;
    case 'scan-intro': return <ScanIntro {...p} />;
    case 'scan': return p.s.mode === 'manual' ? <Scan {...p} /> : <VideoScan {...p} />;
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

/* ---------------- Permiso de cámara explicado + color del cubo ---------------- */
function ScanIntro({ s, update, say, neutral, setNeutral }: ScreenProps) {
  const text = 'Primero voy a mirar tu cubo. Gira el cubo despacio delante de la cámara y yo veré sus 6 caras.';
  useEffect(() => { say(text); }, []);
  const start = (mode: 'video' | 'manual') =>
    update({ mode, phase: 'scan', scanStep: 0, colors: Array(54).fill(null), raw: Array(54).fill(null), fixed: Array(54).fill(false), centerLab: null, scanNote: null });
  return (
    <section className="screen center">
      <h2>{s.rescan ? 'Vamos a mirar tu cubo otra vez' : 'Vamos a mirar tu cubo'}</h2>
      <p className="lead">{text}</p>
      <div className="neutral-pick">
        <p className="small">Tu cubo tiene, además de amarillo, rojo, naranja, azul y verde…</p>
        <div className="row">
          <button className={`btn big ${neutral === 'white' ? 'chosen' : ''}`} aria-pressed={neutral === 'white'} onClick={() => setNeutral('white')}>⬜ Blanco</button>
          <button className={`btn big ${neutral === 'black' ? 'chosen' : ''}`} aria-pressed={neutral === 'black'} onClick={() => setNeutral('black')}>⬛ Negro</button>
        </div>
      </div>
      <div className="note">🎥 Usaremos la cámara solo para ver los colores. El vídeo se mira aquí y <b>no se graba, no se guarda ni se envía</b>.</div>
      <button className="btn huge primary" onClick={() => start('video')}>🎥 Usar la cámara</button>
      <button className="btn big" onClick={() => start('manual')}>🖍️ Pintar los colores a mano</button>
    </section>
  );
}

/* ---------------- 3.2 Escaneo por vídeo: caras en cualquier orden y giro ---------------- */
function VideoScan({ update, say }: ScreenProps) {
  const [caps, setCaps] = useState<RGB[][]>([]);
  const [camError, setCamError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fixes, setFixes] = useState<(ColorName | null)[][]>([]);
  const [pick, setPick] = useState<[number, number] | null>(null);
  const intro = 'Enseña una cara a la cámara y quédate quieto hasta que se llene la barra verde. Luego otra. Da igual el orden.';
  useEffect(() => { say(intro); }, []);

  function onStable(rgbs: RGB[]) {
    if (busy) return;
    if (caps.some((c) => isSameFace(c, rgbs))) {
      setMsg('Esa cara ya la tengo. ¡Sigue girando!');
      return;
    }
    const next = [...caps, rgbs];
    setCaps(next); setFixes([...fixes, Array(9).fill(null)]); setMsg(null);
    const nextFixes = [...fixes, Array(9).fill(null)];
    const dudosas = previewFaces(next, nextFixes).doubt[next.length - 1].filter(Boolean).length;
    const aviso = dudosas ? ` Hay ${dudosas === 1 ? 'una casilla' : `${dudosas} casillas`} con interrogación: tócala y elige su color.` : '';
    say((next.length < 6 ? `¡Bien, llevamos ${next.length}!` : '¡Ya tengo las seis!') + aviso);
  }

  function finish() {
    setBusy(true);
    setTimeout(() => {
      const r = assembleCube(caps, fixes);
      update({
        phase: 'review', colors: r.colors, raw: r.raw, centerLab: r.centerLab, fixed: r.fixed,
        scanNote: r.valid ? (r.ambiguous ? 'Compara bien el dibujo con tu cubo antes de seguir.' : null) : 'No he podido leer bien todos los colores.',
      });
    }, 50);
  }

  const prev = previewFaces(caps, fixes);
  const thumbs = prev.colors;
  const nDoubt = prev.doubt.flat().filter(Boolean).length;
  const extra = COLORS.filter((c) => prev.counts[c] > 9);
  const missing = caps.length === 6 ? COLORS.filter((c) => prev.counts[c] < 9) : [];
  const check = useMemo(() => (caps.length === 6 ? assembleCube(caps, fixes) : null), [caps, fixes]);
  const problems: string[] = [];
  if (nDoubt) problems.push(`${nDoubt === 1 ? 'Hay 1 casilla dudosa' : `Hay ${nDoubt} casillas dudosas`} (con ?). Tócalas y elige el color que ves en el cubo.`);
  if (extra.length) problems.push(`Sobran casillas de color ${extra.map((c) => `${COLOR_ES[c]} (${prev.counts[c]})`).join(', ')}: debe haber 9 de cada color.`);
  if (missing.length) problems.push(`Faltan casillas de color ${missing.map((c) => `${COLOR_ES[c]} (${prev.counts[c]})`).join(', ')}.`);
  if (check && !check.valid && !extra.length && !missing.length) problems.push('Los colores no forman un cubo posible: alguna casilla está mal. Revisa las caras.');
  const fixCell = (f: number, k: number, c: ColorName) => setFixes(fixes.map((row, i) => (i === f ? row.map((x, j) => (j === k ? c : x)) : row)));
  const remove = (i: number) => { setCaps(caps.filter((_, k) => k !== i)); setFixes(fixes.filter((_, k) => k !== i)); };
  return (
    <section className="screen">
      <div className="steps-dots" aria-label={`${caps.length} caras de 6`}>
        {Array.from({ length: 6 }, (_, i) => <span key={i} className={`dot ${i < caps.length ? 'done' : i === caps.length ? 'now' : ''}`}>{i < caps.length ? '✓' : i + 1}</span>)}
      </div>
      <div className="scan-top">
        <CubeView colors={SOLVED_COLORS} spin view="front" className="cube-view small" />
        <div className="say">
          <p className="lead">{intro}</p>
          <SpeakButton onClick={() => say(intro, true)} />
        </div>
      </div>
      {!camError && <Camera refs={centerRefs(caps, fixes)} onStable={onStable} onError={setCamError} active={!busy && pick === null && caps.length < 6} />}
      {camError && (
        <div className="note warn">
          {camError}
          <button className="btn big primary" onClick={() => update({ mode: 'manual', scanStep: 0 })}>🖍️ Pintar a mano</button>
        </div>
      )}
      {msg && <div className="note warn">{msg}</div>}
      {caps.length > 0 && (
        <>
          <p className="hint">¿Algún color está mal? <b>Tócalo para cambiarlo.</b> Con ✕ quitas una cara entera.</p>
          <div className="thumbs">
            {thumbs.map((t, i) => (
              <div key={i} className="thumb">
                <FaceGrid colors={t} size="md" doubt={prev.doubt[i]} onTap={(k) => setPick([i, k])} />
                <button className="icon-btn tiny" aria-label={`Quitar la cara ${i + 1}`} onClick={() => remove(i)}>✕</button>
              </div>
            ))}
          </div>
        </>
      )}
      {problems.length > 0 && <div className="note warn">{problems.map((p, i) => <p key={i}>⚠️ {p}</p>)}</div>}
      {caps.length === 6 && problems.length === 0 && <div className="note ok">✅ Las 6 caras encajan: 9 casillas de cada color y un cubo posible.</div>}
      {caps.length === 6 && (
        <button className={`btn big ${problems.length ? '' : 'primary'}`} disabled={busy} onClick={finish}>
          {problems.length ? 'Seguir igualmente' : '✅ Están bien, ¡seguimos!'}
        </button>
      )}
      {pick && <ColorPicker current={thumbs[pick[0]][pick[1]]} onPick={(c) => fixCell(pick[0], pick[1], c)} onClose={() => setPick(null)} />}
      <button className="btn link" onClick={() => update({ mode: 'manual', scanStep: 0 })}>🖍️ Prefiero pintar los colores a mano</button>
    </section>
  );
}

/* ---------------- Escaneo a mano (sin cámara), guiado cara a cara ---------------- */
function Scan({ s, setS, update, say }: ScreenProps) {
  const base = SCAN_STEPS[s.scanStep];
  const step = { ...base, say: base.say.replace(/(mirando )?(hacia|a) la cámara/g, (_m, g) => `${g ?? ''}hacia ti`) };
  const [manual, setManual] = useState<(ColorName | null)[]>(Array(9).fill(null));
  const [brush, setBrush] = useState<ColorName | null>(null);
  const [pick, setPick] = useState<number | null>(null);

  useEffect(() => { setManual(Array(9).fill(null)); say(step.say); }, [s.scanStep]);

  const faceIdx = FACES.indexOf(step.face) * 9;
  const repeatedCenter = (c: ColorName | null) =>
    !!c && SCAN_STEPS.slice(0, s.scanStep).some((st) => s.colors[FACES.indexOf(st.face) * 9 + 4] === c);

  function accept(colors: (ColorName | null)[]) {
    setS((o) => {
      const next = { ...o, colors: o.colors.slice(), fixed: o.fixed.slice() };
      for (let k = 0; k < 9; k++) { next.colors[faceIdx + k] = colors[k]; next.fixed[faceIdx + k] = true; }
      if (o.scanStep < 5) return { ...next, scanStep: o.scanStep + 1 };
      return { ...next, phase: 'review', scanNote: null };
    });
  }

  const shown = s.colors.map((c, i) => (Math.floor(i / 9) === FACES.indexOf(step.face) ? null : c));
  const editColors = (i: number, c: ColorName) => setManual(manual.map((x, k) => (k === i ? c : x)));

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
          {s.scanStep > 0 && <p className="small">La cara que brilla en el dibujo es la que tiene que mirar hacia ti.</p>}
        </div>
      </div>
      <div className="preview">
        <p className="lead">Elige un color y toca las casillas para pintarlas como tu cubo.</p>
        <Palette value={brush} onPick={setBrush} />
        <FaceGrid colors={manual} onTap={(i) => (!brush ? setPick(i) : editColors(i, brush))} />
        {repeatedCenter(manual[4]) && (
          <div className="note warn">El centro {COLOR_ES[manual[4]!]} ya salió en otra cara. ¿Seguro que has girado el cubo como en el dibujo?</div>
        )}
        <button className="btn big primary" disabled={manual.some((c) => !c)} onClick={() => accept(manual)}>
          {s.scanStep < 5 ? '¡Está bien! Siguiente' : '¡Está bien! Terminar'}
        </button>
      </div>
      {s.scanStep > 0 && <button className="btn link" onClick={() => update({ scanStep: s.scanStep - 1 })}>← Volver a la cara anterior</button>}
      {pick !== null && <ColorPicker current={manual[pick]} onPick={(c) => editColors(pick, c)} onClose={() => setPick(null)} />}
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
      {s.scanNote && v.ok && <div className="note">{s.scanNote}</div>}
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
  const where = face === 'F' ? 'la cara delantera' : 'la cara de arriba';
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
        <p className="lead">{face === 'F' ? 'Pon la cara delantera mirando a la cámara, con la cara de arriba hacia arriba.' : 'Pon la cara de arriba mirando a la cámara (la cara delantera queda abajo).'}</p>
        <Camera refs={refs} onStable={onPhoto} onError={(m) => { setCam(false); setMsg(m); }} />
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
