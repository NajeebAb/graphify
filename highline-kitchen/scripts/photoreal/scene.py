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

exec(open('mats.py').read())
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
exec(open('lights.py').read()); exec(open('homelights.py').read())
bpy.context.view_layer.update(); book=0
for o in bpy.data.objects:
    if o.type!='MESH' or not o.name.startswith('x#'): continue
    q=[o.matrix_world@Vector(c) for c in o.bound_box]; x0,x1,h=min(v.x for v in q),max(v.x for v in q),max(v.z for v in q)
    if 7.99<x0<8.01 and 9.2<x1<9.4 and h>2.6 and min(v.y for v in q)>-.05: o.material_slots[0].material=M['greym']; book+=1
print('BOOK',book); assert book==1
bpy.ops.file.pack_all() if False else None
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f'home_{TIME}.blend'),compress=False)
print('SAVED',TIME,len(S.objects),'objects')
