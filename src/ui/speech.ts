/**
 * Voz opcional (síntesis del navegador, en español). Se puede desactivar y regular el volumen.
 *
 * Móviles: Safari (iPhone/iPad) y Chrome solo dejan hablar si la primera frase se lanza DENTRO de un toque
 * del usuario. Por eso, en el primer toque en cualquier sitio se "desbloquea" la voz y se dice la frase
 * pendiente. Además, en Chrome Android `cancel()` seguido al instante de `speak()` descarta la frase,
 * así que se deja una pequeña pausa entre ambos.
 */
const KEY = 'rubik-kids-audio';
export interface AudioSettings { enabled: boolean; volume: number; voiceURI?: string; pitch?: number }

export function loadAudio(): AudioSettings {
  try { return { enabled: true, volume: 1, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { enabled: true, volume: 1 }; }
}
export function saveAudio(a: AudioSettings) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* */ } }

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

let voice: SpeechSynthesisVoice | null = null;
let chosenURI: string | undefined;
let pitch = 1.1;

/** Voces en español del dispositivo, las más naturales primero. */
export function spanishVoices(): SpeechSynthesisVoice[] {
  if (!synth) return [];
  // Las voces "de red" o marcadas como naturales/mejoradas suenan mucho menos robóticas.
  const score = (v: SpeechSynthesisVoice) =>
    (/natural|neural|enhanced|premium|mejorada|online/i.test(v.name) ? 8 : 0) + (/google/i.test(v.name) ? 5 : 0) +
    (!v.localService ? 3 : 0) + (v.lang.replace('_', '-') === 'es-ES' ? 2 : 0) + (/compact|eloquence|espeak/i.test(v.name) ? -6 : 0);
  return synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith('es')).sort((a, b) => score(b) - score(a));
}
function pickVoice() {
  const vs = spanishVoices();
  voice = (chosenURI && vs.find((v) => v.voiceURI === chosenURI)) || vs[0] || null;
}
function applySettings(a: AudioSettings) {
  pitch = a.pitch ?? 1.1;
  if (a.voiceURI !== chosenURI) { chosenURI = a.voiceURI; pickVoice(); }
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
  u.rate = 0.92; u.volume = volume;
  // Un poco más de alegría en las exclamaciones y un poco menos en las explicaciones: menos monótono.
  u.pitch = Math.min(2, pitch + (/^¡/.test(text.trim()) ? 0.12 : 0));
  if (voice?.lang) u.lang = voice.lang;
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
  applySettings(a);
  if (!unlocked) { pending = { text, volume: a.volume }; return; }
  say(text, a.volume);
}

/** Para el botón "Probar la voz": se llama directamente desde el toque. */
export function testVoice(a: AudioSettings): string {
  if (!synth) return 'Este navegador no tiene voz.';
  applySettings(a);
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
