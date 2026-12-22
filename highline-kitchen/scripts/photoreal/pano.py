# python pano.py day|evening W samples outdir name[,name]   -> 360 photos (equirectangular; centre of the image looks at the back wall)
import bpy,sys,os,time,math
from mathutils import Vector
exec(open('points.py').read()) #{'kitchen':(4.75,3.75),'cook':(2.6,1.25),'dining':(4.95,5.85),'hall':(6.05,5.8),'living':(8.75,5.85),'tv':(8.0,1.6),'closet':(12.75,6.0),'island':(13.35,3.75),'wardrobe':(12.42,1.36),'vanity':(15.25,3.95)}
a=sys.argv[sys.argv.index('--')+1:]; T,w,n,out=a[0],int(a[1]),int(a[2]),a[3]; opt=a[5].split(',') if len(a)>5 else []
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(f'home_{T}.blend')); S=bpy.context.scene; os.makedirs(out,exist_ok=True)
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera=cam; cam.data.type='PANO'; cam.data.clip_start=.02
(cam.data if hasattr(cam.data,'panorama_type') else cam.data.cycles).panorama_type='EQUIRECTANGULAR'
S.render.resolution_x=w; S.render.resolution_y=w//2; S.cycles.samples=n
for q in opt:
    if q.startswith('t='): S.cycles.adaptive_threshold=float(q[2:])
    if q=='nobevel':
        for m in bpy.data.materials:
            if m.node_tree:
                for x in [x for x in m.node_tree.nodes if x.type=='BEVEL']:
                    src=x.inputs[1].links[0].from_socket if x.inputs[1].links else None; dst=[k.to_socket for k in x.outputs[0].links]; m.node_tree.nodes.remove(x)
                    for d in dst:
                        if src: m.node_tree.links.new(src,d)
    if q.startswith('b='): S.cycles.max_bounces=int(q[2:]); S.cycles.diffuse_bounces=min(4,int(q[2:]))
S.render.image_settings.file_format='PNG'
BAND=[q for q in opt if q.startswith('band=')]
if BAND: up,dn=map(float,BAND[0][5:].split('/')); S.render.use_border=True; S.render.use_crop_to_border=True; S.render.border_min_x=0; S.render.border_max_x=1; S.render.border_max_y=.5+up/180; S.render.border_min_y=.5-dn/180
S.render.use_persistent_data=True   # only the camera moves between photos
CAPS=[q for q in opt if q.startswith('caps=')]
def shoot(f,w,up,dn,n): # one horizontal band of the sphere, from dn degrees below the horizon to up degrees above it
    S.render.resolution_x=w; S.render.resolution_y=w//2; S.cycles.samples=n; S.render.use_border=S.render.use_crop_to_border=True; S.render.border_min_x=0; S.render.border_max_x=1; S.render.border_max_y=.5+up/180; S.render.border_min_y=.5+dn/180; S.render.filepath=f; bpy.ops.render.render(write_still=True)
for k in a[4].split(','):
    f=os.path.abspath(f'{out}/{T}_{k}.png')
    if os.path.exists(f) and w>2000: continue
    x,z=PTS[k]; cam.location=(x,-z,EYE); cam.rotation_euler=(math.pi/2,0,0); t=time.time()
    if CAPS: # the ceiling and floor caps are stretched by the projection anyway, so they are taken smaller, with six degrees shared with the band for an invisible join; the finished band is written last and marks the photo as done
        cw=int(CAPS[0][5:])
        for g,hi,lo in (('_top',90,up-6),('_bot',-dn+6,-90)): # a cap left by an interrupted run is kept when it belongs to this scene
            q=f[:-4]+g+'.png'
            if not (os.path.exists(q) and os.path.getmtime(q)>os.path.getmtime(f'home_{T}.blend')): shoot(q[:-4]+'_tmp.png',cw,hi,lo,32); os.replace(q[:-4]+'_tmp.png',q)
        shoot(f[:-4]+'_tmp.png',w,up,-dn,n); os.replace(f[:-4]+'_tmp.png',f)
    else: S.render.filepath=f; bpy.ops.render.render(write_still=True)
    print('PANO',T,k,w,n,opt,round(time.time()-t,1),'s',flush=True)
