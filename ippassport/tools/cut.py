# 設定画の正面・背面を切り抜いて、同じ大きさの正面/背面画像とマスクにする
import cv2, numpy as np
from scipy import ndimage as ndi
import os; R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','ipcharacters')+'/'
# front/back box x0,y0,x1,y1  tol: 背景との差  del: 消す正面側しっぽ等の多角形
C={
'mau':dict(f='maunyau/sheet-mau.webp',front=(40,98,425,975),back=(780,98,1160,975),tol=20,floor=969,
   cut=[(333,730),(425,730),(425,830),(345,826),(331,775)]),
'nyau':dict(f='maunyau/sheet-nyau.webp',front=(28,95,380,960),back=(735,95,1080,960),tol=14,floor=None,
   cut=[(262,598),(275,596),(300,598),(312,640),(380,700),(380,800),(320,800),(283,650),(266,640)]),
'murineko':dict(f='maunyau/sheet-murineko.webp',front=(25,295,560,700),back=(1050,295,1485,700),tol=12,floor=688,
   cut=[(464,560),(560,560),(560,665),(425,665),(447,625)]),
'nora':dict(f='nora/sheet.webp',front=(95,30,390,895),back=(765,30,1062,895),tol=16,floor=None,cut=None),
'luciel':dict(f='luciel/sheet.webp',front=(95,20,385,885),back=(728,20,1020,885),tol=14,floor=None,cut=None),
}
def mask(img,tol):
    lab=cv2.cvtColor(img,cv2.COLOR_BGR2LAB).astype(np.float32)
    b=np.concatenate([lab[:6].reshape(-1,3),lab[:,:4].reshape(-1,3),lab[:,-4:].reshape(-1,3)])
    bg=np.median(b,0); d=np.linalg.norm((lab-bg)*[1,1.4,1.4],axis=2)
    cand=(d<tol)
    lb,n=ndi.label(cand); edge=set(np.unique(np.r_[lb[0],lb[-1],lb[:,0],lb[:,-1]]))-{0}
    out=np.isin(lb,list(edge)); fg=~out
    # 線で囲まれた背景の抜け（脚の間など）
    sz=ndi.sum(cand,lb,range(1,n+1))
    for i,s in enumerate(sz,1):
        if i in edge or s<60: continue
        m=lb==i
        if np.abs(lab[m].mean(0)-bg).max()<2.2 and lab[m].std(0).max()<1.6: fg&=~m
    lb,n=ndi.label(fg); sz=ndi.sum(fg,lb,range(1,n+1)); fg=lb==(1+int(np.argmax(sz)))
    return fg
if __name__=='__main__':
    tiles=[]
    for k,c in C.items():
        im=cv2.imread(R+c['f'])
        res=[]
        for side in('front','back'):
            x0,y0,x1,y1=c[side]; p=im[y0:y1,x0:x1].copy()
            m=mask(p,c['tol'])
            if side=='front' and c['cut']:
                q=np.array(c['cut'])-[x0,y0]; z=np.zeros(m.shape,np.uint8); cv2.fillPoly(z,[q],1); m&=z==0
                lb,n=ndi.label(m); sz=ndi.sum(m,lb,range(1,n+1)); m=lb==(1+int(np.argmax(sz)))
            if c['floor']:
                m=m.copy(); 
                # 床の線（薄い横線）を外す
                m&=ndi.binary_opening(m,np.ones((5,1)))
                lb,n=ndi.label(m); sz=ndi.sum(m,lb,range(1,n+1)); m=lb==(1+int(np.argmax(sz)))
            np.savez(f'{k}_{side}.npz',img=p,m=m)
            v=p.copy(); v[~m]=(0,200,0); res.append(v)
        h=max(r.shape[0] for r in res); row=np.hstack([cv2.copyMakeBorder(r,0,h-r.shape[0],0,10,cv2.BORDER_CONSTANT) for r in res])
        tiles.append(cv2.resize(row,(int(row.shape[1]*700/h),700)))
    cv2.imwrite('cut.png',np.hstack(tiles))
