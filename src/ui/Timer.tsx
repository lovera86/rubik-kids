import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons';
import { Solve, average, best, formatTime, loadTimes, randomScramble, saveTimes } from './times';

type State = 'ready' | 'running' | 'stopped';

/**
 * Nivel 4: cronómetro. El niño mezcla el cubo, pulsa ¡YA! y lo resuelve solo; al terminar toca la pantalla.
 * Cada tiempo se guarda en este dispositivo, con el mejor tiempo y la media de los 5 últimos.
 */
export default function Timer({ say, onBack }: { say: (t: string, force?: boolean) => void; onBack: () => void }) {
  const [times, setTimes] = useState<Solve[]>(loadTimes);
  const [state, setState] = useState<State>('ready');
  const [elapsed, setElapsed] = useState(0);
  const [record, setRecord] = useState(false);
  const [scramble, setScramble] = useState<string[]>(() => randomScramble());
  const start = useRef(0);
  const raf = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const wake = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => { say('Mezcla el cubo y, cuando estés listo, pulsa el botón. ¡Yo cuento el tiempo!'); }, []);
  useEffect(() => () => { clearInterval(raf.current); wake.current?.release().catch(() => {}); }, []);
  useEffect(() => saveTimes(times), [times]);


  async function go() {
    setRecord(false); setElapsed(0); setState('running');
    start.current = performance.now();
    raf.current = setInterval(() => setElapsed(performance.now() - start.current), 50);
    say('¡Ya!');
    try { wake.current = await (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen') ?? null; } catch { /* sin bloqueo de pantalla */ }
  }

  function stop() {
    if (state !== 'running') return;
    clearInterval(raf.current);
    const ms = performance.now() - start.current;
    setElapsed(ms); setState('stopped');
    wake.current?.release().catch(() => {}); wake.current = null;
    const prevBest = best(times);
    const isRecord = prevBest === null || ms < prevBest;
    setRecord(isRecord && times.length > 0);
    setTimes([...times, { ms, at: new Date().toISOString() }]);
    say(isRecord && times.length > 0 ? '¡Nuevo récord! ¡Eres un campeón!' : '¡Terminado! ¡Muy bien!');
  }

  function again() { setState('ready'); setElapsed(0); setRecord(false); setScramble(randomScramble()); }
  function discardLast() { setTimes(times.slice(0, -1)); again(); }
  function clearAll() { if (confirm('¿Borrar todos los tiempos guardados? No se pueden recuperar.')) { setTimes([]); again(); } }

  const b = best(times), avg = average(times);
  const list = times.map((t, i) => ({ ...t, n: i + 1 })).reverse().slice(0, 30);

  if (state === 'running') {
    return (
      <section className="timer running" onPointerDown={stop} role="button" aria-label="Tocar para parar el tiempo">
        <div className="timer-big">{formatTime(elapsed)}</div>
        <p className="timer-hint">Cuando lo hayas resuelto, <b>toca la pantalla</b></p>
      </section>
    );
  }

  return (
    <section className="screen timer">
      <h2><Icon name="timer" /> Cronómetro</h2>
      {state === 'stopped' ? (
        <div className={`timer-result ${record ? 'record' : ''}`}>
          {record && <div className="record-badge"><Icon name="trophy" /> ¡Nuevo récord!</div>}
          <div className="timer-big">{formatTime(elapsed)}</div>
          <div className="row">
            <button className="btn huge primary" onClick={again}><Icon name="replay" /> Otra vez</button>
          </div>
          <button className="btn link" onClick={discardLast}>No lo he terminado: no cuenta</button>
        </div>
      ) : (
        <>
          <p className="lead">1. Mezcla tu cubo. 2. Pulsa <b>¡YA!</b> y resuélvelo tú solo. 3. Al terminar, toca la pantalla.</p>
          <details className="scramble">
            <summary>¿Quieres mezclarlo con letras, como los mayores?</summary>
            <p className="scramble-moves">{scramble.join('  ')}</p>
            <button className="btn small" onClick={() => setScramble(randomScramble())}><Icon name="dice" /> Otra mezcla</button>
          </details>
          <button className="btn timer-go" onClick={go}>¡YA!</button>
        </>
      )}
      <div className="timer-stats">
        <div><small>Mejor</small><b>{b === null ? '—' : formatTime(b)}</b></div>
        <div><small>Media (5 últimos)</small><b>{avg === null ? '—' : formatTime(avg)}</b></div>
        <div><small>Partidas</small><b>{times.length}</b></div>
      </div>
      {list.length > 0 && (
        <ol className="timer-list">
          {list.map((t) => (
            <li key={t.n} className={t.ms === b ? 'best' : ''}>
              <span>#{t.n}</span><b>{formatTime(t.ms)}</b>
              <small>{new Date(t.at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} {new Date(t.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</small>
              {t.ms === b && <span aria-label="mejor tiempo" className="best-ico"><Icon name="trophy" /></span>}
            </li>
          ))}
        </ol>
      )}
      <button className="btn" onClick={onBack}><Icon name="home" /> Volver al inicio</button>
      {times.length > 0 && <button className="btn link" onClick={clearAll}>Borrar todos los tiempos</button>}
    </section>
  );
}
