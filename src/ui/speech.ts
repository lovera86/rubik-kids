/**
 * Voz opcional (síntesis del navegador, en español). Se puede desactivar y regular el volumen.
 *
 * Móviles: Safari (iPhone/iPad) y Chrome solo dejan hablar si la primera frase se lanza DENTRO de un toque
 * del usuario. Por eso, en el primer toque en cualquier sitio se "desbloquea" la voz y se dice la frase
 * pendiente. Además, en Chrome Android `cancel()` seguido al instante de `speak()` descarta la frase,
 * así que se deja una pequeña pausa entre ambos.
 */
const KEY = 'rubik-kids-audio';
export interface AudioSettings { enabled: boolean; volume: number }

export function loadAudio(): AudioSettings {
  try { return { enabled: true, volume: 1, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { enabled: true, volume: 1 }; }
}
export function saveAudio(a: AudioSettings) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* */ } }

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

let voice: SpeechSynthesisVoice | null = null;
function pickVoice() {
  if (!synth) return;
  const vs = synth.getVoices();
  voice = vs.find((v) => v.lang.replace('_', '-') === 'es-ES') ?? vs.find((v) => v.lang.toLowerCase().startsWith('es')) ?? null;
}
if (synth) { pickVoice(); synth.addEventListener?.('voiceschanged', pickVoice); }

let unlocked = false;
let pending: { text: string; volume: number } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function utter(text: string, volume: number) {
  const u = new SpeechSynthesisUtterance(text.replace(/[○☀♥◆★▲👆📸]/g, ''));
  u.lang = 'es-ES';
  if (!voice) pickVoice();
  if (voice) u.voice = voice;
  u.rate = 0.92; u.pitch = 1.1; u.volume = volume;
  return u;
}

function say(text: string, volume: number) {
  if (!synth) return;
  clearTimeout(timer);
  const busy = synth.speaking || synth.pending;
  if (busy) synth.cancel();
  synth.resume(); // Chrome a veces se queda en pausa
  const go = () => synth.speak(utter(text, volume));
  if (busy) timer = setTimeout(go, 120); else go();
}

/** Primer toque: desbloquea la voz dentro del gesto (requisito de iOS) y dice lo que estaba pendiente. */
function unlock() {
  if (unlocked || !synth) return;
  unlocked = true;
  const p = pending; pending = null;
  if (p) synth.speak(utter(p.text, p.volume));
  else { const u = utter(' ', 0); synth.speak(u); }
  window.removeEventListener('pointerdown', unlock, true);
  window.removeEventListener('touchend', unlock, true);
  window.removeEventListener('click', unlock, true);
}
if (synth && typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('touchend', unlock, true);
  window.addEventListener('click', unlock, true);
}

export function speak(text: string, a: AudioSettings, force = false) {
  if (!synth || (!a.enabled && !force)) return;
  if (!unlocked) { pending = { text, volume: a.volume }; return; }
  say(text, a.volume);
}
export const stopSpeaking = () => { clearTimeout(timer); pending = null; synth?.cancel(); };
export const speechAvailable = () => !!synth;
