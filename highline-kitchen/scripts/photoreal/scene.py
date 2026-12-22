# Builds the photoreal home from the site's own geometry. python scene.py day|evening  ->  home_<time>.blend
import bpy,sys,os,json,math,re,random
from mathutils import Vector,Matrix
ROOT=os.path.dirname(os.path.abspath(__file__)); os.chdir(ROOT)
TIME=sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else 'day'; EVE=TIME=='evening'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module='io_scene_gltf2')
S=bpy.context.scene; PLAN=json.load(open('plan.json')); D=PLAN['size']['D']; W=PLAN['size']['W']; CEIL=2.75
bpy.ops.import_scene.gltf(filepath='home.glb')
bpy.context.view_layer.update()
OBJ=[o for o in S.objects if o.type=='MESH']
MW={o:o.matrix_world.copy() for o in OBJ}
for o in OBJ:   # bake every transform: world-space materials then know which way each face points
    o.data=o.data.copy(); o.data.transform(MW[o]); o.parent=None; o.matrix_world=Matrix()
    if MW[o].determinant()<0: o.data.flip_normals()
for o in [o for o in S.objects if o.type!='MESH']: bpy.data.objects.remove(o)
random.seed(4)
for o in list(OBJ):
    vs=o.data.vertices; lo=[min(v.co[i] for v in vs) for i in range(3)]; hi=[max(v.co[i] for v in vs) for i in range(3)]
    if 'x.34302c' in (o.material_slots[0].material.name if o.material_slots else ''): OBJ.remove(o); bpy.data.objects.remove(o); continue
    o.pass_index=int(abs(round((lo[0]+hi[0])*6.6)*131+round((lo[1]+hi[1])*6.6)*37))%997   # one column of fronts = one strip of veneer, so the grain runs on from drawer to drawer
    if min(h-l for h,l in zip(hi,lo))<.002: continue
    g=[random.uniform(.00002,.00028) for _ in range(3)]          # no two joined parts share exactly the same plane (coincident faces render black)
    for v in vs:
        for i in range(3): v.co[i]+=g[i]*((v.co[i]-lo[i])/(hi[i]-lo[i])*2-1)
def V(x,y,z): return Vector((x,-z,y))           # site coordinates (y up) -> Blender (z up)
tag=lambda o: o.name.split('#')[0]

# ------------------------------------------------------------------ materials
class N:
    """Small helper around a node tree."""
    def __init__(s,m): m.use_nodes=True; s.m=m; s.t=m.node_tree; s.t.nodes.clear(); s.out=s.t.nodes.new('ShaderNodeOutputMaterial')
    def n(s,kind,**k):
        x=s.t.nodes.new('ShaderNode'+kind); i=k.pop('i',{})
        for a,b in k.items(): setattr(x,a,b)
        for a,b in i.items(): s.put(x.inputs[a],b)
        return x
    def put(s,inp,v):
        if isinstance(v,bpy.types.NodeSocket): s.t.links.new(v,inp)
        elif isinstance(v,bpy.types.Node): s.t.links.new(v.outputs[0],inp)
        else: inp.default_value=(*v,1) if isinstance(v,(tuple,list)) and len(v)==3 and inp.type=='RGBA' else v
IMG={}
def image(p,data=False):
    k=(p,data)
    if k not in IMG:
        i=bpy.data.images.load(os.path.abspath(p),check_existing=False); 
        if data: i.colorspace_settings.name='Non-Color'
        IMG[k]=i
    return IMG[k]
