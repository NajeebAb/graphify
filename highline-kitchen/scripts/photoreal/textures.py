# High-resolution surfaces: the company's own colour on scanned walnut grain, book-matched marble slabs, a polished marble floor.
import os
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
rng=np.random.default_rng(7)
def lin(a): a=a/255.; return np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
def srgb(a): a=np.clip(a,0,1); return np.where(a<=.0031308,a*12.92,1.055*a**(1/2.4)-.055)
def noise(n,cells,seed):
    r=np.random.default_rng(seed); g=r.random((cells,cells)).astype(np.float32)
    t=np.arange(n)/n*cells; i=t.astype(int); f=(t-i).astype(np.float32); f=f*f*f*(f*(f*6-15)+10); j=(i+1)%cells
    a=g[i][:,i]*(1-f)[None]+g[i][:,j]*f[None]; b=g[j][:,i]*(1-f)[None]+g[j][:,j]*f[None]; return a*(1-f)[:,None]+b*f[:,None]
def fbm(n,cells,seed,oct=6,gain=.5):
    s=np.zeros((n,n),np.float32); a=1; t=0
    for k in range(oct): s+=a*noise(n,cells*2**k,seed+k*17); t+=a; a*=gain
    return s/t
def warp(img,dx,dy):
    n=img.shape[0]; y,x=np.mgrid[0:n,0:n]; return img[(y+dy*n).astype(int)%n,(x+dx*n).astype(int)%n]
# ---- walnut CB-H13398: scanned grain, tone and contrast taken from the company's sample ----
def match(src,ref,contrast=1.):
    out=np.empty_like(src)
    for c in range(3): s,r=src[...,c],ref[...,c]; out[...,c]=(s-s.mean())/s.std()*r.std()*contrast+r.mean()
    return np.clip(out,0,255)
