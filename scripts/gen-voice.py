"""
Graba todas las frases de la app con una voz de IA (Piper, local y de código abierto).

Uso:
  1. npx vite-node scripts/list-phrases.ts          -> scripts/phrases.json
  2. pip install piper-tts  (y tener ffmpeg)
  3. python -X utf8 scripts/gen-voice.py <modelo.onnx> [speaker_id]
     p. ej. python -X utf8 scripts/gen-voice.py voices/es_ES-sharvard-medium.onnx 1

Escribe public/voz/<id>.mp3 y public/voz/manifest.json. Solo graba las frases nuevas o las que
han cambiado; borra los audios que ya no se usan.
"""
import json, os, subprocess, sys, wave
from piper import PiperVoice, SynthesisConfig

model = sys.argv[1]
speaker = int(sys.argv[2]) if len(sys.argv) > 2 else None
out_dir = os.path.join('public', 'voz')
os.makedirs(out_dir, exist_ok=True)
phrases = json.load(open(os.path.join('scripts', 'phrases.json'), encoding='utf-8'))
voice_name = os.path.basename(model).replace('.onnx', '') + ('' if speaker is None else f'#{speaker}')

manifest_path = os.path.join(out_dir, 'manifest.json')
old = json.load(open(manifest_path, encoding='utf-8')) if os.path.exists(manifest_path) else {}
same_voice = old.get('voice') == voice_name

voice = PiperVoice.load(model)
# Algo más lenta y con más variación que la configuración por defecto: suena más expresiva para niños.
cfg = SynthesisConfig(speaker_id=speaker, length_scale=1.08, noise_scale=0.75, noise_w_scale=0.9)

ids = []
for p in phrases:
    pid, text = p['id'], p['text']
    ids.append(pid)
    mp3 = os.path.join(out_dir, pid + '.mp3')
    if same_voice and os.path.exists(mp3):
        continue
    wav = mp3[:-4] + '.wav'
    with wave.open(wav, 'wb') as w:
        voice.synthesize_wav(text, w, syn_config=cfg)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-b:a', '40k', mp3], check=True)
    os.remove(wav)
    print(pid, text)

for f in os.listdir(out_dir):
    if f.endswith('.mp3') and f[:-4] not in ids:
        os.remove(os.path.join(out_dir, f))

json.dump({'voice': voice_name, 'ids': sorted(ids)}, open(manifest_path, 'w', encoding='utf-8'))
print(f'{len(ids)} frases con la voz {voice_name}')