def hexc(h): h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]; return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)
def coords(b,scale,jitter=0,rot=0,obj=False):
    """World-space box mapping in metres, so grain and weave keep their true size on every part."""
    p=b.n('TexCoord').outputs['Object'] if obj else b.n('NewGeometry').outputs['Position']
    if jitter:
        r=b.n('Math',operation='FRACT',i={0:b.n('Math',operation='MULTIPLY',i={0:b.n('ObjectInfo').outputs['Object Index'],1:.3719}).outputs[0]}).outputs[0]; c=b.n('CombineXYZ',i={0:b.n('Math',operation='MULTIPLY',i={0:r,1:jitter}),1:b.n('Math',operation='MULTIPLY',i={0:r,1:jitter*1.7}),2:b.n('Math',operation='MULTIPLY',i={0:r,1:jitter*2.3})}); p=b.n('VectorMath',operation='ADD',i={0:p,1:c}).outputs[0]
    return b.n('Mapping',i={0:p,2:(0,0,rot),3:(1/scale,)*3}).outputs[0]
def tex(b,path,vec,data=False): t=b.n('TexImage',image=image(path,data),projection='BOX',projection_blend=.0 if 'floor' in path else .02); b.put(t.inputs[0],vec); return t.outputs[0]
def edge(b,r=.0012,normal=None):
    # every real edge is slightly rounded and catches a line of light
    x=b.n('Bevel',samples=4,i={0:r})
    if normal is not None: b.put(x.inputs[1],normal)
    return x.outputs[0]

def surface(name,color,rough=.4,bump=None,bev=.0012,**k):
    """color: tuple or a function(b)->socket; bump: function(b)->(height socket, strength, distance)."""
    m=bpy.data.materials.new(name); b=N(m); p=b.n('BsdfPrincipled')
    b.put(p.inputs['Base Color'],color(b) if callable(color) else color); b.put(p.inputs['Roughness'],rough(b) if callable(rough) else rough)
    nrm=None
    if bump: h,st,di=bump(b); nrm=b.n('Bump',i={'Strength':st,'Distance':di,'Height':h}).outputs[0]
    if bev: nrm=edge(b,bev,nrm)
    if nrm is not None: b.put(p.inputs['Normal'],nrm)
    for a,v in k.items(): b.put(p.inputs[a.replace('_',' ')],v(b) if callable(v) else v)
    b.put(b.out.inputs[0],p); return m
def noise(b,scale,detail=3,rough=.5,vec=None): x=b.n('TexNoise',i={'Scale':scale,'Detail':detail,'Roughness':rough}); b.put(x.inputs['Vector'],vec if vec is not None else b.n('NewGeometry').outputs['Position']); return x.outputs[0]
def ramp(b,v,a,c): return b.n('MapRange',i={0:v,1:0.,2:1.,3:a,4:c}).outputs[0]
def wood(name,img,scale=1.3,rough=(.34,.50),jitter=7.3,bev=.0010,coat=0.,tint=None):
    def col(b):
        t=tex(b,img,coords(b,scale,jitter)); return t if not tint else b.n('HueSaturation',i={0:tint[0],1:tint[1],2:tint[2],4:t}).outputs[0]
    return surface(name,col,lambda b: ramp(b,tex(b,'gen/walnut_h.png',coords(b,scale,jitter),True),rough[1],rough[0]),lambda b:(tex(b,'gen/walnut_h.png',coords(b,scale,jitter),True),.22,.0012),bev,Coat_Weight=coat,Coat_Roughness=.18)
def stone(name,img,scale=2.6,rough=.09,jitter=3.1,bev=.0022): return surface(name,lambda b:tex(b,img,coords(b,scale,jitter)),lambda b:ramp(b,noise(b,9,4),rough*.7,rough*1.5),None,bev,Specular_IOR_Level=.55)
def paint(name,c,rough=.62): return surface(name,lambda b:b.n('MixRGB',i={0:ramp(b,noise(b,.7,2),0,.35),1:c,2:tuple(x*.965 for x in c)}).outputs[0],rough,lambda b:(noise(b,420,2,.6),.10,.0006),0)
def fabric(name,c,weave='assets/rough_linen',size=.27,rough=.92,depth=.55,vary=.16,sheen=.35,obj=False):
    """Woven cloth: scanned weave for relief and thread-to-thread shade, any dye."""
    def col(b):
        l=b.n('RGBToBW',i={0:tex(b,weave+'/Diffuse.jpg',coords(b,size,0,0,obj))}).outputs[0]; f=ramp(b,l,1-vary*1.8,1+vary*1.6); cl=ramp(b,noise(b,5,3),.95,1.04)
        return b.n('MixRGB',blend_type='MULTIPLY',i={0:1.,1:c,2:b.n('Math',operation='MULTIPLY',i={0:f,1:cl}).outputs[0]}).outputs[0]
    return surface(name,col,rough,lambda b:(tex(b,weave+'/Displacement.jpg' if os.path.exists(weave+'/Displacement.jpg') else weave+'/Displacement.png',coords(b,size,0,0,obj),True),depth,.0016),0,Sheen_Weight=sheen,Sheen_Roughness=.4)
