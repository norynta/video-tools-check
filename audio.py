# Public test speech (LibriSpeech samples with their official text) into the files the check needs
import json, os, subprocess as sp, urllib.request as u
os.makedirs('audio/p', exist_ok=True); D='https://datasets-server.huggingface.co/rows?dataset=hf-internal-testing%2Flibrispeech_asr_dummy&config=clean&split=validation&offset=0&length=73'
rows=json.load(u.urlopen(D))['rows']; ref=[]
for i,r in enumerate(rows): u.urlretrieve(r['row']['audio'][0]['src'],f'audio/p/{i}.flac'); ref.append(r['row']['text'])
open('audio/ref.txt','w').write('\n'.join(ref)); open('audio/l.txt','w').write(''.join(f"file 'p/{i}.flac'\n" for i in range(len(rows))))
ff=lambda *a: sp.run(['ffmpeg','-y','-loglevel','error',*a],check=True)
ff('-f','concat','-i','audio/l.txt','-b:a','96k','audio/speech.mp3')
d=float(sp.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0','audio/speech.mp3'])); open('audio/secs.txt','w').write(str(d))
ff('-i','audio/p/0.flac','-ar','44100','-ac','2','audio/warm.mp3'); ff('-i','audio/p/0.flac','audio/warm.wav'); ff('-i','audio/p/0.flac','-c:a','aac','audio/warm.m4a')
ff('-f','lavfi','-i','color=c=blue:s=320x240:d=5','-i','audio/p/0.flac','-c:a','aac','-shortest','audio/warm.mp4'); ff('-f','lavfi','-i','anullsrc=r=16000:cl=mono','-t','8','audio/silence.mp3'); open('audio/broken.mp3','wb').write(b'not a sound file'*200)
# 3 hours, silent except for one sentence at the start, in the middle and near the end
ff('-i','audio/p/0.flac','-filter_complex','[0]asplit=3[a][b][c];[b]adelay=5400000[d];[c]adelay=10700000[e];[a][d][e]amix=inputs=3:normalize=0,apad=whole_dur=10790','-c:a','aac','-b:a','48k','audio/long.m4a')
u.urlretrieve('https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/french-audio.mp3','audio/french.mp3'); print(len(rows),'clips',d,'s')
