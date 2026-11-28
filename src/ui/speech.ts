/**
 * Voz opcional (síntesis del navegador, en español). Se puede desactivar y regular el volumen.
 *
 * Móviles: Safari (iPhone/iPad) y Chrome solo dejan hablar si la primera frase se lanza DENTRO de un toque
 * del usuario. Por eso, en el primer toque en cualquier sitio se "desbloquea" la voz y se dice la frase
 * pendiente. Además, en Chrome Android `cancel()` seguido al instante de `speak()` descarta la frase,
 * así que se deja una pequeña pausa entre ambos.
 */
import { TEST_PHRASE, phraseId } from './phrases';

const KEY = 'rubik-kids-audio';
export interface AudioSettings { enabled: boolean; volume: number }

export function loadAudio(): AudioSettings {
  try {
    const { enabled = true, volume = 1 } = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { enabled, volume };
  } catch { return { enabled: true, volume: 1 }; }
}
export function saveAudio(a: AudioSettings) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* */ } }

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

let voice: SpeechSynthesisVoice | null = null;
const pitch = 1.1;

/** Voces en español del dispositivo, las más naturales primero. */
function spanishVoices(): SpeechSynthesisVoice[] {
  if (!synth) return [];
  // Las voces "de red" o marcadas como naturales/mejoradas suenan mucho menos robóticas.
  const score = (v: SpeechSynthesisVoice) =>
    (/natural|neural|enhanced|premium|mejorada|online/i.test(v.name) ? 8 : 0) + (/google/i.test(v.name) ? 5 : 0) +
    (!v.localService ? 3 : 0) + (v.lang.replace('_', '-') === 'es-ES' ? 2 : 0) + (/compact|eloquence|espeak/i.test(v.name) ? -6 : 0);
  return synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith('es')).sort((a, b) => score(b) - score(a));
}
function pickVoice() {
  const vs = spanishVoices();
  voice = vs[0] || null;
}
if (synth) { pickVoice(); synth.addEventListener?.('voiceschanged', pickVoice); }

/* ---------- Voz grabada con IA (public/voz/*.mp3) ----------
 * Todas las frases se graban de antemano con una voz de IA (scripts/gen-voice.py). Si una frase tiene audio
 * se reproduce; si no (o si el adulto elige una voz del dispositivo en ⚙️), se usa la síntesis del navegador.
 * Hay una sola voz: la grabada. La del dispositivo solo es el respaldo y se elige sola. */
let clips: Set<string> | null = null;
let clipVoice = '';
/** true mientras se descarga la lista de audios: entonces se ESPERA en vez de hablar con la voz del móvil. */
let clipsLoading = false;
let afterLoad: (() => void) | null = null;
const player = typeof Audio !== 'undefined' ? new Audio() : null;
if (player && typeof fetch !== 'undefined') {
  player.preload = 'auto';
  clipsLoading = true;
  fetch('voz/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((m) => {
    if (m && Array.isArray(m.ids)) { clips = new Set(m.ids); clipVoice = String(m.voice ?? ''); }
  }).catch(() => { /* sin audios: se usa la voz del dispositivo */ }).finally(() => {
    clipsLoading = false;
    const f = afterLoad; afterLoad = null; f?.();
  });
}
export const recordedVoiceAvailable = () => !!clips;
const clipFor = (text: string, _a?: AudioSettings) => (clips?.has(phraseId(text)) ? `voz/${phraseId(text)}.mp3` : null);

// Medio segundo de silencio para "desbloquear" el reproductor dentro del primer toque (iPhone).
const SILENT = (() => {
  const n = 800, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const w = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * 2, true);
  let bin = ''; new Uint8Array(b).forEach((x) => { bin += String.fromCharCode(x); });
  return 'data:audio/wav;base64,' + (typeof btoa !== 'undefined' ? btoa(bin) : '');
})();

let audioUnlocked = false;
let pendingClip: { url: string; volume: number } | null = null;

function playClip(url: string, volume: number) {
  if (!player) return;
  clearTimeout(timer);
  if (synth && (synth.speaking || synth.pending)) synth.cancel();
  player.pause();
  player.src = url;
  player.volume = Math.max(0, Math.min(1, volume));
  player.play()?.catch((err: DOMException) => {
    if (err?.name === 'NotAllowedError') { audioUnlocked = false; pendingClip = { url, volume }; }
  });
}

function unlockAudio() {
  if (audioUnlocked || !player) return;
  audioUnlocked = true;
  const p = pendingClip; pendingClip = null;
  if (p) { playClip(p.url, p.volume); return; }
  player.src = SILENT;
  // Si este silencio se interrumpe porque empieza una frase (AbortError), el reproductor sigue desbloqueado.
  player.play()?.catch((err: DOMException) => { if (err?.name === 'NotAllowedError') audioUnlocked = false; });
}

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
  if (e.type === 'pointerup' && (e as PointerEvent).pointerType === 'mouse') return; // ratón: lo cubre click
  const hadClip = !!pendingClip;
  unlockAudio();
  if (unlocked || !synth) return;
  unlocked = true;
  if (hadClip) { pending = null; return; }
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
if ((synth || player) && typeof window !== 'undefined') {
  for (const t of ['touchend', 'pointerup', 'click', 'keydown']) window.addEventListener(t, unlock, true);
}

export function speak(text: string, a: AudioSettings, force = false) {
  if (!a.enabled && !force) return;
  // Aún no se sabe qué frases están grabadas: se espera (lo último que se pida) para no usar la voz robótica.
  if (clipsLoading) { afterLoad = () => speak(text, a, force); return; }
  const clip = clipFor(text, a);
  if (clip) {
    pending = null;
    if (!audioUnlocked) { pendingClip = { url: clip, volume: a.volume }; return; }
    playClip(clip, a.volume);
    return;
  }
  pendingClip = null;
  player?.pause();
  if (!synth) return;
  if (!unlocked) { pending = { text, volume: a.volume }; return; }
  say(text, a.volume);
}

/** Para el botón "Probar la voz": se llama directamente desde el toque. */
export function testVoice(a: AudioSettings): string {
  const clip = clipFor(TEST_PHRASE, a);
  if (clip) {
    audioUnlocked = true;
    playClip(clip, a.volume || 1);
    return `Voz grabada con inteligencia artificial (${clipVoice}).`;
  }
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
export const stopSpeaking = () => { clearTimeout(timer); pending = null; pendingClip = null; player?.pause(); synth?.cancel(); };
export const speechAvailable = () => !!synth || !!player;
