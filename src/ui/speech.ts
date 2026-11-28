/** Voz opcional (síntesis del navegador, en español). Se puede desactivar y regular el volumen. */
const KEY = 'rubik-kids-audio';
export interface AudioSettings { enabled: boolean; volume: number }

export function loadAudio(): AudioSettings {
  try { return { enabled: true, volume: 1, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { enabled: true, volume: 1 }; }
}
export function saveAudio(a: AudioSettings) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* */ } }

let voice: SpeechSynthesisVoice | null = null;
function pickVoice() {
  if (typeof speechSynthesis === 'undefined') return;
  const vs = speechSynthesis.getVoices();
  voice = vs.find((v) => v.lang === 'es-ES') ?? vs.find((v) => v.lang.startsWith('es')) ?? null;
}
if (typeof speechSynthesis !== 'undefined') { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

export function speak(text: string, a: AudioSettings, force = false) {
  if (typeof speechSynthesis === 'undefined' || (!a.enabled && !force)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[○☀♥◆★▲👆📸]/g, ''));
  u.lang = 'es-ES'; if (voice) u.voice = voice;
  u.rate = 0.92; u.pitch = 1.1; u.volume = a.volume;
  speechSynthesis.speak(u);
}
export const stopSpeaking = () => { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); };
export const speechAvailable = () => typeof speechSynthesis !== 'undefined';
