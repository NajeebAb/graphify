# python depth.py outdir W   -> <name>.bin : distance (mm, uint16, W x W/2, top row first) from every tour point in every direction
import bpy,sys,os,math,time
import numpy as np
exec(open('points.py').read())
a=sys.argv[sys.argv.index('--')+1:]; out=a[0]; W=int(a[1]); os.makedirs(out,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('home_day.blend')); S=bpy.context.scene; r=S.render
for o in list(S.objects):   # see-through curtains and the glazing would hide the garden behind them
    if o.type=='LIGHT': bpy.data.objects.remove(o)
    elif o.type=='MESH' and any(s.material and s.material.name in ('hl.sheer',) for s in o.material_slots): bpy.data.objects.remove(o)
m=bpy.data.materials.new('dist'); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); cd=n.nodes.new('ShaderNodeCameraData'); em=n.nodes.new('ShaderNodeEmission'); o=n.nodes.new('ShaderNodeOutputMaterial'); n.links.new(cd.outputs['View Distance'],em.inputs[0]); n.links.new(em.outputs[0],o.inputs[0])
S.view_layers[0].material_override=m; S.world.node_tree.nodes['Background'].inputs[1].default_value=0
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera=cam; cam.data.type='PANO'; cam.data.clip_start=.02; cam.data.panorama_type='EQUIRECTANGULAR'
r.resolution_x=W*2; r.resolution_y=W; r.resolution_percentage=100; S.cycles.samples=1; S.cycles.use_denoising=False; S.cycles.use_adaptive_sampling=False; S.cycles.max_bounces=0; S.cycles.filter_width=.01
r.image_settings.file_format='OPEN_EXR'; r.image_settings.color_depth='32'; S.view_settings.view_transform='Raw'; S.view_settings.look='None'; S.view_settings.exposure=0; S.view_settings.use_white_balance=False
for k,(x,z) in PTS.items():
    cam.location=(x,-z,EYE); cam.rotation_euler=(math.pi/2,0,0); f=os.path.abspath(f'{out}/{k}.exr'); r.filepath=f; bpy.ops.render.render(write_still=True)
    im=bpy.data.images.load(f); im.colorspace_settings.name='Non-Color'; p=np.empty(W*2*W*4,np.float32); im.pixels.foreach_get(p); d=p.reshape(W,W*2,4)[::-1,:,0]; bpy.data.images.remove(im)
    d=np.where(d<.02,30.,d); d=np.minimum(d,30.); q=np.median(np.stack([d[0::2,0::2],d[1::2,0::2],d[0::2,1::2],d[1::2,1::2]]),0) if False else d[0::2,0::2]
    (np.round(q*1000).astype('<u2')).tofile(f'{out}/{k}.bin'); np.save(f'{out}/{k}.npy',d.astype(np.float32)); print('DEPTH',k,d.shape,round(float(d.min()),2),round(float(d.max()),2),flush=True)
