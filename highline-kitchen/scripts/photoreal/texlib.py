# Painting tools for the surfaces: tiling noise, bent veins, colour matching to a company sample. Run by textures.py and textures-styles.py.
import numpy as np
import os
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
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
def match(src,ref,contrast=1.):
    out=np.empty_like(src)
    for c in range(3): s,r=src[...,c],ref[...,c]; out[...,c]=(s-s.mean())/s.std()*r.std()*contrast+r.mean()
    return np.clip(out,0,255)
def marble(n,seed,base,haze,vein,vein2,k=(1,2),big=.0050,calm=.0,rough=.47,halos=1.):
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
        core=np.exp(-(d/w)**1.15); h=np.exp(-d0/(w*soft))*side*halo*halos; broken=.55+.45*np.clip((fbm(n,24,s+13,4,.6)-.36)*5,0,1)
        a=np.clip((core*broken+h)*gate*amp,0,.9)[...,None]; img=img*(1-a)+np.array(tint,np.float32)*a; return p,d,gate
    # soft grey clouds that follow the same direction
    kk=k; c=np.sin(2*np.pi*(kk[0]*x+kk[1]*y+1.1*(fbm(n,2,seed+3,6,.55)-.5)*2))*.5+.5; c=np.clip((c*.6+fbm(n,3,seed+5,6,.6)*.8-.62)*1.9,0,1); img+=(np.array(haze)-np.array(base))*(c[...,None]**1.4)*(.62-calm*.3)
    run(k,seed+11,1.5,.42,big,.88-calm*.25,.42,vein,.34,11)
    run((k[0]*2,k[1]*2),seed+23,1.7,.5,big*.45,.62-calm*.2,.47,vein2,.26,9)
    run((k[1]*2,-k[0]*2),seed+31,1.5,.6,big*.28,.42-calm*.15,.53,vein2,.15,8)
    run((k[0]*5,k[1]*5),seed+43,2.2,.9,big*.16,.34-calm*.1,.5,vein,.1,7)
    img+=((noise(n,n//3,seed+61)-.5)*.014)[...,None]; return np.clip(img,0,1)
