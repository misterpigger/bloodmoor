# (Build 332) the bout lines, spoken by Kokoro-82M v1.0 (Apache-2.0) in four British voices. python3 gen.py bouts.json OUT
import json,re,sys,subprocess,os,numpy as np,soundfile as sf
from kokoro_onnx import Kokoro
k=Kokoro('kokoro-v1.0.onnx','voices-v1.0.bin')
v=lambda *a:sum(k.get_voice_style(n)*w for n,w in a)
VO=[v(('bm_george',1)),v(('bm_lewis',.65),('bm_daniel',.35)),v(('bm_fable',.7),('am_onyx',.3)),v(('bm_daniel',.6),('am_fenrir',.4))]
PITCH=[.97,.9,1.0,.94]
LOUD={'shouts':(1.14,1.09,1),'cries out':(1.12,1.12,1),'angry':(1.1,1.05,.8),'alarmed':(1.16,1.08,.8),'urgent':(1.15,1.05,.7),'straining':(.92,1.04,.8),'grunts':(1,.98,.6),'pained':(.95,1.05,.5),'panting':(.98,1,.3),'out of breath':(.9,.98,.2),'quietly':(.92,.95,0),'taunting':(1,1,.2),'laughs':(1.05,1.03,.2)}
B=json.load(open(sys.argv[1]));O=sys.argv[2];os.makedirs(O,exist_ok=True);T={}
for key,L in B.items():
  T[key]=[]
  for i,t in enumerate(L):
    m=re.match(r'\[(.*?)\] (.*)',t);tag,txt=m.groups();sp,pi,dr=LOUD.get(tag,(1.02,1,.2));T[key].append(txt)
    for j,st in enumerate(VO):
      p=pi*PITCH[j];x,sr=k.create(txt,voice=st,speed=sp/p,lang='en-gb');x=np.asarray(x,float);x/=np.abs(x).max()+1e-6
      # pushed voice: a shout is compressed and rasps a little
      g=1+3.2*dr;y=np.tanh(x*g)/np.tanh(g);sf.write('/tmp/v.wav',y*.8,sr)
      bright=2+4*dr
      subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/v.wav','-af',f'asetrate={int(sr*p)},aresample=24000,highpass=f=110,equalizer=f=2600:t=q:w=1:g={bright},lowpass=f=9000,silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-18:TP=-2:LRA=7,aresample=24000','-ac','1','-b:a','56k',f'{O}/{key}{i}-{j}.mp3'],check=True)
json.dump(T,open(O+'/lines.json','w'))
