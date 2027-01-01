"""Bake the nearest skyline and road network from the browser's city layers."""
import base64, math, struct, subprocess
from pathlib import Path
from PIL import Image

def data(name):
    raw = Image.open('../assets/terrain/'+name+'.png').tobytes()[4:]
    return raw, struct.unpack_from('<I',raw,4 if name=='city' else 0)[0]

def within(x,y):
    return -1950<x<6800 and -5900<y<6400 and (abs(x)>1495 or abs(y+200)>1495)

def pack(x,y,w,d,h,a,c):
    return struct.pack('<hhHHHhB',round(x*4),round(-y*4),round(w*10),round(d*10),round(h*10),round(a*10000),c)

b,n=data('city')
p=8+n*8
blocks=[]
for i in range(n):
    x,y,k,flags,lv,seed=struct.unpack_from('<HHBBBB',b,8+8*i)
    x,y=x/1.6-20480,y/1.6-20480
    start=p
    p+=4*k
    if not within(x,y) or k<3: continue
    pts=[complex(a/10,b/10) for a,b in struct.iter_unpack('<hh',b[start:p])]
    edge=max((v-pts[j-1] for j,v in enumerate(pts)),key=abs)
    if not edge: continue
    axis=edge/abs(edge)
    u,v=zip(*[((q/axis).real,(q/axis).imag) for q in pts])
    offset=axis*complex(min(u)+max(u),min(v)+max(v))/2
    w,d=max(u)-min(u),max(v)-min(v)
    h=max(2.6,lv/4*{3:4.2,4:3.7}.get(flags&7,3.1))
    if min(w,d)<2: continue
    priority=h*math.sqrt(w*d)/(1+(math.hypot(x,y)/2800)**2)
    blocks.append((priority,pack(x+offset.real,y+offset.imag,w,d,h,math.atan2(axis.imag,axis.real),seed)))
b,n=data('roads')
p=4+n*4
roads=[]
for i in range(n):
    k,w,flags=struct.unpack_from('<HBB',b,4+4*i)
    w/=8
    old=None
    for j in range(k):
        x,y=struct.unpack_from('<HH',b,p)
        p+=4
        x,y=x/1.6-20480,y/1.6-20480
        if old and w>=4:
            a,c=old
            dx,dy=x-a,y-c
            e,m=(x+a)/2,(y+c)/2
            l=math.hypot(dx,dy)
            if within(e,m) and 8<l<2500:
                roads.append((l*w/(1+math.hypot(e,m)/2500)**2,pack(e,m,l+.5,w,.2,math.atan2(dy,dx),flags)))
        old=x,y
blocks=sorted(blocks,reverse=True)[:1400]
roads=sorted(roads,reverse=True)[:550]
print(len(blocks),len(roads))
raw=struct.pack('<H',len(blocks))+b''.join(o for _,o in blocks+roads)
encoded=base64.b64encode(subprocess.check_output(['zstd','-q','-15','--stream-size='+str(len(raw))],input=raw))
Path('client/Geometry/City.luau').write_bytes(b'return "'+encoded+b'"\n')

# Eight tiles around the detailed central square, with shared UVs.
import numpy as np
src=np.asarray(Image.open('../assets/terrain/h0.png'),dtype=float)
grid,tex=85,512
ys=np.linspace(494,1454,grid).round().astype(int)
xs=np.linspace(584,1544,grid).round().astype(int)
heights=np.clip((src[np.ix_(ys,xs)]-1000)*.1,0,255).round().astype('u1')
satellite=np.asarray(Image.open('../assets/terrain/c0.webp').crop((1168,988,3088,2908)).resize((tex,tex), Image.Resampling.LANCZOS).convert('RGB'))
detail=np.asarray(Image.open('../assets/tex/detail_a.webp').convert('L').resize((128,128), Image.Resampling.LANCZOS))
tile=np.tile(detail,(tex//128+1,tex//128+1))[:tex,:tex].astype(np.float32)
mod=1+0.30*(tile/max(float(tile.mean()),1)-1)
sea=(satellite[:,:,2]>satellite[:,:,1]+8)&(satellite[:,:,1]<110)
painted=satellite.astype(np.float32)
painted[~sea]*=mod[~sea,None]
satellite=np.clip(painted,0,255).astype('u1')
raw=struct.pack('<HH',grid,tex)+heights.tobytes()+satellite.tobytes()
encoded=base64.b64encode(subprocess.check_output(['zstd','-q','-15','--stream-size='+str(len(raw))],input=raw))
Path('client/Geometry/Region.luau').write_bytes(b'return "'+encoded+b'"\n')
