import appSource from '../App.tsx?raw';
import timerSource from './Timer.tsx?raw';
import manifest from '../../public/voz/manifest.json';
import { describe, expect, it } from 'vitest';
import { dynamicPhrases, phraseId, staticPhrasesFrom } from './phrases';

describe('voz grabada con IA', () => {
  it('todas las frases que puede decir la app tienen su audio grabado', () => {
    const texts = [...staticPhrasesFrom(appSource), ...staticPhrasesFrom(timerSource), ...dynamicPhrases()];
    const missing = texts.filter((t) => !manifest.ids.includes(phraseId(t)));
    // Si falla: npx vite-node scripts/list-phrases.ts && python -X utf8 scripts/gen-voice.py <modelo.onnx> [voz]
    expect(missing).toEqual([]);
  });
  it('el identificador no depende de símbolos ni espacios', () => {
    expect(phraseId('¡Hola!  Así ★ sueno yo. ')).toBe(phraseId('¡Hola! Así sueno yo.'));
  });
});
