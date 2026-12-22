"""The garden seen through the windows of the live 3D: a real 360° photo, made small. SITE=<site folder> python web-garden.py (inside the Blender folder)
Brightened so the garden fills the picture; the viewer sets its strength."""
import bpy,os,numpy as np
from PIL import Image
i=bpy.data.images.load(os.path.abspath('assets/hdri/suburban_garden.exr')); w,h=i.size; a=np.empty(w*h*4,np.float32); i.pixels.foreach_get(a); a=a.reshape(h,w,4)[::-1,:,:3]
k=w//2048; a=a[:h//k*k,:w//k*k].reshape(h//k,k,w//k,k,3).mean((1,3)); lum=a.mean(-1)
print('size',w,h,'mean',a.mean((0,1)),'horizon band',a[380:640].mean((0,1)),'sky',a[60:380].mean((0,1)),'max',a.max(),'sun at',np.unravel_index(lum.argmax(),lum.shape))
v=a/.42; v=np.where(v<.7,v,.7+.3*(1-np.exp(-(v-.7)/.3)))  # roll the sun off softly
s=np.where(v<=.0031308,v*12.92,1.055*v**(1/2.4)-.055); im=Image.fromarray((s*255+.5).astype(np.uint8)); im.save(f"{os.environ['SITE']}/public/img/tex/garden.webp",quality=76,method=6); print(os.path.getsize(f"{os.environ['SITE']}/public/img/tex/garden.webp")//1024,'KB')
im.resize((1200,600)).save('../garden.jpg')
b=np.empty(w*h*4,np.float32); i.pixels.foreach_get(b); b=b.reshape(h,w,4)[::-1,:,:3][h//4:h*3//4]/.42; b=np.where(b<.7,b,.7+.3*(1-np.exp(-(b-.7)/.3)))  # sharper, and only 45 degrees up and down: what a window shows
s=np.where(b<=.0031308,b*12.92,1.055*b**(1/2.4)-.055); Image.fromarray((s*255+.5).astype(np.uint8)).save(f"{os.environ['SITE']}/public/img/tex/garden-band.webp",quality=62,method=6); print(os.path.getsize(f"{os.environ['SITE']}/public/img/tex/garden-band.webp")//1024,'KB band')
