import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CubeView from './render/CubeView';
import PlayCube, { PlayCubeHandle } from './render/PlayCube';
import Camera from './ui/Camera';
import Timer from './ui/Timer';
import Learn from './ui/Learn';
import { Icon, IconDefs, Rocket, Star } from './ui/icons';
import { ColorPicker, FaceGrid, Net, Palette, SpeakButton, Sticker } from './ui/widgets';
import { COLORS, COLOR_ES, ColorName, Neutral, centersOf, faceStringToColors } from './core/colors';
import { FACES, Face } from './core/geometry';
import { SOLVED, applyMovesStr, invertMove, isSolvedStr } from './core/moves';
import { validateColors } from './core/validator';
import { Instruction, missionCount, translateSolution } from './core/translator';
import { checkFaceFor, diagnose, faceSlice } from './core/recovery';
import { Lab, RGB, applyNeutral, classify, rgbToLab } from './vision/color';
import { assembleCube, centerRefs, isSameFace, previewFaces } from './vision/videoScan';
import { LEARNED_AFTER, Level, Phase, SCAN_STEPS, Session, baseTurnsFor, bumpLearned, clearSession, loadLearned, loadLevel, resetLearned, loadNeutral, loadSession, newSession, saveLevel, saveNeutral, saveSession } from './ui/session';
import { AudioSettings, loadAudio, saveAudio, speak, stopSpeaking, testVoice } from './ui/speech';
import { solveInWorker, warmUpSolver } from './ui/solverClient';
import { LEGEND_PHRASE, LETTER_NAME, learnPhrase, letterOrigin, notation, notationName } from './core/notation';
import { checkPhrase, holdText, manualScanSay, videoCountPhrase } from './ui/phrases';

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
  const [saved, setSaved] = useState(() => loadSession());
  const [audio, setAudio] = useState<AudioSettings>(loadAudio);
  const [showSettings, setShowSettings] = useState(false);
  const [voiceInfo, setVoiceInfo] = useState<string | null>(null);
  const [neutral, setNeutralState] = useState<Neutral>(() => { const n = loadNeutral(); applyNeutral(n); return n; });
  const setNeutral = (n: Neutral) => { applyNeutral(n); saveNeutral(n); setNeutralState(n); };
  useEffect(() => { document.documentElement.dataset.neutral = neutral; }, [neutral]);
  const [level, setLevelState] = useState<Level>(loadLevel);
  const setLevel = (l: Level) => { saveLevel(l); setLevelState(l); };

  useEffect(() => { warmUpSolver(); }, []);
  useEffect(() => { if (!['welcome', 'learn', 'timer'].includes(s.phase)) saveSession(s); }, [s]); // aprender y cronómetro no pisan la partida guardada
  useEffect(() => saveAudio(audio), [audio]);

  const say = useCallback((t: string, force = false) => speak(t, audio, force), [audio]);
  const update = (p: Partial<Session>) => setS((o) => ({ ...o, ...p }));
  /** Navegación de la barra de arriba. Al ir al inicio la partida queda guardada ("Seguir donde lo dejé"). */
  const go = (phase: Phase) => {
    stopSpeaking(); setShowSettings(false);
    if (phase === 'welcome') { setSaved(loadSession()); setS((o) => ({ ...o, phase: 'welcome' })); return; }
    update({ phase });
  };
  const back = () => {
    if (showSettings) { setShowSettings(false); return; }
    if (s.phase === 'scan' && s.mode === 'manual' && s.scanStep > 0) { stopSpeaking(); update({ scanStep: s.scanStep - 1 }); return; }
    go(BACK[s.phase]);
  };

  return (
    <div className="app">
      <IconDefs />
      <header className="top">
        {s.phase === 'welcome' && !showSettings
          ? <div className="brand"><span className="logo"><Icon name="cube" /></span> Rubik Kids</div>
          : (
            <div className="nav-actions">
              <button className="icon-btn" aria-label="Atrás" onClick={back}><Icon name="back" /></button>
              <button className="icon-btn" aria-label="Ir al inicio" onClick={() => go('welcome')}><Icon name="home" /></button>
            </div>
          )}
        <div className="top-actions">
          <button className="icon-btn" aria-label={audio.enabled ? 'Quitar la voz' : 'Poner la voz'}
            onClick={() => { if (audio.enabled) stopSpeaking(); setAudio({ ...audio, enabled: !audio.enabled }); }}>
            {audio.enabled ? <Icon name="sound" /> : <Icon name="mute" />}
          </button>
          <button className="icon-btn" aria-label="Ajustes para adultos" onClick={() => { stopSpeaking(); setShowSettings(!showSettings); }}><Icon name="gear" /></button>
        </div>
      </header>
      <main>
        {showSettings ? (
          <section className="screen settings-screen">
            <h2><Icon name="gear" /> Ajustes</h2>
            <div className="settings-group">
              <h3><Icon name="sound" /> Sonido</h3>
              <div className="row">
                <button className={`btn ${audio.enabled ? 'chosen' : ''}`} onClick={() => setAudio({ ...audio, enabled: true })}><Icon name="sound" /> Voz activada</button>
                <button className={`btn ${!audio.enabled ? 'chosen' : ''}`} onClick={() => { stopSpeaking(); setAudio({ ...audio, enabled: false }); }}><Icon name="mute" /> Sin voz</button>
              </div>
              <label>Volumen
                <input type="range" min={0} max={1} step={0.1} value={audio.volume} onChange={(e) => setAudio({ ...audio, volume: Number(e.target.value) })} />
              </label>
              <button className="btn" onClick={() => { if (!audio.enabled) setAudio({ ...audio, enabled: true }); setVoiceInfo(testVoice(audio)); }}><Icon name="play" /> Probar la voz</button>
              {voiceInfo && <p className="small">{voiceInfo} Si no se oye: sube el volumen multimedia del móvil y revisa el modo silencio.</p>}
            </div>
            <div className="settings-group">
              <h3><Icon name="cube" /> Mi cubo</h3>
              <p className="small">Además de amarillo, rojo, naranja, azul y verde, mi cubo tiene…</p>
              <div className="row">
                <button className={`btn ${neutral === 'white' ? 'chosen' : ''}`} onClick={() => setNeutral('white')}><span className="swatch-dot white" /> Blanco</button>
                <button className={`btn ${neutral === 'black' ? 'chosen' : ''}`} onClick={() => setNeutral('black')}><span className="swatch-dot black" /> Negro</button>
              </div>
            </div>
            <div className="settings-group about">
              <p className="small"><Icon name="lock" /> El vídeo de la cámara se analiza en este dispositivo: no se graba, no se guarda ni se envía. El progreso se guarda solo aquí, sin cuenta.</p>
              <p className="small"><Icon name="mic" /> Voz de IA generada con Piper (voz «sharvard», datos de la Universidad de Edimburgo, licencia CC BY 3.0).</p>
            </div>
            <button className="btn big primary" onClick={() => go('welcome')}><Icon name="home" /> Volver al inicio</button>
          </section>
        ) : <Screen key={neutral} s={s} setS={setS} update={update} say={say} saved={saved} neutral={neutral} setNeutral={setNeutral} level={level} setLevel={setLevel} />}
      </main>
    </div>
  );
}

