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

/**
 * Primer toque: desbloquea la voz DENTRO del gesto (requisito de iOS y Chrome) y dice lo pendiente.
 * Ojo: con el dedo, Chrome solo da permiso al LEVANTARLO (touchend / pointerup), no al apoyarlo
 * (pointerdown). Si el navegador aun así lo rechaza ("not-allowed"), se reintenta en el siguiente toque.
 */
export type VoiceStatus = 'waiting' | 'ok' | 'blocked' | 'unsupported';
let status: VoiceStatus = synth ? 'waiting' : 'unsupported';
export const voiceStatus = () => status;

function unlock(e: Event) {
  if (unlocked || !synth) return;
  if (e.type === 'pointerup' && (e as PointerEvent).pointerType === 'mouse') return; // ratón: lo cubre click
  unlocked = true;
  const p = pending; pending = null;
  const u = p ? utter(p.text, p.volume) : utter(' ', 0);
  u.onstart = () => { status = 'ok'; };
  u.onerror = (ev) => {
    if (ev.error === 'not-allowed') { unlocked = false; status = 'blocked'; if (p) pending = p; }
  };
  if (synth.speaking || synth.pending) synth.cancel();
  synth.resume();
  synth.speak(u);
}
if (synth && typeof window !== 'undefined') {
  for (const t of ['touchend', 'pointerup', 'click', 'keydown']) window.addEventListener(t, unlock, true);
}

export function speak(text: string, a: AudioSettings, force = false) {
  if (!synth || (!a.enabled && !force)) return;
  if (!unlocked) { pending = { text, volume: a.volume }; return; }
  say(text, a.volume);
}

/** Para el botón "Probar la voz": se llama directamente desde el toque. */
export function testVoice(a: AudioSettings): string {
  if (!synth) return 'Este navegador no tiene voz.';
  unlocked = true;
  if (synth.speaking || synth.pending) synth.cancel();
  synth.resume();
  const u = utter('¡Hola! Así sueno yo.', a.volume || 1);
  u.onstart = () => { status = 'ok'; };
  u.onerror = (ev) => { status = ev.error === 'not-allowed' ? 'blocked' : status; };
  synth.speak(u);
  const n = synth.getVoices().length;
  const es = voice ? `${voice.name} (${voice.lang})` : 'ninguna en español';
  return `Voces del dispositivo: ${n}. Voz elegida: ${es}.`;
}
export const stopSpeaking = () => { clearTimeout(timer); pending = null; synth?.cancel(); };
export const speechAvailable = () => !!synth;