ref=np.asarray(Image.open(os.path.join(os.environ.get('SITE','../..'),'public/img/materials/cb-h13398.jpg')).convert('RGB')).astype(np.float32)
w=np.rot90(np.asarray(Image.open('assets/walnut_veneer_02/Diffuse.jpg').convert('RGB')).astype(np.float32))
lum=w.mean(-1,keepdims=True); w=match(np.repeat(lum,3,-1)*.6+w*.4,ref,.95)
n=w.shape[0]; pores=np.repeat(noise(n,512,3)[::1],1,0); st=np.asarray(Image.fromarray((np.random.default_rng(5).random((n//24,n))*255).astype(np.uint8)).resize((n,n),Image.BICUBIC)).astype(np.float32)/255.
fine=(st-.5)*26; w=np.clip(w+fine[...,None]*np.array([1,.85,.7]),0,255); w=w-(w.reshape(-1,3).mean(0)-ref.reshape(-1,3).mean(0)); Image.fromarray(np.clip(w,0,255).astype(np.uint8)).save('gen/walnut.jpg',quality=95)
h=w.mean(-1); h=(h-h.min())/(h.max()-h.min()); Image.fromarray((h*255).astype(np.uint8)).save('gen/walnut_h.png')
dk=match(w,ref,1.)*np.array([.52,.47,.45]); Image.fromarray(np.clip(dk,0,255).astype(np.uint8)).save('gen/walnut_dark.jpg',quality=94)
# ---- marble ----
def marble(n,seed,base,haze,vein,vein2,k=(1,2),big=.0050,calm=.0,rough=.47):
    """Veins run across the slab the way real calacatta does: each one is a line of a tilted plane that the stone has bent, so it can fork and fade but never curls into a loop."""
    y,x=(np.mgrid[0:n,0:n]/n).astype(np.float32); wl=fbm(n,2,seed,6,.52)-.5; wf=fbm(n,7,seed+9,6,.6)-.5
    img=np.ones((n,n,3),np.float32)*np.array(base,np.float32)
    along=noise(n,2,seed+71)
    def run(k,s,A,B,width,amp,lo,tint,halo=.3,soft=9):
        nonlocal img
        p0=k[0]*x+k[1]*y+A*(fbm(n,2,s,3,.5)-.5); p=p0+B*(fbm(n,8,s+5,7,rough)-.5)*(.5+noise(n,3,s+8))
        def away(p): q=np.gradient(p); return np.abs(p-np.round(p))/np.maximum(np.hypot(q[0],q[1])*n,np.hypot(*k)*.45)
        d=away(p); d0=d if rough>.6 else away(p0+B*(fbm(n,8,s+5,2,rough)-.5)*(.5+noise(n,3,s+8)))
        w=width*(.25+1.9*noise(n,6,s+3)**1.6); gate=np.clip((fbm(n,3,s+7,4)-lo)*6,0,1); side=np.where(p>np.round(p),1.,.45)
        core=np.exp(-(d/w)**1.15); h=np.exp(-d0/(w*soft))*side*halo; broken=.55+.45*np.clip((fbm(n,24,s+13,4,.6)-.36)*5,0,1)
        a=np.clip((core*broken+h)*gate*amp,0,.9)[...,None]; img=img*(1-a)+np.array(tint,np.float32)*a; return p,d,gate
    # soft grey clouds that follow the same direction
    kk=k; c=np.sin(2*np.pi*(kk[0]*x+kk[1]*y+1.1*(fbm(n,2,seed+3,6,.55)-.5)*2))*.5+.5; c=np.clip((c*.6+fbm(n,3,seed+5,6,.6)*.8-.62)*1.9,0,1); img+=(np.array(haze)-np.array(base))*(c[...,None]**1.4)*(.62-calm*.3)
    run(k,seed+11,1.5,.42,big,.88-calm*.25,.42,vein,.34,11)
    run((k[0]*2,k[1]*2),seed+23,1.7,.5,big*.45,.62-calm*.2,.47,vein2,.26,9)
    run((k[1]*2,-k[0]*2),seed+31,1.5,.6,big*.28,.42-calm*.15,.53,vein2,.15,8)
    run((k[0]*5,k[1]*5),seed+43,2.2,.9,big*.16,.34-calm*.1,.5,vein,.1,7)
    img+=((noise(n,n//3,seed+61)-.5)*.014)[...,None]; return np.clip(img,0,1)
if 1:
    gold=marble(3072,41,(.905,.89,.862),(.80,.775,.735),(.56,.45,.31),(.55,.51,.46)); Image.fromarray((gold*255).astype(np.uint8)).save('gen/marble_gold.jpg',quality=95)
    grey=marble(3072,77,(.90,.895,.88),(.76,.755,.74),(.40,.385,.37),(.56,.50,.42),k=(2,1),big=.0062); Image.fromarray((grey*255).astype(np.uint8)).save('gen/marble_grey.jpg',quality=95)
# ---- polished floor: 120 x 60 cm slabs cut from one stone, 1.5 mm joints; 4.8 m square repeat ----
st=marble(4096,133,(.875,.862,.84),(.79,.772,.742),(.60,.565,.52),(.66,.60,.52),k=(2,3),big=.0026,calm=.6,rough=.62)
N=6144; px=N/4.8; out=np.empty((N,N,3),np.float32); hgt=np.ones((N,N),np.float32)
for r in range(8):
    y0,y1=int(r*.6*px),int((r+1)*.6*px); shift=.6*(r%2)
    for c in range(-1,4):
        a0,a1=int((c*1.2+shift)*px),int(((c+1)*1.2+shift)*px); h_,w_=y1-y0,a1-a0; oy,ox=rng.integers(0,4096-h_-1),rng.integers(0,4096-w_-1); s=st[oy:oy+h_,ox:ox+w_]
        if rng.random()<.5: s=s[::-1,::-1]
        s=s*(1+(rng.random()-.5)*.045); xs=np.arange(a0,a1); k=(xs>=0)&(xs<N); out[y0:y1,xs[k]]=s[:,k]
        j=max(1,int(.0012*px)); 
        if 0<=a0<N: out[y0:y1,a0:a0+j+1]=.55; hgt[y0:y1,a0:a0+j+1]=0
    j=max(1,int(.0012*px)); out[y0:y0+j+1]=.55; hgt[y0:y0+j+1]=0
Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8)).save('gen/floor.jpg',quality=94); Image.fromarray((hgt*255).astype(np.uint8)).save('gen/floor_h.png')
g=Image.new('RGB',(1500,500)); [g.paste(Image.open(f'gen/{k}.jpg').resize((370,370)),(i*375,0)) for i,k in enumerate(('walnut','marble_gold','marble_grey','floor'))]; g.save('gen/_sheet.png')
