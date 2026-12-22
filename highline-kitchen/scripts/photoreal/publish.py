# python3 publish.py [--stand-in]  -> joins band + caps of every finished photo and writes the web sizes
import os,sys,json
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
B=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(os.environ.get('SITE','../..'),'public/tour'); UP,DN=62,66
IDS='kitchen cook dining hall living tv closet island wardrobe vanity'.split()
def whole(f):
    band=Image.open(f).convert('RGB'); W=band.width; H=W//2; full=Image.new('RGB',(W,H)); y0=round(H*(.5-UP/180)); 
    k=f[:-4]; t,b=(Image.open(k+x).convert('RGB') for x in ('_top.png','_bot.png'))
    s=W/t.width; T=t.resize((W,round(t.height*s)),Image.LANCZOS); D=b.resize((W,round(b.height*s)),Image.LANCZOS); B=np.asarray(band,np.float32)
    # where both pictures show the same strip, bring the small one to the band's tone and fade across the whole strip
    nt=T.height-y0; nb=y0+band.height-(H-D.height)
    def tone(big,small,rows,flip): # tone correction that follows the light around the room at the join and evens out toward the pole
        r=(big.mean(0)+1)/(small.mean(0)+1); n=W//10|1; k=np.hanning(n+2)[1:-1]; k/=k.sum(); r=np.stack([np.convolve(np.concatenate([c[-n:],c,c[:n]]),k,'same')[n:-n] for c in r.T],1); r=np.clip(r,.85,1.18); m=r.mean(0)
        f=np.linspace(0,1,rows)[:,None,None]; f=f[::-1] if flip else f; return m+(r[None]-m)*f
    T=np.asarray(T,np.float32); D=np.asarray(D,np.float32); T=T*tone(B[:nt],T[-nt:],T.shape[0],False); D=D*tone(B[-nb:],D[:nb],D.shape[0],True)
    out=np.zeros((H,W,3),np.float32); out[y0:y0+band.height]=B; out[:y0]=T[:y0]; out[y0+band.height:]=D[-(H-y0-band.height):]
    ease=lambda n:(lambda r:r*r*(3-2*r))(np.linspace(0,1,n))[:,None,None]
    out[y0:y0+nt]=T[-nt:]*(1-ease(nt))+B[:nt]*ease(nt); out[y0+band.height-nb:y0+band.height]=B[-nb:]*(1-ease(nb))+D[:nb]*ease(nb)
    return Image.fromarray(np.clip(out+.5,0,255).astype(np.uint8))
def out(im,mood,k):
    for d,w,q in (('xl',im.width,90),('l',4096,88),('s',1024,72)):
        p=f'{OUT}/{d}/{mood}_{k}.webp'; os.makedirs(os.path.dirname(p),exist_ok=True); (im if im.width==w else im.resize((w,w//2),Image.LANCZOS)).save(p,'WEBP',quality=q,method=5)
if __name__=='__main__':
    tot=0
    for mood in ('day','evening'):
        for k in IDS:
            f=f'{B}/full/{mood}_{k}.png'; p=f'{OUT}/xl/{mood}_{k}.webp'
            if os.path.exists(f) and (not os.path.exists(p) or os.path.getmtime(p)<os.path.getmtime(f)): out(whole(f),mood,k); print('published',mood,k,os.path.getsize(p)//1024,'KB',flush=True)
