# Surfaces only the designer's presets use: light oak in the company's colour, black and grey marble, concrete, and four floors.
exec(open('texlib.py').read())
SITE=os.environ.get('SITE','../..'); sample=lambda k: np.asarray(Image.open(os.path.join(SITE,f'public/img/materials/{k}.jpg')).convert('RGB')).astype(np.float32)
save=lambda a,n: Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).save('gen/'+n,quality=95)
hx=lambda h: np.array([int(h[i:i+2],16)/255 for i in (1,3,5)],np.float32)
only=os.environ.get('ONLY','').split(',') if os.environ.get('ONLY') else None; want=lambda k: only is None or k in only
veneer=np.asarray(Image.open('assets/oak_veneer_01/Diffuse.jpg').convert('RGB')).astype(np.float32)
if want('oak'):   # CB-U1362: scanned oak grain, tone and contrast from the sample
    ref=sample('cb-u1362'); l=veneer.mean(-1,keepdims=True); w=match(np.repeat(l,3,-1),ref,.92); n=w.shape[0]
    st=np.asarray(Image.fromarray((np.random.default_rng(5).random((n//30,n))*255).astype(np.uint8)).resize((n,n),Image.BICUBIC)).astype(np.float32)/255.
    pore=np.clip((st-.62)*4,0,1)*(.4+.6*fbm(n,5,8,3)); w=w-pore[...,None]*np.array([34,31,27]); w=w-(w.reshape(-1,3).mean(0)-ref.reshape(-1,3).mean(0)); save(w/255,'oak.jpg'); h=w.mean(-1); h=(h-h.min())/(h.max()-h.min()); Image.fromarray((h*255).astype(np.uint8)).save('gen/oak_h.png')
if want('marquina'):
    a=marble(3072,318,(.030,.030,.032),(.046,.046,.049),(.74,.72,.68),(.52,.50,.46),k=(1,2),big=.0030,calm=.1,rough=.52,halos=.10); b=marble(3072,352,(0,0,0),(0,0,0),(.60,.58,.55),(.40,.38,.36),k=(2,1),big=.0016,calm=.2,rough=.55,halos=.05); save(np.maximum(a,b*.8),'marquina.jpg')
def concrete(n,seed,base,depth=.10,holes=900):
    r=np.random.default_rng(seed); c=fbm(n,3,seed,7,.55)-.5; d=fbm(n,18,seed+5,5,.6)-.5; s=noise(n,n//4,seed+9)-.5; img=hx(base)*(1+(c*2.4*depth+d*depth*.9+s*.035)[...,None]); h=np.ones((n,n),np.float32)*(.8+.2*(noise(n,n//6,seed+3)-.5))
    for _ in range(holes):
        x,y=r.integers(6,n-6,2); q=r.uniform(.8,3.2); yy,xx=np.mgrid[-5:6,-5:6]; m=np.clip(q-np.hypot(xx,yy)+.5,0,1); img[y-5:y+6,x-5:x+6]*=(1-m*.35)[...,None]; h[y-5:y+6,x-5:x+6]*=1-m
    return np.clip(img,0,1),h
if want('concrete'): a,h=concrete(3072,17,'#a19e98'); save(a,'concrete.jpg'); Image.fromarray((h*255).astype(np.uint8)).save('gen/concrete_h.png')
if want('stonewall'): a,h=concrete(3072,23,'#b6b2ab',.13,260); save(a,'stonewall.jpg'); Image.fromarray((h*255).astype(np.uint8)).save('gen/stonewall_h.png')
def tiles(name,N,size,tw,th,pick,joint,gap=.0016,stagger=0.):
    """Tiles cut one by one from a bigger slab, laid with a fine joint; the height map lowers the joint. Repeats every `size` metres."""
    px=N/size; out=np.ones((N,N,3),np.float32)*np.array(joint,np.float32); hg=np.zeros((N,N),np.float32); g=max(1,round(gap*px/2)); rows,cols=round(size/th),round(size/tw)
    for r in range(rows):
        for c in range(cols):
            y0,y1=round(r*th*px)+g,round((r+1)*th*px)-g; x0,x1=round((c+stagger*(r%2))*tw*px)+g,round((c+1+stagger*(r%2))*tw*px)-g; t=pick(r,c,y1-y0,x1-x0); xs=np.arange(x0,x1)%N; out[y0:y1,xs]=t; hg[y0:y1,xs]=1
    save(out,name+'.jpg'); Image.fromarray((hg*255).astype(np.uint8)).save(f'gen/{name}_h.png')
def cutter(slab,seed,vary=.05):
    r=np.random.default_rng(seed); n=slab.shape[0]
    def pick(_r,_c,h,w): y,x=r.integers(0,n-h-1),r.integers(0,n-w-1); s=slab[y:y+h,x:x+w]; s=s[::-1,::-1] if r.random()<.5 else s; return s*(1+(r.random()-.5)*vary)
    return pick
if want('porcelain'): tiles('porcelain',4096,2.4,.6,.6,cutter(concrete(4096,71,'#a9a59e',.10,0)[0],3,.06),hx('#8a867f'))
if want('checker'):
    lt=cutter(marble(3072,401,(.885,.875,.855),(.78,.77,.75),(.55,.53,.50),(.62,.58,.52),k=(1,2),big=.0040,calm=.4),5,.04); dk=cutter(marble(3072,433,(.030,.030,.032),(.055,.055,.058),(.62,.60,.57),(.36,.35,.33),k=(2,1),big=.0020,calm=.5,halos=.06),6,.1); tiles('checker',4096,3.2,.4,.4,lambda r,c,h,w:(dk if (r+c)%2 else lt)(r,c,h,w),hx('#8f8a80'),.0014)
if want('travertine'):
    n=4096; r=np.random.default_rng(12); y=np.mgrid[0:n,0:n][0]/n; b=fbm(n,2,51,5)-.5; band=.5+.5*np.sin(2*np.pi*(y*17+b*3.2+(fbm(n,5,53,4)-.5)*1.6)); fine=np.asarray(Image.fromarray((r.random((n//3,24))*255).astype(np.uint8)).resize((n,n),Image.BICUBIC)).astype(np.float32)/255.; t=np.clip(band*.20+fine*.42+(fbm(n,5,57,6,.58)-.32)*1.0,0,1)
    s=hx('#c6ad87')*(1-t[...,None])+hx('#e6d8bf')*t[...,None]; pits=np.clip((noise(n,220,61)*.5+np.asarray(Image.fromarray((r.random((n//8,n//30))*255).astype(np.uint8)).resize((n,n),Image.BICUBIC)).astype(np.float32)/255.*.6-.885)*11,0,1)*np.clip((fbm(n,4,63,3)-.44)*7,0,1); s=s*(1-pits[...,None]*.24); tiles('travertine',4096,2.4,.6,.4,cutter(s,9,.08),hx('#b19f82'),.0018,.5)
if want('planks'):   # 20 cm oak boards of mixed lengths, each cut from the scanned veneer
    N,size=4096,3.6; px=N/size; r=np.random.default_rng(31); src=match(veneer,np.ones((4,4,3),np.float32)*hx('#c09a6e')*255+np.random.default_rng(1).normal(0,1,(4,4,3)),1.) if False else veneer*(hx('#bba489')*255/veneer.reshape(-1,3).mean(0)); src=np.rot90(np.asarray(Image.fromarray(np.clip(src,0,255).astype(np.uint8)).resize((round(1.5*px),)*2,Image.LANCZOS))).astype(np.float32)/255.; src=np.concatenate([src,src[:,::-1]],1); out=np.ones((N,N,3),np.float32)*hx('#4b3724'); hg=np.zeros((N,N),np.float32); rows=18
    for j in range(rows):
        y0,y1=round(j*N/rows)+1,round((j+1)*N/rows)-1; x=-r.integers(0,N//2); end=x+N
        while x<end:
            L=int(r.uniform(.9,1.9)*px); L=end-x if end-x-L<.5*px else L; L=min(L,src.shape[1]-2,end-x); a,b=r.integers(0,src.shape[0]-(y1-y0)),r.integers(0,src.shape[1]-L+1); t=src[a:a+y1-y0,b:b+L-2]; t=t[:,::-1] if r.random()<.5 else t; xs=np.arange(x+1,x+1+t.shape[1])%N; tone=1+(r.random()-.5)*.13; out[y0:y1,xs]=t*np.array([tone,tone*(1+(r.random()-.5)*.012),tone*(1+(r.random()-.5)*.025)]); hg[y0:y1,xs]=1; x+=L
    save(out,'planks.jpg'); Image.fromarray((hg*255).astype(np.uint8)).save('gen/planks_h.png')
n=[k for k in ('oak','marquina','concrete','stonewall','porcelain','checker','travertine','planks') if os.path.exists(f'gen/{k}.jpg')]; g=Image.new('RGB',(len(n)*400,400)); [g.paste(Image.open(f'gen/{k}.jpg').resize((400,400),Image.LANCZOS),(i*400,0)) for i,k in enumerate(n)]; g.save('gen/_styles.png')