def metal(name,c,rough=.28,brushed=False,bev=.0008): return surface(name,c,(lambda b:ramp(b,b.n('TexNoise',i={'Vector':b.n('Mapping',i={0:b.n('NewGeometry').outputs['Position'],3:(3,3,900)}).outputs[0],'Scale':1.,'Detail':2.}).outputs[0],rough*.75,rough*1.5)) if brushed else rough,None,bev,Metallic=1.)
def glow(name,c,power):
    m=bpy.data.materials.new(name); b=N(m); e=b.n('Emission',i={0:c,1:power}); b.put(b.out.inputs[0],e); return m
def pane(name,tint=(.97,.985,.98),refl=1.,rough=0.):
    """Architectural glass: light passes straight through, the surface mirrors more at grazing angles."""
    m=bpy.data.materials.new(name); b=N(m); f=b.n('Fresnel',i={0:1.5}); k=b.n('Math',operation='MULTIPLY',i={0:f,1:refl}); g=b.n('BsdfGlossy',i={0:(1,1,1),'Roughness':rough}); t=b.n('BsdfTransparent',i={0:tint}); x=b.n('MixShader',i={0:k,1:t,2:g}); b.put(b.out.inputs[0],x); return m
def sheer(name,c=(.93,.92,.90),open_=.42):
    m=bpy.data.materials.new(name); b=N(m); d=b.n('BsdfDiffuse',i={0:c}); t=b.n('BsdfTranslucent',i={0:c}); a=b.n('MixShader',i={0:.55,1:d,2:t}); w=b.n('BsdfTransparent',i={0:(1,1,1)}); x=b.n('MixShader',i={0:1-open_,1:w,2:a}); b.put(b.out.inputs[0],x); return m
