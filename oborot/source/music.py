"""Twenty-four original miniatures for Оборот. All notes and instruments generated
here, no imported recordings, loops, voice models, or third-party samples.
Run python source/music.py from the project root. Requires numpy, scipy, ffmpeg.
"""
import sys, os, numpy as np, subprocess as sp, time, json
from scipy import signal as sg
from pathlib import Path as P
S=32000
OUT=P('dist/sound');OUT.mkdir(parents=True,exist_ok=True)
# root MIDI, three tempos, harmonic degrees + voicings, three independently scored hooks,
# instrumentation, bass syncopation and groove
v={'m':(0,3,7,10,14),'M':(0,4,7,11,14),'D':(0,4,7,10,14),'s':(0,5,7,10,14),'o':(0,3,6,10),'d':(0,3,7,12),'a':(0,4,7,12),'f':(0,7,12,19)}
scores=[
(41,[87,92,81],[(0,'m'),(5,'m'),(8,'M'),(3,'M')],[[14,12,10,7,10,5,7],[3,7,10,14,12,10,15],[7,5,3,10,8,5,7,3]],'rhodes','flute','lagoon'),
(42,[128,134,122],[(0,'m'),(7,'s'),(-2,'M'),(5,'m')],[[19,15,14,12,10,14,15],[7,10,14,12,15,10,7],[12,10,7,5,3,5,7,10]],'pluck','keys','garage'),
(38,[93,89,101],[(0,'a'),(7,'a'),(-3,'d'),(5,'M')],[[16,14,12,9,7,9,14],[7,9,12,14,16,19,21],[9,7,4,7,9,12,11,7]],'nylon','bell','folk'),
(40,[124,132,118],[(0,'m'),(-2,'s'),(3,'M'),(7,'d')],[[0,12,10,0,7,10,3,0],[12,3,5,7,10,7,3],[3,0,7,5,3,5,12,10]],'saw','acid','techno'),
(43,[98,112,83],[(0,'m'),(5,'D'),(-2,'M'),(3,'D')],[[10,12,14,15,19,22,19,17],[7,10,12,17,15,12,10],[19,17,15,14,10,7,10]],'keys','horn','jazz'),
(39,[76,86,73],[(0,'d'),(-4,'M'),(3,'M'),(-2,'a')],[[14,12,7,3,7,12,10],[7,10,14,19,17,15,12],[15,14,10,7,5,7,3]],'piano','piano','felt'),
(40,[72,70,80],[(0,'f'),(3,'M'),(-4,'M'),(5,'s')],[[7,14,12,10,3,7],[15,22,19,17,12],[10,14,7,5,3,7,12]],'cloud','bell','water'),
(41,[107,102,114],[(0,'M'),(2,'m'),(7,'D'),(-3,'m')],[[16,19,17,16,14,12,9,7],[11,12,14,16,19,16,12],[12,16,14,11,7,9,12,11]],'nylon','mallet','island')]
def filt(x,hz,kind='low',order=2):
 return sg.sosfilt(sg.butter(order,hz,fs=S,btype=kind,output='sos'),x,axis=0)
