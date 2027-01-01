"""Decode the browser MDL1 format, share vertices, bake face colours and pack for Luau."""
from pathlib import Path
import base64, json, struct, subprocess
import numpy as np
import fast_simplification as fs
from scipy.spatial import cKDTree
# Budget is per unique mesh, repeated parts are instanced in the client.
budgets={
'truck':dict(body=4600,jacks=260,wheel=720),
'launcher':dict(body=390,erect=3300,cap0=120),
'heavy':dict(body=3400,jacks=200,erect=980),
'cabin':dict(body=4500,steer=530,cover=95,btn=72),
'strike':dict(stozhar=500,pereb=480,perel=160),
'barge':dict(body=2400,ant=100),
'missiles':dict(berkut=420,sokil=450,kometa=250,gadyuka=260,blysk=235,stryzh=420,shershen=480,blip=70),
'radar':dict(body=500,ant=740),'cmd':dict(body=560),'eos':dict(body=415,yaw=160,pitch=380),'support':dict(body=290),
'props':dict(tent=260,gen=190,crates=160,cont=180,light=140)
}
from PIL import Image
root=Path(__file__).resolve().parent
models=root.parent/'assets/models'
out=root/'client/Geometry'
out.mkdir(exist_ok=True)
def pack(data):
    return base64.b64encode(subprocess.check_output(['zstd','-q','-15','--stream-size='+str(len(data))],input=data)).decode()
def bake(name):
    data=Image.open(models/(name+'.png')).tobytes()[4:]
    assert data[:4]==b'MDL1'
    n=struct.unpack_from('<I',data,4)[0]+8
    nodes=json.loads(data[8:n])['nodes']
    tex=np.asarray(Image.open(models/(name+'_c.webp')).convert('RGB'))
    with (out/(name+'.luau')).open('w') as f:
        f.write('return {\n')
        for k in nodes:
            limit=budgets[name].get(k['name'])
            if not limit:continue
            raw=np.frombuffer(data,dtype='<u2',count=k['vn']*8,offset=n+k['off']).reshape(-1,8)
            tri=np.frombuffer(data,dtype='<u4' if k['i32'] else '<u2',count=k['tn'],offset=n+k['ioff']).reshape(-1,3)
            pos,inv=np.unique(raw[:,:3],return_inverse=True,axis=0)
            indices=inv.flatten()[tri]
            uv=(raw[tri,6:].mean(axis=1)/65535*np.array(tex.shape[1::-1])).astype(int)
            colors=tex[uv[:,1]%tex.shape[0],uv[:,0]%tex.shape[1]].astype(int)
            codes=((colors[:,0]>>3)<<10)+((colors[:,1]>>3)<<5)+(colors[:,2]>>3)
            if len(indices)>limit:
                scale=np.array(k['sz'])/65535
                points=pos*scale
                simple,faces=fs.simplify(points,indices.astype(np.int32),target_count=limit,agg=7)
                xyz=points[indices]
                def attrib(x):
                    normal=np.cross(x[:,1]-x[:,0],x[:,2]-x[:,0])
                    return np.hstack((x.mean(axis=1),normal/(1e-9+np.linalg.norm(normal,axis=1,keepdims=True))*.06))
                _,match=cKDTree(attrib(xyz)).query(attrib(simple[faces]))
                codes=codes[match]
                indices=faces
                pos=np.clip(np.rint(simple/scale),0,65535)
                if len(indices)>limit*1.15:
                    # Merge very small disconnected panels on distant objects.
                    radius=max(k['sz'])/800
                    while True:
                        _,pick,remap=np.unique(np.rint(simple/radius),axis=0,return_index=True,return_inverse=True)
                        merged=remap.flatten()[indices]
                        valid=(np.diff(np.sort(merged,axis=1),axis=1)>0).all(axis=1)
                        if valid.sum()<=limit:
                            pos=pos[pick]
                            indices=merged[valid]
                            codes=codes[valid]
                            break
                        radius*=1.15
                assert len(indices)>0
            blocks=[]
            for start in range(0,len(indices),19500):
                ix=indices[start:start+19500]
                used,renumber=np.unique(ix,return_inverse=True)
                stream=struct.pack('<II',len(used),len(ix))+pos[used].astype('<u2').tobytes()+np.column_stack((renumber.reshape(-1,3),codes[start:start+len(ix)])).astype('<u2').tobytes()
                blocks.append('"'+pack(stream)+'"')
            vec=lambda a:'Vector3.new('+','.join(map(str,a))+')'
            f.write(k['name']+'={lo='+vec(k['lo'])+',size='+vec(k['sz'])+',pivot='+vec(k['pivot'])+',blocks={'+','.join(blocks)+'}},\n')
        f.write('}\n')
for name in 'truck launcher heavy cabin missiles barge strike radar cmd eos support props'.split():
    bake(name)
# Crop enclosing the playable airfield and neighbouring coast. See licenses/DATA.md.
assets=root.parent/'assets'
size=512
sat=Image.open(assets/'terrain/c0.webp').crop((1808,1628,2448,2268)).resize((size,size))
pixels=np.array(sat.convert('RGB'))
site=np.asarray(Image.open(assets/'tex/site.webp').resize((240,240)))
central=pixels[232:472,72:312]
central[site[:,:,0]>105]=[90,93,90]
central[site[:,:,2]>95]=[162,141,104]
central[site[:,:,1]>100]=[216,212,190]
h=np.array(Image.open(assets/'terrain/h0.png'),dtype=float)[814:1135:8,904:1225:8]
height=np.clip((h-1000)*.1,0,255).round().astype('u1')
paletteImage=Image.fromarray(pixels).quantize(colors=96,dither=Image.Dither.NONE)
pal=bytes(paletteImage.getpalette()[:96*3])
stream=height.tobytes()+pal+paletteImage.tobytes()
(out/'Coast.luau').write_text('return "'+pack(stream)+'"\n')
