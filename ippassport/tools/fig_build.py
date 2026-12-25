# 正面と背面の切り抜きから、ふっくらした立体（GLB）を作る。生成AIは使わない。
import cv2, numpy as np, json, struct, os
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix, csr_matrix
from scipy.sparse.linalg import spsolve
import cut as K
OUT=K.R
CFG={ # half=体の厚みの半分(px), foot=つま先の張り出し, tail=背面のしっぽ(設定画の座標, 太さ, 盛り上げ)
'mau':dict(out='maunyau/fig-mau.glb',half=84,er=3,hair=500,face=(231,56,165),foot=1.75,tail=([(966,497),(964,560),(955,620),(930,690),(900,745),(893,780),(908,802)],13,30)),
'nyau':dict(out='maunyau/fig-nyau.glb',half=80,er=3,hair=262,face=(196,58,168),foot=1.75,tail=([(902,508),(905,560),(918,620),(924,670),(912,715),(896,742)],13,30)),
'murineko':dict(out='maunyau/fig-murineko.glb',half=168,er=11,hair=0,foot=1.0,tail=([(1268,635),(1350,655)],38,34)),
'nora':dict(out='nora/fig.glb',half=70,er=2,hair=0,foot=1.7,tail=None),
'luciel':dict(out='luciel/fig.glb',half=72,er=3,hair=0,foot=1.6,tail=None)}
def prep(k):
    c=K.C[k]; im=cv2.imread(K.R+c['f']); bg=np.median(im[:8].reshape(-1,3),0)
    if k=='mau':
        r=im[963:975]; g=r.max(2).astype(int)-r.min(2); lum=r.mean(2)
        # 細い床線だけを背景色に
        for y in range(963,975):
            row=im[y]; thin=(np.abs(row.astype(int)-bg).sum(1)>18)
            up=im[y-6].astype(int); dn=im[min(y+6,1023)].astype(int)
            t=thin&(np.abs(up-bg).sum(1)<24)&(np.abs(dn-bg).sum(1)<24); im[y][t]=bg
    if k=='murineko':
        lum=im.mean(2)
        im[684:693][(lum[684:693]>150)&(lum[684:693]<215)]=bg
        for x in (259,1264):
            m=np.zeros(im.shape[:2],np.uint8); m[300:700,x-4:x+5]=1; m&=(lum>110).astype(np.uint8)
            im=cv2.inpaint(im,m,4,cv2.INPAINT_TELEA)
    return im
def tail_mask(shape,t,ox,oy,extra=0):
    z=np.zeros(shape,np.uint8); p=(np.array(t[0])-[ox,oy]).astype(np.int32)
    cv2.polylines(z,[p.reshape(-1,1,2)],False,1,int((t[1]+extra)*2)); return z>0
def fill(img,m):
    i=ndi.distance_transform_edt(~m,return_distances=False,return_indices=True); return img[i[0],i[1]]
def poisson(m):
    idx=-np.ones(m.shape,int); ys,xs=np.nonzero(m); n=len(ys); idx[ys,xs]=np.arange(n)
    r=[np.arange(n)];c=[np.arange(n)];v=[np.full(n,4.)]
    P=np.pad(idx,1,constant_values=-1)
    for dy,dx in((0,1),(0,-1),(1,0),(-1,0)):
        j=P[ys+1+dy,xs+1+dx]; o=j>=0; r.append(np.nonzero(o)[0]);c.append(j[o]);v.append(np.full(o.sum(),-1.))
    A=coo_matrix((np.concatenate(v),(np.concatenate(r),np.concatenate(c))),(n,n)).tocsr()
    s=spsolve(A.tocsc(),np.ones(n)); z=np.zeros(m.shape); z[ys,xs]=np.sqrt(np.maximum(s,0)); return z