WARM=(1.,.78,.54); K=2700
M={}
M['walnut']=wood('hl.walnut','gen/walnut.jpg',tint=(.498,.88,1.0)); M['walnutdark']=wood('hl.walnutdark','gen/walnut_dark.jpg',1.1,tint=(.5,.88,1.05))
M['oak']=surface('hl.oak',lambda b:tex(b,'assets/oak_veneer_01/Diffuse.jpg',coords(b,1.5,5)),.45,lambda b:(tex(b,'assets/oak_veneer_01/Rough.jpg',coords(b,1.5,5),True),.12,.0008))
M['gold']=stone('hl.marblegold','gen/marble_gold.jpg',2.9,jitter=0); M['grey']=stone('hl.marblegrey','gen/marble_grey.jpg',2.7,jitter=0); M['greys']=stone('hl.marblegrey2','gen/marble_grey.jpg',1.6)
M['floor']=surface('hl.floor',lambda b:tex(b,'gen/floor.jpg',coords(b,4.8)),lambda b:ramp(b,noise(b,3,5),.045,.13),lambda b:(tex(b,'gen/floor_h.png',coords(b,4.8),True),.35,.0010),0,Specular_IOR_Level=.5)
M['parquet']=surface('hl.parquet',lambda b:b.n('HueSaturation',i={0:.5,1:.92,2:1.12,4:tex(b,'assets/herringbone_parquet/Diffuse.jpg',coords(b,3.4))}).outputs[0],lambda b:ramp(b,tex(b,'assets/herringbone_parquet/Rough.jpg',coords(b,3.4),True),.16,.52),lambda b:(tex(b,'assets/herringbone_parquet/Displacement.jpg' if os.path.exists('assets/herringbone_parquet/Displacement.jpg') else 'assets/herringbone_parquet/Displacement.png',coords(b,3.4),True),.35,.0012),0)
M['wallw']=paint('hl.wallw',hexc('#ece6dc')); M['wallk']=paint('hl.wallk',hexc('#efeae1')); M['ceil']=paint('hl.ceil',hexc('#f5f3ee'),.8); M['trim']=surface('hl.trim',hexc('#f3f1ec'),.32); M['door']=surface('hl.door',hexc('#ece8e0'),.36)
M['black']=surface('hl.black',(.012,.012,.013),.34,lambda b:(noise(b,900,2),.10,.0002),.0010); M['blackmetal']=metal('hl.blackmetal',(.035,.034,.034),.36); M['handle']=metal('hl.handle',(.30,.27,.235),.27,True)
M['brass']=metal('hl.brass',(.78,.55,.27),.24,True); M['chrome']=metal('hl.chrome',(.86,.86,.86),.07); M['steel']=metal('hl.steel',(.56,.55,.54),.24,True); M['darksteel']=metal('hl.darksteel',(.10,.10,.105),.28,True)
M['blackglass']=surface('hl.blackglass',(.006,.006,.007),.035,None,.0012,Specular_IOR_Level=.6); M['mirror']=metal('hl.mirror',(.93,.94,.94),.004,bev=0)
M['sofa']=fabric('hl.sofa',hexc('#d8cfc1'),'assets/poly_wool_herringbone',.27,depth=.8); M['linen']=fabric('hl.linen',hexc('#e2d8c9')); M['boucle']=fabric('hl.boucle',hexc('#ece5da'),'assets/knitted_fleece',.30,depth=1.,vary=.10); M['drape']=fabric('hl.drape',hexc('#c9bba6'),vary=.10,depth=.4); M['sheer']=sheer('hl.sheer')
M['rust']=fabric('hl.rust',hexc('#8f6350')); M['green']=fabric('hl.green',hexc('#4d5d4e')); M['cream']=fabric('hl.cream',hexc('#e9dfce')); M['mustard']=fabric('hl.mustard',hexc('#b99a68'))
M['ceramic']=surface('hl.ceramic',(.80,.77,.72),.24,None,.002,Coat_Weight=.4,Coat_Roughness=.08); M['ceramicdark']=surface('hl.ceramicdark',(.05,.047,.043),.38,lambda b:(noise(b,160,3),.12,.0006),.002)
M['glass']=pane('hl.glass'); M['wglass']=pane('hl.wglass',(.90,.90,.895),1.1); M['leather']=surface('hl.leather',hexc('#8a5a38'),.42,lambda b:(tex(b,'assets/brown_leather/Displacement.jpg' if os.path.exists('assets/brown_leather/Displacement.jpg') else 'assets/brown_leather/Displacement.png',coords(b,.5),True),.4,.0008),.001)
M['opal']=glow('hl.opal',WARM,4.5 if EVE else 2.6); M['led']=glow('hl.led',WARM,8 if EVE else 9); M['spot']=glow('hl.spot',WARM,30); M['page']=surface('hl.page',(.80,.75,.66),.9,lambda b:(b.n('TexWave',bands_direction='Z',i={'Scale':260.,0:b.n('NewGeometry').outputs['Position']}).outputs[0],.5,.0006),0); M['trimring']=surface('hl.ring',(.85,.84,.82),.35)
RULES=[ # first match wins; matched against the site's own material name
 (r'\.fm\.led|\.led$','led'),(r'\.spot$','spot'),(r'spotRing','trimring'),(r'\.bulb|\.opal','opal'),
 (r'(kitchen|closet)\.front','walnut'),(r'living\.front','walnut'),(r'living\.accent|closet\.accent','walnutdark'),(r'darkWood|fm\.walnut','walnutdark'),(r'\.oak$','oak'),
 (r'map6','floor'),(r'map10','parquet'),(r'map0\.7$','grey'),(r'fm\.marble','greys'),(r'^x\.ffffff\.map(0|1\.[45])','gold'),
 (r'kitchen\.wall|closet\.wall$','wallk'),(r'living\.wall','wallw'),(r'skirting|f4f2ee','trim'),(r'efece6','door'),(r'efebe4|d8d1c6','wallk'),(r'34302c','black'),(r'gypsum|f6f4ef','ceil'),(r'bulkhead','wallk'),
 (r'\.frame$|plinth|\.toe$|fm\.black|1b1b1c','black'),(r'wframe|stoolLeg','blackmetal'),(r'\.handle','handle'),(r'fm\.brass','brass'),(r'chrome|c9ccd0','chrome'),(r'brushed','steel'),(r'darkSteel|77736d','darksteel'),(r'blackGlass|060607|0d0d0e|display','blackglass'),(r'mirror','mirror'),
 (r'closet\.clearGlass','wglass'),(r'clearGlass','glass'),(r'sheer','sheer'),(r'drape','drape'),(r'fm\.sofa','sofa'),(r'boucle|velvet','boucle'),(r'fm\.linen|closet\.fabric|kitchen\.fabric','linen'),(r'pillows0','rust'),(r'pillows1','cream'),(r'pillows2','green'),(r'pillows3','mustard'),
 (r'leather','leather'),(r'ceramicDark','ceramicdark'),(r'ceramic|lacquer','ceramic'),(r'fm\.paper','page'),(r'shade','linen')]
