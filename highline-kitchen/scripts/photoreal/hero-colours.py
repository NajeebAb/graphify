# The home page's kitchen in eight of the company's door colours. python hero-colours.py [width samples outdir]
# The numbers below are not the samples' own colours: they were tuned until the tall door, as rendered under this light,
# stood to the white door as each sample photo (public/img/materials) stands to the white sample.
import os,subprocess,sys
import numpy as np
from PIL import Image
W,SPP,OUT=(int(sys.argv[1]),sys.argv[2],sys.argv[3]) if len(sys.argv)>3 else (1440,'72','../../public/img/hero')
PLAIN={'cb-u645':'515648','al-white':'f0f0ee','al-coral-green':'7c9184','fb-ly018':'55606d','cb-u113':'dacaa5','cb-u999':'04060b'}
WOOD={'cb-h13398':('walnut',(.772,.611,.324)),'cb-u1362':('oak',(.852,.809,.677))} # texture, and its red/green/blue gain
VIEW=['fov=47','at=5.3,1.45,5.7','to=2.3,1.05,1.5','ev=1.15']
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); enc=lambda l:np.where(l<=.0031308,l*12.92,1.055*np.clip(l,1e-6,None)**(1/2.4)-.055)
def shoot(k,opt):
    png=f'out/hero-{k}.png'
    subprocess.run([sys.executable,'style.py','--','modern','day',png,str(W),str(W*3//4),SPP,f'cab={k}',*opt,*VIEW],check=True,stdout=subprocess.DEVNULL)
    im=Image.open(png).convert('RGB'); im.save(f'{OUT}/{k}.webp',quality=80,method=6); im.resize((800,600),Image.LANCZOS).save(f'{OUT}/{k}-m.webp',quality=78,method=6); print(k,flush=True)
os.makedirs('out',exist_ok=True); os.makedirs(OUT,exist_ok=True)
for k,h in PLAIN.items(): shoot(k,[f'hex={h}','fin=matte'])
for k,(tex,gain) in WOOD.items(): # the other pictures use these woods as they were scanned, so the scan is put back afterwards
    f=f'gen/{tex}.jpg'; scan=open(f,'rb').read()
    try:
        a=lin(np.asarray(Image.open(f).convert('RGB'))/255.)*gain; Image.fromarray((np.clip(enc(a),0,1)*255).astype(np.uint8)).save(f,quality=95); shoot(k,['hex=9a694c','wood=1'])
    finally: open(f,'wb').write(scan)
