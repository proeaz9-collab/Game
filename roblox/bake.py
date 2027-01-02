"""Decode the browser MDL1 format, share vertices, bake face colours and pack for Luau."""
from pathlib import Path
import base64, json, struct, subprocess
import numpy as np
import fast_simplification as fs
from scipy.spatial import cKDTree
# EditableMesh memory cannot hold every browser triangle. Simplify on positions only,
# then copy UVs back from the source faces so seams and thin shells stay intact.
budgets={
'truck':dict(body=10000,jacks=420,wheel=1400),
'launcher':dict(body=620,erect=9000,cap0=180),
'heavy':dict(body=5200,jacks=320,erect=1500),
'cabin':dict(body=11000,steer=800,cover=140,btn=100),
'strike':dict(stozhar=800,pereb=760,perel=240),
'barge':dict(body=3600,ant=180),
'missiles':dict(berkut=700,sokil=720,kometa=420,gadyuka=440,blysk=400,stryzh=700,shershen=760,blip=110),
'radar':dict(body=860,ant=1100),'cmd':dict(body=900),'eos':dict(body=700,yaw=260,pitch=620),'support':dict(body=460),
'props':dict(tent=400,gen=300,crates=250,cont=280,light=200)
}
BLOCK=19500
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
    skin=Image.fromarray(tex).resize((512,512), Image.Resampling.LANCZOS)
    with (out/(name+'.luau')).open('w') as f:
        f.write('return {skin="'+pack(np.asarray(skin).tobytes())+'",skinSize=512,\n')
        for k in nodes:
            limit=budgets[name].get(k['name'])
            if not limit:continue
            raw=np.frombuffer(data,dtype='<u2',count=k['vn']*8,offset=n+k['off']).reshape(-1,8)
            tri=np.frombuffer(data,dtype='<u4' if k['i32'] else '<u2',count=k['tn'],offset=n+k['ioff']).reshape(-1,3)
            # Source vertices already split UV seams. Keep that topology when the mesh fits.
            pos,uv=raw[:,:3],raw[:,6:8]
            indices=tri.astype(np.int32)
            faceuv=(raw[tri,6:].mean(axis=1)/65535*np.array(tex.shape[1::-1])).astype(int)
            colors=tex[faceuv[:,1]%tex.shape[0],faceuv[:,0]%tex.shape[1]].astype(int)
            codes=((colors[:,0]>>3)<<10)+((colors[:,1]>>3)<<5)+(colors[:,2]>>3)
            if len(indices)>limit:
                scale=np.array(k['sz'])/65535
                welded,inv=np.unique(raw[:,:3],return_inverse=True,axis=0)
                points=welded.astype(np.float32)*scale
                src_faces=tri
                src_uv=raw[:,6:8]
                simple,faces=fs.simplify(points,inv.flatten()[tri].astype(np.int32),target_count=limit,agg=7)
                xyz=points[inv.flatten()[tri]]
                def attrib(x):
                    normal=np.cross(x[:,1]-x[:,0],x[:,2]-x[:,0])
                    return np.hstack((x.mean(axis=1),normal/(1e-9+np.linalg.norm(normal,axis=1,keepdims=True))*.06))
                final=np.clip(np.rint(simple/scale),0,65535)
                _,match=cKDTree(attrib(xyz)).query(attrib(final[faces].astype(float)*scale))
                rebuilt_pos,rebuilt_uv,rebuilt_ix,rebuilt_codes=[],[],[],[]
                for fi,face in enumerate(faces):
                    corners=src_faces[match[fi]]
                    ids=[]
                    for vid in face:
                        dist=np.linalg.norm(welded[inv[corners]].astype(float)-final[vid],axis=1)
                        src=corners[int(np.argmin(dist))]
                        ids.append(len(rebuilt_pos))
                        rebuilt_pos.append(final[vid])
                        rebuilt_uv.append(src_uv[src])
                    rebuilt_ix.append(ids)
                    rebuilt_codes.append(codes[match[fi]])
                pos=np.asarray(rebuilt_pos,dtype=np.uint16)
                uv=np.asarray(rebuilt_uv,dtype=np.uint16)
                indices=np.asarray(rebuilt_ix,dtype=np.int32)
                codes=np.asarray(rebuilt_codes)
            blocks=[]
            for start in range(0,len(indices),BLOCK):
                ix=indices[start:start+BLOCK]
                used,renumber=np.unique(ix,return_inverse=True)
                assert len(used)<65535
                stream=struct.pack('<II',len(used),len(ix))+pos[used].astype('<u2').tobytes()+uv[used].astype('<u2').tobytes()+np.column_stack((renumber.reshape(-1,3),codes[start:start+len(ix)])).astype('<u2').tobytes()
                blocks.append('"'+pack(stream)+'"')
            vec=lambda a:'Vector3.new('+','.join(map(str,a))+')'
            f.write(k['name']+'={lo='+vec(k['lo'])+',size='+vec(k['sz'])+',pivot='+vec(k['pivot'])+',blocks={'+','.join(blocks)+'}},\n')
        f.write('}\n')
for name in 'truck launcher heavy cabin missiles barge strike radar cmd eos support props'.split():
    bake(name)
# Crop enclosing the playable airfield and neighbouring coast. See licenses/DATA.md.
# Grid and texture are denser than the first port so the satellite ground reads at driving distance.
assets=root.parent/'assets'
grid,size=97,768
sat=Image.open(assets/'terrain/c0.webp').crop((1808,1628,2448,2268)).resize((size,size), Image.Resampling.LANCZOS)
pixels=np.array(sat.convert('RGB'))
site=np.asarray(Image.open(assets/'tex/site.webp').resize((360,360), Image.Resampling.LANCZOS))
central=pixels[348:708,108:468]
central[site[:,:,0]>105]=[90,93,90]
central[site[:,:,2]>95]=[162,141,104]
central[site[:,:,1]>100]=[216,212,190]
src=np.array(Image.open(assets/'terrain/h0.png'),dtype=float)
ys=np.linspace(814,1134,grid).round().astype(int)
xs=np.linspace(904,1224,grid).round().astype(int)
h=src[np.ix_(ys,xs)]
height=np.clip((h-1000)*.1,0,255).round().astype('u1')
# Close cameras magnify the satellite, so stamp the browser detail grain onto land.
detail=np.asarray(Image.open(assets/'tex/detail_a.webp').convert('L').resize((256,256), Image.Resampling.LANCZOS))
tile=np.tile(detail,(size//256+1,size//256+1))[:size,:size].astype(np.float32)
mod=1+0.34*(tile/max(tile.mean(),1)-1)
sea=(pixels[:,:,2]>pixels[:,:,1]+8)&(pixels[:,:,1]<110)
land=pixels.astype(np.float32)
land[~sea]*=mod[~sea,None]
pixels=np.clip(land,0,255).astype('u1')
stream=struct.pack('<HH',grid,size)+height.tobytes()+pixels.tobytes()
(out/'Coast.luau').write_text('return "'+pack(stream)+'"\n')