def make(k):
    c=K.C[k]; g=CFG[k]; im=prep(k); P={}
    for side in('front','back'):
        x0,y0,x1,y1=c[side]; p=im[y0:y1,x0:x1].copy(); m=K.mask(p,c['tol'])
        if side=='front' and c['cut']:
            z=np.zeros(m.shape,np.uint8); cv2.fillPoly(z,[np.array(c['cut'])-[x0,y0]],1); m=m&(z==0)
        if k=='murineko': m=ndi.binary_opening(m,np.ones((15,1)))
        lb,n=ndi.label(m); m=lb==(1+int(np.argmax(ndi.sum(m,lb,range(1,n+1)))))
        hy=g['hair']-y0
        if hy>0:
            lab=cv2.cvtColor(p,cv2.COLOR_BGR2LAB).astype(np.float32); bgc=np.median(cv2.cvtColor(im[:6],cv2.COLOR_BGR2LAB).reshape(-1,3).astype(np.float32),0)
            hole=(np.linalg.norm(lab-bgc,axis=2)<26)&m; ch=np.hypot(lab[...,1]-128,lab[...,2]-128); hole|=(lab[...,0]>88)&(ch<13)&m; hole[hy:]=False
            fc=g['face']; hole[:fc[2]-y0]=False
            if side=='front': hole[:,fc[0]-fc[1]-x0:fc[0]+fc[1]-x0]=False
            hole=ndi.binary_dilation(hole,iterations=3)&m; hole[hy:]=False
            p=np.where(hole[...,None],fill(p,m&~hole),p)
        P[side]=(p,m)
    fi,fm=P['front']; bi,bm=P['back']; bx0,by0=c['back'][:2]
    tm=tail_mask(bm.shape,g['tail'],bx0,by0) if g['tail'] else np.zeros(bm.shape,bool)
    bi,bm,tm=bi[:,::-1],bm[:,::-1],tm[:,::-1]
    # 背面を左右反転して正面に重ねる
    H=max(fm.shape[0],bm.shape[0])+12; W=max(fm.shape[1],bm.shape[1])+60
    def put(a,ox,oy,fillv=0):
        z=np.full((H,W)+a.shape[2:],fillv,a.dtype); z[oy:oy+a.shape[0],ox:ox+a.shape[1]]=a; return z
    F=put(fm,30,6); best=(-1,)
    for ox in range(0,60,1):
        for oy in range(0,12,2):
            if ox+bm.shape[1]>W or oy+bm.shape[0]>H: continue
            s=(F&put(bm,ox,oy)).sum()
            if s>best[0]: best=(s,ox,oy)
    _,ox,oy=best; B=put(bm,ox,oy); T=put(tm,ox,oy)&B
    U=F|(B&ndi.binary_dilation(F,iterations=3))|T
    U=ndi.binary_closing(U,iterations=1)
    print(k,'IoU',round((F&B).sum()/(F|B).sum(),3),U.shape)
    # 縁の背景色のにじみを1px内側の色で塗る
    ft=fill(put(fi,30,6),ndi.binary_erosion(F,iterations=g['er']+1)); ft=np.where(ndi.binary_erosion(F,iterations=g['er'])[...,None],put(fi,30,6),ft)
    Be=ndi.binary_erosion(B,iterations=g['er']); bt=fill(put(bi,ox,oy),ndi.binary_erosion(B,iterations=g['er']+1)); bt=np.where(Be[...,None],put(bi,ox,oy),bt)
    ft=np.where((T&~ndi.binary_erosion(F,iterations=2))[...,None],bt,ft)
    ys,xs=np.nonzero(U); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1; pad=4
    crop=lambda a:np.pad(a[y0:y1,x0:x1],((pad,pad),(pad,pad))+((0,0),)*(a.ndim-2),mode='edge' if a.ndim>2 else 'constant')
    U,ft,bt,T=map(crop,(U,ft,bt,T)); h,w=U.shape
    # 厚み（1/2解像度で解く）
    u2=cv2.resize(U.astype(np.uint8),(w//2,h//2),interpolation=cv2.INTER_AREA)>0
    z=cv2.resize(poisson(u2),(w,h)); z=ndi.gaussian_filter(z,2.2)*U
    core=np.percentile(z[U],99.5); z=z/core
    z=np.tanh(z*1.25)/np.tanh(1.25)*g['half']           # 細い手足も薄くなりすぎないように
    yy=np.linspace(0,1,h)[:,None]; footw=np.clip((yy-.915)/.03,0,1); footw=footw*footw*(3-2*footw)
    zf=z*(1+(g['foot']-1)*footw); zb=z.copy()
    if T.any():
        d=ndi.distance_transform_edt(T); r=g['tail'][1]; zb=zb+np.sqrt(np.clip(1-(1-np.clip(d/r,0,1))**2,0,1))*g['tail'][2]
        if k!='murineko': zb=np.maximum(zb,T*18)
    # 格子メッシュ
    step=max(h,w)/118; nx,ny=int(np.ceil(w/step)),int(np.ceil(h/step)); gx=np.linspace(0,w-1,nx+1); gy=np.linspace(0,h-1,ny+1)
    dil=ndi.binary_dilation(U,iterations=2)
    cell=np.zeros((ny,nx),bool)
    for j in range(ny):
        for i in range(nx):
            cell[j,i]=dil[int(gy[j]):int(np.ceil(gy[j+1]))+1,int(gx[i]):int(np.ceil(gx[i+1]))+1].any()
    S=1/ h   # 身長=1
    cx=(xs.min()+xs.max())/2-x0+pad
    pts=np.stack(np.meshgrid(gy,gx,indexing='ij'),-1).reshape(-1,2)
    mats=[]
    cs=[c0 for c0 in cv2.findContours((cv2.GaussianBlur(U.astype(np.float32),(0,0),.9)>.5).astype(np.uint8),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)[0] if len(c0)>24]
    def gridz(Z,P2):  # メッシュと同じ折れ面での高さ
        zz=ndi.map_coordinates(ndi.gaussian_filter(Z,1.2),pts.T,order=1).reshape(ny+1,nx+1)
        fy=P2[:,1]/(gy[1]-gy[0]); fx=P2[:,0]/(gx[1]-gx[0]); j=np.clip(fy.astype(int),0,ny-1); i=np.clip(fx.astype(int),0,nx-1); v=fy-j; u=fx-i
        a,b,c1,d1=zz[j,i],zz[j,i+1],zz[j+1,i],zz[j+1,i+1]
        return np.where(u+v<=1,a+(b-a)*u+(c1-a)*v,d1+(c1-d1)*(1-u)+(b-d1)*(1-v))
    din=ndi.distance_transform_edt(~ndi.binary_erosion(U,iterations=4),return_distances=False,return_indices=True)
    wall=[[],[],[],[]]
    for c0 in cs:
        P2=c0[::3,0].astype(float); N=len(P2); zf_,zb_=gridz(zf,P2)+2.6,gridz(zb,P2)+2.6
        tg=np.roll(P2,-1,0)-np.roll(P2,1,0); nn=np.stack([tg[:,1],-tg[:,0]],1); nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9
        ip=P2.astype(int); test=(P2+nn*3).astype(int); inside=U[np.clip(test[:,1],0,h-1),np.clip(test[:,0],0,w-1)]; nn[inside]*=-1; P2=P2-nn*1.8; zf_,zb_=gridz(zf,P2)+1.2,gridz(zb,P2)+1.2
        base=sum(len(x) for x in wall[0]); q_=din[:,ip[:,1],ip[:,0]]
        for zz,sg in((zf_,1),(zb_*0,1),(-zb_,1)):
            wall[0].append(np.stack([(P2[:,0]-cx)*S,(h-pad-P2[:,1])*S,zz*S],1)); wall[1].append(np.stack([q_[1]/(w-1),q_[0]/(h-1)],1)); wall[2].append(np.stack([nn[:,0],-nn[:,1],zz*0],1))
        a=np.arange(N); b=(a+1)%N
        for r0 in(0,1):
            A=base+r0*N; B2=A+N; wall[3]+= [np.stack([A+a,B2+a,A+b],1),np.stack([A+b,B2+a,B2+b],1)]
    for Z,sg in((zf,1),(zb,-1)):
        zz=ndi.map_coordinates(ndi.gaussian_filter(Z,1.2),pts.T,order=1)
        pos=np.stack([(pts[:,1]-cx)*S,(h-pad-pts[:,0])*S,sg*zz*S],1).astype(np.float32)
        uv=np.stack([pts[:,1]/(w-1),pts[:,0]/(h-1)],1)
        J,I=np.nonzero(cell); a=J*(nx+1)+I; b=a+1; c_=a+nx+1; d_=c_+1
        tri=np.concatenate([np.stack([a,c_,b],1),np.stack([b,c_,d_],1)]) if sg>0 else np.concatenate([np.stack([a,b,c_],1),np.stack([b,d_,c_],1)])
        used=np.unique(tri); re=-np.ones(len(pts),int); re[used]=np.arange(len(used)); tri=re[tri]; pos=pos[used]; uv=uv[used]
        n=np.zeros_like(pos); fn=np.cross(pos[tri[:,1]]-pos[tri[:,0]],pos[tri[:,2]]-pos[tri[:,0]])
        for q in range(3): np.add.at(n,tri[:,q],fn)
        n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
        mats.append((pos,uv,n,tri))
    W_=[np.concatenate(x) for x in wall]; tr=W_[3]; p0=W_[0]; fn=np.cross(p0[tr[:,1]]-p0[tr[:,0]],p0[tr[:,2]]-p0[tr[:,0]]); bad=(fn*W_[2][tr[:,0]]).sum(1)<0
    tr=tr.copy(); tr[bad]=tr[bad][:,::-1]; mats.append((p0.astype(np.float32),W_[1],W_[2],tr))
    # テクスチャ
    texs=[]
    al=(cv2.GaussianBlur(ndi.binary_dilation(U,iterations=1).astype(np.float32),(0,0),.7)*255).astype(np.uint8)
    for t in(ft,bt):
        rgba=np.dstack([t,al]); s=min(1,900/h); rgba=cv2.resize(rgba,(int(w*s),int(h*s)),interpolation=cv2.INTER_AREA)
        texs.append(cv2.imencode('.webp',rgba,[cv2.IMWRITE_WEBP_QUALITY,84])[1].tobytes())
    # GLB
    buf=bytearray(); views=[];acc=[]
    def view(b,target=None,stride=None):
        while len(buf)%4: buf.append(0)
        v=dict(buffer=0,byteOffset=len(buf),byteLength=len(b)); 
        if target:v['target']=target
        if stride:v['byteStride']=stride
        buf.extend(b); views.append(v); return len(views)-1
    M=max(np.abs(p[0]).max() for p in mats); prims=[]
    for mi,(pos,uv,n,tri) in enumerate(mats):
        q=np.round(pos/M*32767).astype(np.int16); q4=np.c_[q,np.zeros(len(q),np.int16)]
        a0=len(acc)
        acc.append(dict(bufferView=view(q4.tobytes(),34962,8),componentType=5122,normalized=True,count=len(q),type='VEC3',min=q.min(0).tolist(),max=q.max(0).tolist()))
        acc.append(dict(bufferView=view(np.c_[np.round(n*127).astype(np.int8),np.zeros(len(n),np.int8)].tobytes(),34962,4),componentType=5120,normalized=True,count=len(q),type='VEC3'))
        acc.append(dict(bufferView=view(np.round(np.clip(uv,0,1)*65535).astype(np.uint16).tobytes(),34962,4),componentType=5123,normalized=True,count=len(q),type='VEC2'))
        acc.append(dict(bufferView=view(tri.astype(np.uint16).tobytes(),34963),componentType=5123,count=tri.size,type='SCALAR'))
        prims.append(dict(attributes=dict(POSITION=a0,NORMAL=a0+1,TEXCOORD_0=a0+2),indices=a0+3,material=min(mi,2) if mi<2 else 0))
    iv=[view(t) for t in texs]
    gl=dict(asset=dict(version='2.0',generator='tsuki.lab fig builder',copyright='IP PASSPORT'),scene=0,scenes=[dict(nodes=[0])],
      nodes=[dict(mesh=0,scale=[float(M)]*3,name=k)],meshes=[dict(primitives=prims)],accessors=acc,bufferViews=views,
      materials=[dict(name=nm,alphaMode='MASK',alphaCutoff=.5,pbrMetallicRoughness=dict(baseColorTexture=dict(index=i),metallicFactor=0,roughnessFactor=1)) for i,nm in enumerate(('front','back'))],
      textures=[dict(sampler=0,extensions=dict(EXT_texture_webp=dict(source=i))) for i in(0,1)],samplers=[dict(magFilter=9729,minFilter=9987,wrapS=33071,wrapT=33071)],
      images=[dict(bufferView=v,mimeType='image/webp') for v in iv],extensionsUsed=['KHR_mesh_quantization','EXT_texture_webp'],extensionsRequired=['KHR_mesh_quantization','EXT_texture_webp'])
    while len(buf)%4: buf.append(0)
    gl['buffers']=[dict(byteLength=len(buf))]
    j=json.dumps(gl,separators=(',',':')).encode(); j+=b' '*(-len(j)%4)
    d=struct.pack('<4sII',b'glTF',2,12+8+len(j)+8+len(buf))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(buf),b'BIN\0')+bytes(buf)
    open(OUT+g['out'],'wb').write(d); print('  ',g['out'],len(d)//1024,'KB verts',sum(len(m[0]) for m in mats))
for k in CFG: make(k)
