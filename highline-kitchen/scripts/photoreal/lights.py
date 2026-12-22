# sky, sun, lamps, strips, render settings
w=bpy.data.worlds.new('sky'); S.world=w; w.use_nodes=True; nt=w.node_tree; bg=nt.nodes['Background']
env=nt.nodes.new('ShaderNodeTexEnvironment'); env.image=bpy.data.images.load(os.path.abspath('assets/hdri/suburban_garden.exr')); mp=nt.nodes.new('ShaderNodeMapping'); tc=nt.nodes.new('ShaderNodeTexCoord')
nt.links.new(tc.outputs['Generated'],mp.inputs[0]); nt.links.new(mp.outputs[0],env.inputs[0]); cap=nt.nodes.new('ShaderNodeVectorMath'); cap.operation='MINIMUM'; cap.inputs[1].default_value=(.9,)*3 if EVE else (1e6,)*3; nt.links.new(env.outputs[0],cap.inputs[0]); dusk=nt.nodes.new('ShaderNodeVectorMath'); dusk.operation='MULTIPLY'; dusk.inputs[1].default_value=(.26,.42,.95) if EVE else (1,1,1); nt.links.new(cap.outputs[0],dusk.inputs[0]); nt.links.new(dusk.outputs[0],bg.inputs[0]); mp.inputs[2].default_value=(0,0,math.radians(SKY_ROT if 'SKY_ROT' in globals() else 0)); bg.inputs[1].default_value=0.34 if EVE else 5.2
def light(kind,loc,energy,color=(1,1,1),rot=None,name='l',**k):
    d=bpy.data.lights.new(name,kind); d.energy=energy; d.color=color
    for a,b in k.items(): setattr(d,a,b)
    o=bpy.data.objects.new(name,d); S.collection.objects.link(o); o.location=loc
    if rot is not None: o.rotation_euler=rot
    return o
if not EVE:
    sun=light('SUN',(8,-20,10),11,(1.,.92,.82),name='sun',angle=math.radians(.9)); d=Vector((.42,.80,-.50)).normalized(); sun.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
for wl in PLAN['walls']:   # portals: tell the renderer where daylight enters
    for op in wl['openings']:
        if op['kind']!='window': continue
        wd,ht=op['to']-op['from'],op['y1']-op['y0']; n=wl['normal'][1]; p=light('AREA',V((op['from']+op['to'])/2,(op['y0']+op['y1'])/2,wl['at']+n*.06),1,name='portal',shape='RECTANGLE',size=wd,size_y=ht); p.data.cycles.is_portal=True
        p.rotation_euler=(math.radians(90 if n<0 else -90)*-1,0,0) if False else (Vector((0,1 if n>0 else -1,0))).to_track_quat('-Z','Z').to_euler()
WL=(1.,.74,.47) if EVE else (1.,.80,.58)
for z in PLAN['zones']:
    wz=z['x1']-z['x0']
    for fx in (.2,.5,.8):
        for lz in (1.5,3.2,4.9): light('SPOT',V(z['x0']+wz*fx,CEIL-.012,lz),1.9 if EVE else 2.0,WL,(0,0,0),'down',spot_size=math.radians(78),spot_blend=.85,shadow_soft_size=.035)
for l in PLAN['lamps']: light('POINT',V(l['pos'][0],l['pos'][1]-.02,l['pos'][2]),11 if EVE else 3,WL,name='pendant',shadow_soft_size=.05)
for lx in (6.38,9.62): light('POINT',V(lx,.90,4.70),16 if EVE else 2.5,(1.,.74,.46),name='tablelamp',shadow_soft_size=.06)
for (fx,fz,sx,sy,e) in ((8.4,4.0,3.6,2.6,30 if not EVE else 3),(8.2,2.0,3.2,1.2,8 if not EVE else 1.2),(14.0,4.2,2.6,2.2,9 if not EVE else 2)):   # a photographer's soft fill: lights the room, never seen itself
    q=light('AREA',V(fx,CEIL-.35,fz),e,(1.,.93,.85) if not EVE else WL,(0,0,0),'fill',shape='RECTANGLE',size=sx,size_y=sy); q.visible_camera=False; q.visible_glossy=False; q.visible_transmission=False
for q in PLAN['strips']: light('AREA',V(q['pos'][0],q['pos'][1]-.004,q['pos'][2]),(14 if q['zone']=='closet' else 6.5)*q['len'] if EVE else (13 if q['zone']=='closet' else 3)*q['len'],WL,(0,0,0),'strip',shape='RECTANGLE',size=q['len'],size_y=.012)
for (x0,z0,x1,z1) in ((11.40,.62,11.40,3.2),(11.95,.30,14.75,.30)):   # lighting inside the wardrobes, just behind the glass
    n=5
    for i in range(n):
        x,z=x0+(x1-x0)*(i+.5)/n,z0+(z1-z0)*(i+.5)/n; light('AREA',V(x+(.40 if x0==x1 else 0),1.98,z+(0 if x0==x1 else .24)),1.7 if EVE else 2.1,WL,(0,0,0),'ward',shape='RECTANGLE',size=.02 if x0==x1 else .5,size_y=.5 if x0==x1 else .02,spread=math.radians(150))
r=S.render; r.engine='CYCLES'; c=S.cycles; c.device='CPU'; c.use_adaptive_sampling=True; c.adaptive_threshold=.02; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_input_passes='RGB_ALBEDO_NORMAL'
c.max_bounces=9; c.diffuse_bounces=5; c.glossy_bounces=5; c.transmission_bounces=6; c.transparent_max_bounces=16; c.sample_clamp_indirect=6; c.caustics_reflective=False; c.caustics_refractive=False; c.blur_glossy=.6; c.use_light_tree=True
S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'; S.view_settings.exposure=EXPOSURE if 'EXPOSURE' in globals() else (1.25 if EVE else .95)
r.use_persistent_data=True; vs=S.view_settings; vs.use_white_balance=True; vs.white_balance_temperature=5500 if EVE else 5750; vs.white_balance_tint=8
