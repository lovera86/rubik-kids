/** Escribe scripts/phrases.json con todas las frases que puede decir la app (para grabarlas con IA). */
import { readFileSync, writeFileSync } from 'node:fs';
import { dynamicPhrases, phraseId, staticPhrasesFrom } from '../src/ui/phrases';

const texts = [...new Set([...['src/App.tsx', 'src/ui/Timer.tsx'].flatMap((f) => staticPhrasesFrom(readFileSync(f, 'utf8'))), ...dynamicPhrases()])];
const list = texts.map((text) => ({ id: phraseId(text), text }));
writeFileSync('scripts/phrases.json', JSON.stringify(list, null, 1));
console.log(`${list.length} frases`);
