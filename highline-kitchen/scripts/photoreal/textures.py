# High-resolution surfaces: the company's own colour on scanned walnut grain, book-matched marble slabs, a polished marble floor.
exec(open('texlib.py').read())
rng=np.random.default_rng(7)
# ---- walnut CB-H13398: scanned grain, tone and contrast taken from the company's sample ----
ref=np.asarray(Image.open(os.path.join(os.environ.get('SITE','../..'),'public/img/materials/cb-h13398.jpg')).convert('RGB')).astype(np.float32)
w=np.rot90(np.asarray(Image.open('assets/walnut_veneer_02/Diffuse.jpg').convert('RGB')).astype(np.float32))
lum=w.mean(-1,keepdims=True); w=match(np.repeat(lum,3,-1)*.6+w*.4,ref,.95)
n=w.shape[0]; pores=np.repeat(noise(n,512,3)[::1],1,0); st=np.asarray(Image.fromarray((np.random.default_rng(5).random((n//24,n))*255).astype(np.uint8)).resize((n,n),Image.BICUBIC)).astype(np.float32)/255.
fine=(st-.5)*26; w=np.clip(w+fine[...,None]*np.array([1,.85,.7]),0,255); w=w-(w.reshape(-1,3).mean(0)-ref.reshape(-1,3).mean(0)); Image.fromarray(np.clip(w,0,255).astype(np.uint8)).save('gen/walnut.jpg',quality=95)
h=w.mean(-1); h=(h-h.min())/(h.max()-h.min()); Image.fromarray((h*255).astype(np.uint8)).save('gen/walnut_h.png')
dk=match(w,ref,1.)*np.array([.52,.47,.45]); Image.fromarray(np.clip(dk,0,255).astype(np.uint8)).save('gen/walnut_dark.jpg',quality=94)
# ---- marble ----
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
