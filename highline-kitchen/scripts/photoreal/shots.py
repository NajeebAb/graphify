# python shots.py day|evening W samples exposure|- name[,name...]   -> d_<name>.png
import bpy,sys,os,time
from mathutils import Vector
VIEWS={'vtop':(45,(15.7,1.25,5.35),(16.6,.82,4.85)),'dress':(20,(15.4,1.5,4.3),(11.5,1.0,3.9)),'closet2':(18,(15.2,1.5,5.9),(13.0,1.1,.9)),'kitchen':(18,(5.1,1.45,6.6),(1.7,1.0,0.4)),'kclose':(28,(3.6,1.35,3.6),(1.5,1.1,.2)),'dining':(22,(4.9,1.5,3.4),(1.9,.75,6.0)),'living':(18,(9.9,1.4,6.4),(7.6,.95,1.0)),'sofa':(26,(6.6,1.35,1.6),(8.6,.6,4.9)),'tv':(24,(8.0,1.25,3.6),(8.0,1.15,0)),'closet':(17,(16.2,1.5,6.3),(13.0,1.1,.9)),'cclose':(28,(14.4,1.4,3.9),(12.2,1.15,.3)),'vanity':(26,(13.6,1.4,5.6),(16.8,1.0,4.4)),'entry':(22,(8.2,1.5,3.4),(9.0,1.1,7.2)),'counter':(35,(2.4,1.35,2.9),(1.2,.98,.4)),'island':(32,(4.3,1.25,4.0),(2.6,.85,2.2)),'window':(20,(4.6,1.5,2.6),(2.2,1.2,7.2))}
a=sys.argv[sys.argv.index('--')+1:]; T,w,n,ex=a[0],int(a[1]),int(a[2]),a[3]
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(f'home_{T}.blend')); S=bpy.context.scene; V=lambda p: Vector((p[0],-p[2],p[1]))
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera=cam; cam.data.clip_start=.02
if ex!='-': S.view_settings.exposure=float(ex)
S.render.resolution_x=w; S.render.resolution_y=int(w*.625); S.cycles.samples=n; S.render.image_settings.file_format='PNG'
for k in a[4].split(','):
    f,P,L=VIEWS[k]; cam.location=V(P); cam.rotation_euler=(V(L)-V(P)).to_track_quat('-Z','Y').to_euler(); cam.data.lens=f; S.render.filepath=os.path.abspath(f'{T[0]}_{k}.png'); t=time.time(); bpy.ops.render.render(write_still=True); print('SHOT',k,round(time.time()-t,1),'s',flush=True)