CLOTHES={'8c7b69','f6f3ee','a8a29a','6f7f8f','ece6dc','5b4a3c','c8b49b','3e3b38'}
left={}
for o in OBJ:
    for s in o.material_slots:
        k=re.sub(r'\.\d{3}$','',s.material.name)
        if k.startswith('hl.'): continue
        for r,t in RULES:
            if re.search(r,k): s.material=M[t]; break
        else:
            h=k.split('.')[-1]
            if h in CLOTHES: M.setdefault('c'+h,fabric('hl.c'+h,hexc(h),vary=.12)); s.material=M['c'+h]
            else: left[k]=left.get(k,0)+1
print('KEPT',left)
# the TV wall: the right-hand slab is the left one opened like a book, so the veins meet at the joint (x = 8 m)
M['greym']=surface('hl.marblegreym',lambda b:tex(b,'gen/marble_grey.jpg',b.n('Mapping',i={0:b.n('VectorMath',operation='ADD',i={0:b.n('VectorMath',operation='MULTIPLY',i={0:b.n('NewGeometry').outputs['Position'],1:(-1,1,1)}).outputs[0],1:(16,0,0)}).outputs[0],3:(1/2.7,)*3}).outputs[0]),lambda b:ramp(b,noise(b,9,4),.063,.135),None,.0022,Specular_IOR_Level=.55)
exec(open('furnish.py').read())
exec(open('lights.py').read())
bpy.context.view_layer.update(); book=0
for o in bpy.data.objects:
    if o.type!='MESH' or not o.name.startswith('x#'): continue
    q=[o.matrix_world@Vector(c) for c in o.bound_box]; x0,x1,h=min(v.x for v in q),max(v.x for v in q),max(v.z for v in q)
    if 7.99<x0<8.01 and 9.2<x1<9.4 and h>2.6 and min(v.y for v in q)>-.05: o.material_slots[0].material=M['greym']; book+=1
print('BOOK',book); assert book==1
bpy.ops.file.pack_all() if False else None
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f'home_{TIME}.blend'),compress=False)
print('SAVED',TIME,len(S.objects),'objects')
