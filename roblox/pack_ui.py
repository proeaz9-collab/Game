"""Convert local game UI canvases and height maps into compressed palette buffers."""
import base64, subprocess, struct
from pathlib import Path
import numpy as np
from PIL import Image
out=Path('client/Pictures')
out.mkdir(exist_ok=True)
def emit(name,im,n):
    p=im.convert('RGB').quantize(colors=n,dither=Image.Dither.NONE)
    pal=bytes(p.getpalette()).ljust(768,b'\0')
    data=struct.pack('<HH',*im.size)+pal+p.tobytes()
    packed=subprocess.check_output(['zstd','-q','-14','--stream-size='+str(len(data))],input=data)
    (out/(name+'.luau')).write_text('return "'+base64.b64encode(packed).decode()+'"\n')
for i in range(1,10):emit('Brief'+str(i),Image.open('capture/'+str(i)+'.png'),80)
emit('Backdrop',Image.open('capture/sky.png').resize((896,504)),192)
for i,(r,k,ext,step) in enumerate([(20,0,40960,.1),(60,1,163840,.5),(150,2,655360,1),(300,2,655360,1)]):
    h=np.asarray(Image.open('../assets/terrain/h'+str(k)+'.png'))*step-100
    a=np.linspace(-1,1,280)
    idx=lambda offset:np.clip(((a*r*1000+offset)/ext*len(h)+len(h)*.5).astype(int),0,len(h)-1)
    land=h[idx(410)[:,None],idx(-170)]
    mask=land>.6
    img=np.zeros((280,280,3))
    img[:]=[12,23,29]
    img[mask]=[28,39,39]+np.minimum(land[mask,None]*.055,28)
    img[np.logical_xor(mask,np.roll(mask,1,0))|np.logical_xor(mask,np.roll(mask,1,1))]=[74,93,92]
    img[a[:,None]**2+a**2>1]=[12,20,24]
    emit('Radar'+str(i+1),Image.fromarray(img.astype('uint8')),32)