def synth(a,k):
 root,bpms,progress,motifs,keys,lead,genre=scores[a]
 rng=np.random.default_rng(8143+977*a+k);ran=rng.uniform
 bpm=bpms[k];b=60/bpm;bars=8 if bpm>=82 else 7;seconds=round(b*4*bars+1.8,3)
 n=round(seconds*S);dry=np.zeros((n,2));send=np.zeros_like(dry)
 if k==1:root+=2
 if k==2:root-=2
 swing=.155 if genre=='jazz' else .073 if genre in ('lagoon','garage','island') else 0
 def noise(length):return rng.standard_normal(length)
 def tick(beat):
  return beat+(swing if abs(beat%1-.5)<.01 else 0)+(.017 if genre in ('lagoon','jazz')and beat>0 and beat%2 else 0)
 def add(src,when,lvl,p=0,wet=.23):
  start=max(0,round(when*S));end=min(n,start+len(src))
  if start>=end:return
  audio=src[:end-start,None]*np.sqrt([1-p,1+p])[None,:]*lvl
  dry[start:end]+=audio;send[start:end]+=audio*wet
 def tone(t,midi,length,kind,gain,pan=0):
  dur=length*b
  decay=1.0 if kind in ['cloud','bell','keys','rhodes','nylon','piano'] else .35
  age=np.arange(int(S*(dur+decay)))/S
  freq=440*2**((midi-69)/12)
  bend={'horn':.004,'flute':.0025,'cloud':.0024}.get(kind,0.)
  ph=2*np.pi*freq*age+bend*freq*(1-np.exp(-5*age))*np.sin(2*np.pi*5.1*age)/6
  env=lambda x:np.exp(-age/x)
  sn=np.sin
  att=.006;rel=.105;wet=.28
  if kind in ('rhodes','keys'):
   z=sn(ph+(.49 if kind=='rhodes' else 1.1)*env(.115)*sn(2*ph))+.24*sn(ph*2.002)*env(.31)+.115*sn(ph*3.007)*env(.53)
   z*=env(1.55)+.035*env(.13);rel=.31
  elif kind=='nylon':
   z=sum((j**-1.2)*np.sin(ph*j*(1+.000015*j*j))*env(2.6/j) for j in range(1,9))
   z+=filt(noise(len(age)),3500)*env(.008)*.21;rel=.18;att=.0017
  elif kind=='piano':
   z=sum(q*sn(ph*j*(1+.00006*j*j))*env(3.2/j**.6) for j,q in enumerate([1,.54,.29,.17,.21,.07,.07,.039],1))
   z+=.23*sn(ph*1.0024)*env(3.2)+.06*filt(noise(len(age)),1500)*env(.07);z*=.73;att=.004;rel=.39;wet=.44
  elif kind in ('bell','mallet'):
   z=sn(ph)+.46*sn(ph*2.73)*env(.25)+.41*sn(ph*4.81)*env(.082)+.28*sn(ph*1.99)*env(.22)
   z*=env(1.14 if kind=='bell' else .39);rel=.3;wet=.48
  elif kind=='cloud':
   z=(sn(ph)+.61*sn(ph*.995)+.74*sn(ph*1.0055)+.21*sn(2.0007*ph+.3))*env(5.2)*.68;att=.26;rel=.43;wet=.76
  elif kind=='flute':
   z=sn(ph)+.21*sn(ph*2.002)+.08*sn(ph*3)+.049*filt(noise(len(age)),2200)
   z*=.91+.084*np.sin(age*30);att=.042;wet=.53
  elif kind=='horn':
   ph=ph+.0018*freq*env(.038);z=np.tanh(1.16*(sn(ph)+.47*sn(2*ph)+.32*sn(3*ph)+.14*sn(4*ph)+.13*sn(5*ph)))
   z*=.81+.13*sn(age*31);att=.029;rel=.076;wet=.39
  elif kind=='bass':
   z=sn(ph)+.22*sn(ph*2)*env(.39)+.075*sn(ph*3);z*=env(1.35);att=.005;rel=.072;wet=.025
  elif kind=='acbass':
   z=(sn(ph)+.46*sn(ph*2)*env(.29)+.27*sn(ph*3)*env(.11)+.047*sn(ph*4))*env(.44)
   att=.014;rel=.061;wet=.11
  elif kind=='pluck':
   z=(sn(ph)+.325*sn(ph*1.006)+.27*sn(3.003*ph))*env(.3);wet=.49
  elif kind=='saw':
   z=np.tanh(.6*(sum(sn(j*ph)*env(.46/j**.35)/j for j in range(1,10))+sn(ph*.994)*env(.38)));wet=.32
  elif kind=='acid':
   z=np.tanh(sn(ph+2.7*env(.115)*sn(2*ph))+.36*sn(2*ph)+.17*sn(3*ph))*env(.24);wet=.25
  else:raise ValueError(kind)
  z*=(1-env(att))*np.exp(-np.maximum(age-dur,0)/rel)*np.minimum((age[-1]-age)*85,1)
  add(z,.016+tick(t)*b,gain*ran(.91,1.03),pan,wet)
 def drum(beat,sound,g,pan=0):
  time=tick(beat)*b+.01
  age=np.arange(int(.59*S))/S;x=noise(len(age))
  if sound=='kick':
   z=np.sin(2*np.pi*((48+2*k)*age+3.32*(1-np.exp(-46*age))))*np.exp(-age*8.5)+.139*x*np.exp(-age*476)
  elif sound=='sn':
   z=.43*filt(x,[380,9700],'bandpass')*(np.exp(-age*17)+.26*np.exp(-((age-.018)/.007)**2))+.44*np.sin(2*np.pi*182*age+1.27*(1-np.exp(-53*age)))*np.exp(-age*21)
  elif sound=='rim':
   z=(np.sin(5100*age)+.68*np.sin(7200*age)+.24*x)*np.exp(-age*82)
  elif sound=='hat' or sound=='open':
   z=filt(x,6800,'high')*np.exp(-age*(14 if sound=='open' else 52))
  elif sound=='wash':
   z=filt(x,[2200,12500],'bandpass')*np.exp(-age*6.7)
  z*=np.minimum(1.,age*1800)*np.minimum(1.,(age[-1]-age)*85)
  add(z,time,g,pan,.05 if sound=='kick' else .21)
 # Eight-bar phrases: the B section changes voicing, bass and answer.
 for bar in range(bars):
  t=bar*4
  degree,voicing=progress[([0,1,2,3,0,2,1,3] if k==0 else [2,3,0,1,2,1,3,0]if k==1 else[1,0,3,2,1,3,0,2])[bar]]
  chord=root+degree
  pitches=[chord+12+q for q in v[voicing]]
  if bar>=4:pitches[0]+=12
  if genre in ['water','felt']:
   for j,key in enumerate(pitches):
    tone(t+j*(.15 if genre=='water' else .33),key,4.16-j*.21,keys,(.157 if j<3 else .111),-.48+.22*j)
   tone(t,chord-12,3.8,'cloud' if genre=='water' else 'piano',.178)
  elif genre in ['island','folk']:
   for j,s in enumerate([0,2,1,2,0,1,2,1]):
    tone(t+j*.5,pitches[s]+(12 if j in (3,7) and k!=1 else 0),.94,keys,.148,ran(-.5,.5))
   if genre=='island':
    for q in [0,1.5,2.5]:
     for j,key in enumerate(pitches[1:]):tone(t+q+.017*j,key,.53,'rhodes',.092,.27)
  else:
   hits={'jazz':([0,1.5,3.5]if bar%2==0 else[.5,2]),'lagoon':([0,2.5]if bar%2==0 else [0,1.75,3.5]),'garage':[0,.75,1.75,2.5,3.5],'techno':[.5,1.5,2.5,3.5]}[genre]
   for q in hits:
    for j,key in enumerate(pitches):
     tone(t+q+j*.008,key,1.37 if genre in ('jazz','lagoon') else .39,keys,.121 if genre!='techno' else .107,ran(-.47,.47))
  if genre not in ('felt','water'):
   accents={'lagoon':[0,1.75,2.5,3.25],'garage':[0,1.25,2.5,3.25],'island':[0,1.5,2,3.5],'folk':[0,2],'jazz':[0,1,2,3],'techno':[.5,1.5,2.5,3.5]}[genre]
   rootnote=chord-12 if chord>=39 else chord
   for j,s in enumerate(accents):
    step=([0,7,12,v[voicing][1]] if genre=='jazz' else [0,0,7,12] if k!=2 else[0,7,0,7])[j]
    tone(t+s,rootnote+step,.66 if genre!='techno' else .38,'acbass' if genre in ('folk','jazz','island') else 'bass',.32)
   pattern={'lagoon':[0,1.75,2.5],'garage':[0,1.75,2.75],'jazz':[0,2],'island':[0,1.5,2,3.5],'folk':[0,2.5],'techno':[0,1,2,3]}[genre]
   for s in pattern:drum(t+s,'kick',.51 if genre in ('techno','garage','lagoon') else .256)
   for s in [1,3]:drum(t+s,'sn' if genre in ('techno','garage','lagoon') else 'rim',.272 if genre not in ('folk','jazz','island') else .11,-.19)
   for q in range(8):drum(t+q*.5,'open' if q%4==1 else 'hat',ran(.05,.098)*(.55 if genre in ['folk','island'] else 1),(-1)**q*.39)
   if genre=='garage':
    for q in [1.25,2.25,3.75]:drum(t+q,'hat',.06,.4)
   if bar in (0,4):drum(t,'wash',.066,.2)
   if bar==3 and genre not in ['jazz','folk']:drum(t+3.75,'sn',.133)
  motif=motifs[k]
  guide=([.5,1.5,2.25,3]if bar%2==0 else [0,.75,2,3.5])if genre not in ['water','felt','techno'] else ([.5,2.75]if genre!='techno' else[0,.25,.75,1.25,2,2.75,3,3.5])
  if bar%4==3:guide=guide[:2]
  for j,q in enumerate(guide):
   if bar==6 and j==2:continue
   step=motif[(j+(bar%2)*4+int(bar/2))%len(motif)]
   key=root+12+step+(12 if bar==5 or genre in ['felt','water'] else 0)
   dur=1.73 if genre in ('water','felt') else .37 if genre in ('techno','garage') else .63
   tone(t+q,key,dur,lead,.156 if genre!='water' else .127,.115)
 # Original room response: discrete reflections, damped stereo tail and tape delay.
 mix=dry.copy()
 for j in range(2):
  ir=noise(int(S*1.4));ir*=np.exp(-np.arange(len(ir))/(S*.286))
  ir[:round(S*.035)]=0;ir=filt(ir,4100);ir/=np.sqrt(np.sum(ir**2))
  mix[:,j]+=sg.fftconvolve(send[:,j],ir,mode='full')[:n]*.47
  for repeats in [1,2,3]:
   shift=round((b*(.67 if j else .75))*S*repeats)
   mix[shift:,j]+=send[:-shift,1-j]*(.45**repeats)
 mix=filt(filt(mix,30,'high'),13600)
 mix=np.tanh(1.12*mix/max(.4,np.percentile(abs(mix[::8]),99.94)))
 mix*=min(.89/(np.max(abs(mix))+.0001),.157/np.sqrt(np.mean(mix**2)))
 air=filt(noise(n),6700)*.0026
 for _ in range(int(seconds*2)):
  idx=int(ran(.017,seconds-.05)*S);air[idx:idx+180]+=.018*noise(180)*np.exp(-np.arange(180)/18)
 mix+=air[:,None]
 x=np.arange(n)/S;mix*=(np.minimum(x/.012,1)*np.minimum((x[-1]-x)/1.24,1))[:,None]
 path=OUT/f'{a+1:02}-{k+1}.mp3'
 sp.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','s16le','-ar',str(S),'-ac','2','-i','pipe:0','-c:a','libmp3lame','-b:a','144k','-metadata','artist=Оборот','-metadata','title='+path.stem,str(path)],input=(mix*32765).astype('<i2').tobytes(),check=True)
 print(path,bpm,seconds,path.stat().st_size,flush=True)
 return seconds
if __name__=='__main__':
 ranges=[int(z)for z in sys.argv[1:]] if len(sys.argv)>1 else range(len(scores))
 durations=[[synth(j,k)for k in range(3)]for j in ranges]
 if len(durations)==len(scores):P('source/durations.json').write_text(json.dumps(durations))

