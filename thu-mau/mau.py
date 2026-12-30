import io,json,os,subprocess,time,urllib.request,sys
import numpy as np
from PIL import Image
D=os.path.dirname(os.path.abspath(__file__)); P='store.honggame.hongsubtv'; J=json.load(open(D+'/anh.json')); os.makedirs('out',exist_ok=True)
def adb(*a,raw=False,t=240):
    r=subprocess.run(['adb',*a],capture_output=True,timeout=t); return r.stdout if raw else (r.stdout+r.stderr).decode('utf-8','replace').strip()
def post(o): return json.loads(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8765/sub',json.dumps(o).encode(),{'Content-Type':'application/json'}),timeout=10).read())
print(adb('install','-r','-g','tv.apk')); adb('shell','appops','set',P,'SYSTEM_ALERT_WINDOW','allow'); adb('shell','am','start','-n',P+'/.MainActivity'); time.sleep(8); adb('forward','tcp:8765','tcp:8765'); time.sleep(12); print('api',adb('shell','getprop','ro.build.version.sdk'))
C=[[65,47,79],[96,60,105],[157,88,149],[230,225,235],[128,128,128]]; R={}
for i,(k,np_) in enumerate([(k,n) for n in (0,1) for k in ('webp','webp1','png','pngc')]):
    z={'kind':'zone','zid':'m%d'%i,'mid':'m%d'%i,'vi':'x','x':.2,'y':.3,'w':1000/1920,'h':120/1080,'hold':60,'name':'m','zal':'c','zbg':0,'zfont':'bevn','speak':False,'zimg':J[k],'zix':.2,'ziy':.3,'ziw':1000/1920,'zih':120/1080,'snd':'x'}
    if np_: z['np']=1
    print(k,np_,str(post(z))[:80]); time.sleep(1.5); im=np.array(Image.open(io.BytesIO(adb('exec-out','screencap','-p',raw=True))).convert('RGB')); Image.fromarray(im).save(f'out/{k}_{np_}.png'); s=im.shape[1]/1920
    R[f'{k} np{np_}']=[np.median(im[int((324+40)*s):int((324+80)*s),int((384+q*200+60)*s):int((384+q*200+140)*s)].reshape(-1,3),0).astype(int).tolist() for q in range(5)]; post(dict(z,vi='',zimg='')); time.sleep(.8)
print('GOC',C); [print('MAU',k,v) for k,v in R.items()]