/** Pantalla a la que lleva el botón ⬅️ desde cada una. */
const BACK: Record<Phase, Phase> = {
  welcome: 'welcome', 'scan-intro': 'welcome', scan: 'scan-intro', review: 'scan-intro', solving: 'review',
  hold: 'review', teach: 'hold', check: 'teach', help: 'teach', done: 'welcome', learn: 'welcome', timer: 'welcome',
};

interface ScreenProps {
  s: Session; setS: React.Dispatch<React.SetStateAction<Session>>; update: (p: Partial<Session>) => void;
  say: (t: string, force?: boolean) => void; saved: Session | null;
  neutral: Neutral; setNeutral: (n: Neutral) => void;
  level: Level; setLevel: (l: Level) => void;
}

function Screen(p: ScreenProps) {
  switch (p.s.phase) {
    case 'welcome': return <Welcome {...p} />;
    case 'learn': return <Learn say={p.say} onBack={() => p.update({ phase: 'welcome' })} />;
    case 'timer': return <Timer say={p.say} onBack={() => p.update({ phase: 'welcome' })} />;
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
function LevelPick({ level, setLevel }: { level: Level; setLevel: (l: Level) => void }) {
  return (
    <div className="level-pick">
      <span className="level-label">Nivel</span>
      <div className="level-seg" role="radiogroup" aria-label="Nivel">
        {([1, 2, 3, 4] as Level[]).map((l) => (
          <button key={l} role="radio" aria-checked={level === l} aria-label={`Nivel ${l}`}
            className={`seg ${level === l ? 'on' : ''}`} onClick={() => setLevel(l)}>{l}</button>
        ))}
      </div>
      <p className="small">{{
        1: 'Después de cada giro comprobamos juntos si el cubo se ve bien.',
        2: 'Sin comprobar: al decir "Ya lo he hecho" pasamos directamente al siguiente giro.',
        3: 'Aprende el nombre de cada giro (R, U, F…). Cuando ya te lo sabes, el dibujo se esconde y queda como pista.',
        4: 'Cronómetro: resuélvelo tú solo y mira cuánto tardas. Se guardan todos tus tiempos.',
      }[level]}</p>
    </div>
  );
}

function Welcome({ update, say, saved, setS, level, setLevel }: ScreenProps) {
  const canResume = saved && ['hold', 'teach', 'check', 'help', 'review', 'scan'].includes(saved.phase);
  useEffect(() => { say('¡Vamos a resolver tu cubo!'); }, []);
  const cube = useRef<PlayCubeHandle>(null);
  const [touched, setTouched] = useState(false);
  const [party, setParty] = useState(0);
  return (
    <section className="screen center welcome">
      <div className="space-deco" aria-hidden>
        <div className="planet"><div className="planet-ring" /></div>
        <div className="orbit"><Rocket className="rocket" /></div>
      </div>
      <PlayCube ref={cube} className="cube-view hero play" onInteract={() => setTouched(true)}
        onSolved={() => { setParty((n) => n + 1); say('¡Lo has conseguido! ¡Has resuelto tu Rubik!', true); }} />
      <div className="play-bar">
        <button className="btn small" onClick={() => { setTouched(true); cube.current?.scramble(); }}><Icon name="shuffle" /> Mezclar</button>
        <span className="play-hint">{touched ? '' : 'Arrastra una cara para girarla'}</span>
        <button className="btn small" onClick={() => cube.current?.reset()}><Icon name="replay" /> Ordenar</button>
      </div>
      {party > 0 && (
        <div key={party} className="confetti" aria-hidden>{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.15}s`, background: ['#e0262f', '#ffd400', '#1f6fe0', '#16a34a', '#ff8a00', '#d6249f'][i % 6] }} />)}</div>
      )}
      <h1>¡Vamos a resolver tu cubo!</h1>
      <button className="btn huge primary" onClick={() => update({ ...newSession(), phase: level === 4 ? 'timer' : 'scan-intro' })}>{level === 4 ? <><Icon name="timer" /> CRONÓMETRO</> : 'EMPEZAR'}</button>
      <LevelPick level={level} setLevel={setLevel} />
      <button className="btn big learn-btn" onClick={() => update({ phase: 'learn' })}><Icon name="book" /> ¿Cómo funciona el cubo?</button>
      {canResume && (
        <button className="btn big" onClick={() => setS({ ...saved!, phase: saved!.phase === 'check' || saved!.phase === 'help' ? 'teach' : saved!.phase })}>
          <Icon name="play" /> Seguir donde lo dejé
        </button>
      )}
    </section>
  );
}

/* ---------------- Permiso de cámara explicado + color del cubo ---------------- */
function ScanIntro({ s, update, say, neutral, setNeutral }: ScreenProps) {
  const text = 'Primero voy a mirar tu cubo. Enséñale a la cámara sus 6 caras, una a una.';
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
          <button className={`btn big ${neutral === 'white' ? 'chosen' : ''}`} aria-pressed={neutral === 'white'} onClick={() => setNeutral('white')}><span className="swatch-dot white" /> Blanco</button>
          <button className={`btn big ${neutral === 'black' ? 'chosen' : ''}`} aria-pressed={neutral === 'black'} onClick={() => setNeutral('black')}><span className="swatch-dot black" /> Negro</button>
        </div>
      </div>
      <div className="note"><Icon name="camera" /> Usaremos la cámara solo para ver los colores. El vídeo se mira aquí y <b>no se graba, no se guarda ni se envía</b>.</div>
      <button className="btn huge primary" onClick={() => start('video')}><Icon name="camera" /> Usar la cámara</button>
      <button className="btn big" onClick={() => start('manual')}><Icon name="pencil" /> Pintar los colores a mano</button>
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
    say(videoCountPhrase(next.length, dudosas));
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
          <button className="btn big primary" onClick={() => update({ mode: 'manual', scanStep: 0 })}><Icon name="pencil" /> Pintar a mano</button>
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
                <button className="icon-btn tiny" aria-label={`Quitar la cara ${i + 1}`} onClick={() => remove(i)}><Icon name="close" /></button>
              </div>
            ))}
          </div>
        </>
      )}
      {problems.length > 0 && <div className="note warn">{problems.map((p, i) => <p key={i}><Icon name="warning" /> {p}</p>)}</div>}
      {caps.length === 6 && problems.length === 0 && <div className="note ok"><Icon name="check" /> Las 6 caras encajan: 9 casillas de cada color y un cubo posible.</div>}
      {caps.length === 6 && (
        <button className={`btn big ${problems.length ? '' : 'primary'}`} disabled={busy} onClick={finish}>
          {problems.length ? 'Seguir igualmente' : <><Icon name="check" /> Están bien, ¡seguimos!</>}
        </button>
      )}
      {pick && <ColorPicker current={thumbs[pick[0]][pick[1]]} onPick={(c) => fixCell(pick[0], pick[1], c)} onClose={() => setPick(null)} />}
      <button className="btn link" onClick={() => update({ mode: 'manual', scanStep: 0 })}><Icon name="pencil" /> Prefiero pintar los colores a mano</button>
    </section>
  );
}

/* ---------------- Escaneo a mano (sin cámara), guiado cara a cara ---------------- */
function Scan({ s, setS, update, say }: ScreenProps) {
  const base = SCAN_STEPS[s.scanStep];
  const step = { ...base, say: manualScanSay(s.scanStep) };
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
      <p className="small center-text"><Icon name="touch" /> Mueve el cubo con el dedo para verlo por todos lados.</p>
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
          <Icon name="check" /> Sí, es mi cubo
        </button>
        <button className="btn big" onClick={() => say('Toca la casilla que esté mal y elige su color.', true)}><Icon name="pencil" /> Quiero corregir un color</button>
        <button className="btn link" onClick={() => update({ phase: 'scan-intro' })}><Icon name="camera" /> Volver a mirar el cubo</button>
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
      <button className="btn huge primary" onClick={() => update({ phase: 'teach' })}><Icon name="thumbUp" /> ¡Ya lo tengo así!</button>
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
        {Array.from({ length: s.totalMissions }, (_, m) => <span key={m} className={m < ins.mission ? 'star on' : m === ins.mission ? 'star now' : 'star'}><Star /></span>)}
      </div>
      <div className="mini-dots">{inMission.map((_, i) => <span key={i} className={i < pos ? 'on' : i === pos ? 'now' : ''} />)}</div>
    </div>
  );
}

function Teach({ s, update, say, level }: ScreenProps) {
  const ins: Instruction | undefined = s.plan[s.step];
  const [playKey, setPlayKey] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hint, setHint] = useState(false);
  const [legend, setLegend] = useState(false);
  const colors = useMemo(() => faceStringToColors(s.current!, s.centers!), [s.current, s.centers]);
  // Nivel 3: ¿ya se sabe este giro? Entonces se esconde la animación (queda como pista).
  const token = ins ? notation(ins.face, ins.dir) : '';
  const known = level === 3 && (loadLearned()[token] ?? 0) >= LEARNED_AFTER;
  const showAnim = !known || hint;
  const phrase = !ins ? '' : level === 3 ? learnPhrase(ins.face, ins.dir, ins.repeatOfPrevious, showAnim) : ins.phrase;
  useEffect(() => {
    if (!ins) { update({ phase: 'done' }); return; }
    setPaused(false); setHint(false);
    const k = level === 3 && (loadLearned()[notation(ins.face, ins.dir)] ?? 0) >= LEARNED_AFTER;
    say(level === 3 ? learnPhrase(ins.face, ins.dir, ins.repeatOfPrevious, !k) : ins.phrase);
  }, [s.step, ins?.id]);
  useEffect(() => {
    // La primera vez en el nivel 3 se enseña la tarjeta de las letras.
    if (level === 3 && !localStorage.getItem('rubik-kids-legend-seen')) { localStorage.setItem('rubik-kids-legend-seen', '1'); openLegend(); }
  }, []);
  if (!ins) return null;
  function openLegend() { setLegend(true); say(LEGEND_PHRASE, true); }
  function done() {
    if (level === 3 && !hint) bumpLearned(token);
    update(level === 1 ? { phase: 'check' } : advance(s));
  }
  return (
    <section className="screen teach">
      <Progress s={s} />
      <HoldBadge centers={s.centers!} />
      {level === 3 && (
        <div className="move-card" aria-label={`Giro ${token}: ${notationName(ins.face, ins.dir)}`}>
          <span className="move-letter">{token}</span>
          <span className="move-name">{notationName(ins.face, ins.dir)}{ins.repeatOfPrevious ? ' · ¡otra vez!' : ''}</span>
          <button className="btn small" onClick={openLegend}><Icon name="letters" /> Las letras</button>
        </div>
      )}
      {showAnim
        ? <CubeView colors={colors} demo={{ face: ins.face, dir: ins.dir, playKey, paused }} view="teach" className="cube-view big" />
        : <CubeView colors={colors} view="teach" className="cube-view big" />}
      {showAnim ? (
        <>
          <div className="phrase">
            <MotionIcon motion={ins.motion} face={ins.face} />
            <p>{level === 3 ? phrase.replace(/^(¡Otra vez igual! )?\S+( prima)?\. /, '$1') : phrase}</p>
            <SpeakButton onClick={() => say(phrase, true)} />
          </div>
          <div className="row">
            <button className="btn big" onClick={() => { setPlayKey(playKey + 1); setPaused(false); say(phrase); }}><Icon name="replay" /> VER OTRA VEZ</button>
            <button className="btn big" aria-label={paused ? 'Seguir la animación' : 'Pausar la animación'} onClick={() => setPaused(!paused)}>{paused ? <Icon name="play" /> : <Icon name="pause" />}</button>
          </div>
        </>
      ) : (
        <div className="phrase">
          <p>¡Este ya te lo sabes! Haz el giro <b>{token}</b>.</p>
          <button className="btn big" onClick={() => { setHint(true); setPlayKey(playKey + 1); say(learnPhrase(ins.face, ins.dir, ins.repeatOfPrevious, true)); }}><Icon name="eye" /> Pista</button>
        </div>
      )}
      <button className="btn huge primary" onClick={done}><Icon name="check" /> YA LO HE HECHO</button>
      <button className="btn big help" onClick={() => update({ phase: 'help' })}><Icon name="help" /> NECESITO AYUDA</button>
      {legend && <LettersCard onClose={() => setLegend(false)} />}
    </section>
  );
}

function LettersCard({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal" role="dialog" aria-label="Las letras de los giros" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3>Las letras de los giros</h3>
        <div className="letters">
          {(['R', 'L', 'U', 'D', 'F', 'B'] as Face[]).map((f) => (
            <div key={f} className="letter-row"><b>{f}</b><span>{LETTER_NAME[f]}</span><small>({letterOrigin(f)})</small></div>
          ))}
        </div>
        <p>Si la letra lleva una rayita (<b>R′</b>), se llama <b>prima</b> y se gira <b>hacia el otro lado</b>.</p>
        <p className="small">Las letras vienen del inglés y las usan los que resuelven el cubo en todo el mundo.</p>
        <button className="btn big primary" onClick={onClose}>¡Entendido!</button>
        <button className="btn link" onClick={() => { if (confirm('¿Volver a enseñar todas las letras desde el principio? Las animaciones volverán a salir en todos los giros.')) { resetLearned(); onClose(); } }}>Volver a enseñar todas las letras</button>
      </div>
    </div>
  );
}

function MotionIcon({ motion, face }: { motion: Instruction['motion']; face: Face }) {
  const name = face === 'F' ? (motion === 'right' ? 'rotateCw' : 'rotateCcw') : ({ up: 'up', down: 'down', left: 'back', right: 'forward' } as const)[motion];
  return <span className="motion-icon" aria-hidden><Icon name={name} /></span>;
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
  useEffect(() => { say(checkPhrase(face)); }, []);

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
          <button className="btn huge primary" onClick={() => { say('¡Muy bien!'); update(advance(s)); }}><Icon name="thumbUp" /> ¡Sí!</button>
          <button className="btn big" onClick={() => update({ phase: 'help' })}><Icon name="thumbDown" /> No</button>
          <button className="btn big" onClick={() => { setMsg(null); setCam(true); }}><Icon name="camera" /> Comprobar con la cámara</button>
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
      <h2>No pasa nada <Icon name="heart" /> ¿Qué ha pasado?</h2>
      <div className="col">
        <button className="btn big" onClick={() => update({ phase: 'teach' })}><Icon name="eye" /> Quiero ver el giro otra vez</button>
        <button className="btn big" onClick={() => update({ phase: 'teach' })}><Icon name="hand" /> Todavía no lo he girado</button>
        <button className="btn big" onClick={() => {
          const wrong = invertMove(ins.move);
          say('Vale. Lo arreglamos girando hacia el otro lado.');
          update(withCorrection(s, applyMovesStr(s.current!, [wrong]), wrong));
        }}><Icon name="undo" /> Lo giré hacia el otro lado</button>
        <button className="btn big" onClick={() => update({ phase: 'hold' })}><Icon name="rotateCw" /> He girado el cubo entero sin querer</button>
        <button className="btn big" onClick={rescan}><Icon name="question" /> No sé qué ha pasado (mirar el cubo otra vez)</button>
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
      <h1>¡Lo has conseguido!</h1>
      <p className="lead">¡Has resuelto tu Rubik!</p>
      <CubeView colors={colors} orbit view="teach" className="cube-view medium" />
      <p className="small center-text"><Icon name="touch" /> Gíralo con el dedo para verlo entero.</p>
      <button className="btn huge primary" onClick={() => { clearSession(); update({ ...newSession(), phase: 'scan-intro' }); }}><Icon name="shuffle" /> Mezclarlo y jugar otra vez</button>
      <button className="btn big" onClick={() => { clearSession(); update({ ...newSession(), phase: 'scan-intro' }); }}><Icon name="cube" /> Escanear otro cubo</button>
    </section>
  );
}
