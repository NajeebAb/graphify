# One designer preset as a photograph. python style.py -- <id> day|evening <out.png> <width> <height> <samples> [name=value ...]
# id: modern classic neoclassic minimal wood luxury tv-walnut tv-marble tv-slats tv-white (exported by export-styles.cjs)
import bpy,sys,os,json,math,re,random,time
from mathutils import Vector,Matrix
ROOT=os.path.dirname(os.path.abspath(__file__)); os.chdir(ROOT)
ID,TIME,OUT,RW,RH,SPP,*OPT=sys.argv[sys.argv.index('--')+1:]; OPT=dict(o.split('=') for o in OPT); EVE=TIME=='evening'; TV=ID.startswith('tv-')
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='io_scene_gltf2')
S=bpy.context.scene; J=json.load(open(f'styles/{ID}.json')); ST=J['style']; DS=J['design']; CEIL=2.75; RX,RZ=6.9,7.2
bpy.ops.import_scene.gltf(filepath=f'styles/{ID}.glb'); bpy.context.view_layer.update()
OBJ=[o for o in S.objects if o.type=='MESH']; MW={o:o.matrix_world.copy() for o in OBJ}
for o in OBJ:
    o.data=o.data.copy(); o.data.transform(MW[o]); o.parent=None; o.matrix_world=Matrix()
    if MW[o].determinant()<0: o.data.flip_normals()
for o in [o for o in S.objects if o.type!='MESH']: bpy.data.objects.remove(o)
random.seed(4)
def V(x,y,z): return Vector((x,-z,y))           # site coordinates (y up) -> Blender (z up)
tag=lambda o: o.name.split('#')[0]
for o in OBJ:
    vs=o.data.vertices; lo=[min(v.co[i] for v in vs) for i in range(3)]; hi=[max(v.co[i] for v in vs) for i in range(3)]
    o.pass_index=int(abs(round((lo[0]+hi[0])*6.6)*131+round((lo[1]+hi[1])*6.6)*37))%997
    if min(h-l for h,l in zip(hi,lo))<.002: continue
    g=[random.uniform(.00002,.00028) for _ in range(3)]
    for v in vs:
        for i in range(3): v.co[i]+=g[i]*((v.co[i]-lo[i])/(hi[i]-lo[i])*2-1)
exec(open('mats.py').read()); exec(open('parts.py').read())

# ------------------------------------------------------------ this preset's own surfaces
if 'cab' in OPT: DS['cabinet']=OPT['cab']; J['color']='#'+OPT['hex']; J['wood']=OPT.get('wood')=='1'; ST['finish']=OPT.get('fin','satin') # another door colour (hero-colours.py)
C=hexc(J['color']); FIN=ST['finish']; HC=ST['handleColor']
def lacquer(name,c,rough,coat): return surface(name,lambda b:b.n('MixRGB',i={0:ramp(b,noise(b,1.1,2),0,.3),1:c,2:tuple(x*.975 for x in c)}).outputs[0],lambda b:ramp(b,noise(b,26,3),rough*.85,rough*1.2),lambda b:(noise(b,260,2,.5),.05,.0005),.0014,Coat_Weight=coat,Coat_Roughness=.05)
if J['wood']: M['front']={'cb-h13398':lambda:M['walnut'],'cb-u1362':lambda:wood('hl.oakfront','gen/oak.jpg',1.35,height='gen/oak_h.png')}[DS['cabinet']]()
else: M['front']=lacquer('hl.front',tuple(max(x,.010)*.94 for x in C),{'gloss':.20,'satin':.36,'matte':.46}.get(FIN,.4),{'gloss':.55,'satin':.12}.get(FIN,0.))
M['metal']=M['steel'] if HC=='#b9bcc0' else M['blackmetal'] if HC in('#1b1b1b','#222222') else metal('hl.brass2',(.80,.58,.30) if HC!='#b08d57' else (.62,.43,.22),.22,True)
CT=DS.get('counter','')
M['counter']={'calacatta':lambda:M['gold'],'carrara':lambda:surface('hl.carrara',lambda b:b.n('HueSaturation',i={0:.5,1:.30,2:1.0,4:tex(b,'gen/marble_grey.jpg',coords(b,2.3,3.1))}).outputs[0],lambda b:ramp(b,noise(b,9,4),.07,.15),None,.0022,Specular_IOR_Level=.55),'marquina':lambda:stone('hl.marquina','gen/marquina.jpg',1.9,.07),
 'quartz':lambda:surface('hl.quartz',lambda b:b.n('MixRGB',i={0:ramp(b,b.n('TexVoronoi',i={'Scale':420.,'Vector':b.n('NewGeometry').outputs['Position']}).outputs[1],0,.16),1:(.80,.785,.755),2:(.50,.475,.44)}).outputs[0],.17,None,.0022),
 'concrete':lambda:surface('hl.concrete',lambda b:tex(b,'gen/concrete.jpg',coords(b,2.4,3.1)),lambda b:ramp(b,noise(b,14,4),.42,.62),lambda b:(tex(b,'gen/concrete_h.png',coords(b,2.4,3.1),True),.25,.0010),.0020)}.get(CT,lambda:M['gold'])()
def flooring(n,size,ro,bump=.35,rot=0): return surface('hl.f'+n,lambda b:tex(b,f'gen/{n}.jpg',coords(b,size,rot=rot)),lambda b:ramp(b,noise(b,3,5),*ro),lambda b:(tex(b,f'gen/{n}_h.png',coords(b,size,rot=rot),True),bump,.0010),0,Specular_IOR_Level=.5)
M['ground']={'marble':lambda:M['floor'],'porcelain':lambda:flooring('porcelain',2.4,(.28,.42)),'checker':lambda:flooring('checker',3.2,(.05,.13)),'planks':lambda:flooring('planks',3.6,(.26,.42),.5),'travertine':lambda:flooring('travertine',2.4,(.30,.46))}[DS['floor']]()
M['paint']=paint('hl.paint',tuple(x*.97 for x in hexc(J['wall']))); M['display']=glow('hl.display',(.35,.68,1.),1.1)
M['enamel']=surface('hl.enamel',(.014,.014,.014),.26,lambda b:(noise(b,500,2),.05,.0003),.001,Coat_Weight=.4)
M['boardlight']=surface('hl.board1',lambda b:b.n('HueSaturation',i={0:.5,1:.95,2:.95,4:tex(b,'assets/oak_veneer_01/Diffuse.jpg',coords(b,1.1))}).outputs[0],.5,None,.003)
def globeglass(name):   # blown opal glass: lit from inside, a little darker toward the rim, with a glossy skin
    m=bpy.data.materials.new(name); b=N(m); f=b.n('LayerWeight',i={0:.35}).outputs[1]; e=b.n('Emission',i={0:WARM if EVE else (1.,.90,.76),1:ramp(b,f,5.2 if EVE else 1.7,2.6 if EVE else .85)}); d=b.n('BsdfPrincipled',i={'Base Color':(.86,.84,.80),'Roughness':.12}); b.put(b.out.inputs[0],b.n('AddShader',i={0:e,1:d})); return m
M['globe']=globeglass('hl.globe'); M['screen']=surface('hl.screen',(.006,.006,.007),.22,None,.002,Specular_IOR_Level=.22); M['plaster']=surface('hl.tvaccent',hexc('#38393b'),.62,lambda b:(noise(b,300,3),.10,.0006)); M['stonewall']=surface('hl.stonewall',lambda b:tex(b,'gen/stonewall.jpg',coords(b,2.6,1.7)),.62,lambda b:(tex(b,'gen/stonewall_h.png',coords(b,2.6,1.7),True),.3,.0012),.0015)
STOOL=ST.get('stool'); LEG=M['walnutdark'] if STOOL=='classic' else M['metal'] if STOOL=='gold' else M['blackmetal']
RULES=[(r'^p\.front|tv\.(slat|liner)','front'),(r'^counter','counter'),(r'^floor','ground'),(r'p\.wall|p\.bulkhead','paint'),(r'p\.skirting','trim'),(r'p\.ceiling','ceil'),(r'p\.(frame|plinth|shadow)|tv\.(joint|bezel|backing|speaker)','black'),(r'p\.toe','led' if EVE else 'black'),(r'p\.led','led'),(r'p\.clearGlass','glass'),
 (r'p\.(accent|handle)','metal'),(r'p\.chrome','chrome'),(r'p\.darkSteel','darksteel'),(r'p\.brushed|x\.c9ccd0','steel'),(r'tv\.screen','screen'),(r'p\.blackGlass','blackglass'),(r'p\.display','display'),(r'p\.oak','boardlight'),(r'p\.darkWood','walnutdark'),(r'p\.ceramicDark','ceramicdark'),(r'p\.ceramic','ceramic'),(r'p\.spotRing','trimring'),(r'p\.spot','spot'),(r'p\.shade','enamel'),(r'p\.bulb','opal'),(r'p\.opal','globe'),(r'tv\.accent','plaster')]
left={}
for o in list(S.objects):
    for s in o.material_slots:
        k=re.sub(r'\.\d{3}$','',s.material.name)
        if k.startswith('hl.'): continue
        for r,t in RULES:
            if re.search(r,k): s.material=M[t]; break
        else: left[k]=left.get(k,0)+1
print('KEPT',left)

# ------------------------------------------------------------ close the room, with tall windows behind the camera
def slab(x0,y0,z0,x1,y1,z1,mat,name='shell'): o=block(x1-x0,z1-z0,y1-y0,mat,0,name); place(o,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2); return freeze(o)
drop(lambda o: matn(o)=='hl.ceil'); slab(-.4,CEIL,-.4,RX+.4,CEIL+.2,RZ+.4,M['ceil'])
slab(5.599,0,-.2,RX+.2,CEIL,0,M['paint']); slab(-.2,0,5.599,0,CEIL,RZ+.2,M['paint']); slab(RX,0,0,RX+.2,CEIL,RZ+.2,M['paint'])
slab(5.6,0,0,RX,.08,.012,M['trim']); slab(0,0,5.6,.012,.08,RZ,M['trim']); slab(RX-.012,0,0,RX,.08,RZ,M['trim'])
WIN=[(.7,3.1),(3.9,6.3)]; Y0,Y1=.06,2.45; xs=[0]+[v for w in WIN for v in w]+[RX]
for i in range(0,len(xs),2): slab(xs[i],0,RZ,xs[i+1],CEIL,RZ+.2,M['paint'])
for a,b in WIN:
    slab(a,0,RZ,b,Y0,RZ+.2,M['paint']); slab(a,Y1,RZ,b,CEIL,RZ+.2,M['paint'])
    for u in (a,(a+b)/2-.02,b-.04): slab(u,Y0,RZ+.08,u+.04,Y1,RZ+.13,M['black'])
    for v in (Y0,Y1-.04): slab(a,v,RZ+.08,b,v+.04,RZ+.13,M['black'])
PLAN={'walls':[{'at':RZ,'normal':[0,-1],'openings':[{'kind':'window','from':a,'to':b,'y0':Y0,'y1':Y1} for a,b in WIN]}],'zones':[],'lamps':[l for l in J['lamps'] if l['type']!='globe'],'strips':[dict(s,zone='x') for s in J['strips'] if not s.get('toe')]}
if J['windowX'] is not None: PLAN['walls'].append({'at':0,'normal':[0,1],'openings':[{'kind':'window','from':J['windowX']-.43,'to':J['windowX']+.43,'y0':1.1,'y1':2.2}]})

# ------------------------------------------------------------ rebuild what grows, is woven or is upholstered
def tags(p):
    out={}
    for o in S.objects:
        if o.type=='MESH' and re.match(p+r'\d+$',tag(o)): out.setdefault(tag(o),[]).append(o)
    return [out[k] for k in sorted(out,key=lambda k:int(re.sub(r'\D','',k)))]
def box_of(os_): c=[v for o in os_ for v in bb(o)]; return Vector(map(min,zip(*c))),Vector(map(max,zip(*c)))
site=lambda v:(v.x,v.z,-v.y)
for n,g in enumerate(tags('smallPlant')):
    lo,hi=box_of([o for o in g if re.search('terracotta|ceramic',matn(o))]); x,_,z=site((lo+hi)/2); put('potted_plant_04',x,lo.z,z,n*1.9,(.72+.06*(n%2)) if lo.z<1.3 else .42)
for g in tags('vase'):
    lo,hi=box_of([o for o in g if 'ceramic' in matn(o)]); x,_,z=site((lo+hi)/2)
    if lo.z<1.0: isl=z>1.2 and x>1.; stems(x,lo.z+.16,z,'f',.72 if isl else .50,.6 if isl else 2.)
for g in tags('fruitBowl'):
    lo,hi=box_of([o for o in g if re.search('ceramic|board',matn(o))]); x,_,z=site((lo+hi)/2); y=lo.z; place(bowl(.165,.08,M['potdark'] if J['color']>'#8' else M['potlight']),x,y,z); fruit(x,y+.008,z,.165,['food_apple_01','lemon'],7)
def espresso(x,y,z):
    """A two-boiler home espresso machine, about 27 cm wide."""
    st,bk,ch=M['steel'],M['black'],M['chrome']; P=[]
    def b(w,d,h,m,px,py,pz,r=.006): o=block(w,d,h,m,r,'machine'); place(o,x+px,y+py,z+pz); return freeze(o)
    b(.27,.20,.34,st,0,.19,-.06,.012); b(.27,.32,.075,st,0,.0525,0,.010); b(.27,.30,.10,st,0,.31,-.01,.014); b(.235,.004,.17,bk,0,.175,.0405,.001)
    b(.215,.125,.004,bk,0,.0915,.085,.001)
    for i in range(9): b(.200,.005,.004,ch,0,.0945,.034+i*.0128,.0015)
    for sx in (-1,1):
        for sz in (-1,1): place(lathe([(0,0),(.014,0),(.016,.016),(0,.016)],bk,24),x+sx*.105,y,z+sz*.12)
    def cyl(r,h,m,px,py,pz,ax='y',seg=48):
        o=lathe([(0,0),(r*.96,0),(r,r*.05),(r,h-r*.05),(r*.96,h),(0,h)],m,seg); R={'y':Matrix(),'z':Matrix.Rotation(math.pi/2,4,'X')}[ax]; o.matrix_world=Matrix.Translation(V(x+px,y+py,z+pz))@R; return freeze(o)
    cyl(.036,.050,ch,0,.222,.078); cyl(.034,.022,ch,0,.200,.078); tube([V(x,y+.211,z+.105),V(x,y+.207,z+.135)],.008,ch,False,'neck'); leg((x,-(z+.130),y+.208),(x,-(z+.235),y+.196),.010,.014,bk)
    cyl(.027,.010,ch,0,.318,.139,'z'); cyl(.023,.0015,M['trim'],0,.318,.1495,'z')
    for sx in (-1,1): cyl(.017,.022,bk,sx*.088,.318,.139,'z')
    tube([V(x+.105,y+.262,z+.10),V(x+.112,y+.255,z+.125),V(x+.118,y+.20,z+.145),V(x+.120,y+.125,z+.150)],.0042,ch,False,'wand')
    cup=[(0,.004),(.018,.004),(.019,0),(.022,.002),(.031,.022),(.035,.050),(.033,.050),(.029,.022),(.018,.008),(0,.007)]
    for px,pz in ((-.075,-.07),(0,-.075),(.075,-.068),(-.04,.01),(.045,.012)): place(lathe(cup,M['ceramic'],40,'cup'),x+px,y+.360,z+pz)
    place(lathe(cup,M['ceramic'],40,'cup'),x,y+.097,z+.078)
for g in tags('coffeeMachine'): lo,hi=box_of(g); x,_,z=site((lo+hi)/2); espresso(x,lo.z,.215)
drop(lambda o: re.match(r'(stool|smallPlant|floorPlant|fruitBowl|coffeeMachine|sofa)\d',tag(o))); drop(lambda o: re.search(r'\.leaf2?$|\.soil$|\.terracotta$|\.orange$|\.lemon$|\.apple$',matn(o)))
def woodstool(mat):
    """A turned oak bar stool: a dished seat on four splayed legs with a ring of rungs."""
    p=[lathe([(0,.640),(.150,.640),(.172,.650),(.178,.664),(.172,.676),(.12,.672),(0,.664)],mat,96,'seat')]; q=[]
    for a in range(4):
        t=math.pi/4+a*math.pi/2; c,s=math.cos(t),math.sin(t); p.append(leg((c*.205,s*.205,0),(c*.115,s*.115,.645),.013,.019,mat)); q.append(Vector((c*.176,s*.176,.215)))
    for a,b in zip(q,q[1:]+q[:1]): p.append(leg(a,b,.009,.009,mat))
    return p
if J['stools']:
    if STOOL=='wood': proto=woodstool(M['boardlight'])
    else: proto=chair({'modern':fabric('hl.stool',hexc('#4b4743'),vary=.12),'classic':M['linen'],'gold':M['bouclew']}[STOOL],.67,True,LEG,.36 if STOOL=='classic' else None)
    for i,s in enumerate(J['stools']): (lambda q:group(q,s['pos'][0],0,s['pos'][2],s['turn']+RNG.uniform(-.09,.09)))(proto if i==len(J['stools'])-1 else clone(proto))
if J['plant']: x,z=J['plant']; pot(x,z,.19,.36,M['potdark' if not TV else 'potlight']); put('pachira_aquatica_01',x,.302,z,.4,.92,'_d$|_d\\.')
bindbooks()
def rattan(x,y,z,mat):
    """A lamp woven from cane: strands wound both ways around the shade, tied by hoops."""
    prof=[(.02,.28),(.06,.274),(.10,.26),(.15,.215),(.19,.16),(.211,.10),(.22,.04),(.21,0)]
    def R(t): i=min(int(t*(len(prof)-1)),len(prof)-2); f=t*(len(prof)-1)-i; a,b=prof[i],prof[i+1]; f=f*f*(3-2*f)*.4+f*.6; return a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f
    out=[]
    for way in (-1,1):
        for k in range(34):
            pts=[]
            for i in range(37): t=i/36; r,h=R(t); a=2*math.pi*k/34+way*t*2.2; w=.0022*way*math.cos(17*2*t*2.2/math.pi*1.0+k*math.pi); pts.append(V(x+(r+w)*math.cos(a),y+h,z+(r+w)*math.sin(a)))
            out.append(tube(pts,.0023,mat,False,'cane'))
    for t,q in ((0,.004),(.34,.0035),(.68,.0035),(1.,.0065)): r,h=R(t); out.append(tube([V(x+r*math.cos(a*math.pi/36),y+h,z+r*math.sin(a*math.pi/36)) for a in range(72)],q,mat,True,'hoop'))
    return merge(out[0],out[1:])
if ST['pendant']=='rattan' and J['lamps']:
    M['cane']=surface('hl.cane',lambda b:b.n('MixRGB',i={0:noise(b,60,4),1:hexc('#a9793f'),2:hexc('#d9b077')}).outputs[0],.5,lambda b:(noise(b,700,3),.3,.0006),0); drop(lambda o:'rattan' in matn(o))
    for l in J['lamps']: rattan(*l['pos'],M['cane'])
for o in list(S.objects):   # the picture on the left wall, and the feature wall behind a TV
    if o.type=='MESH' and re.search('^x\\.ffffff',matn(o)):
        lo,hi=bb(o)
        if hi.z-lo.z>2: o.data.materials[0]=M['stonewall'] if DS['tvwall']=='stone' else M['greys']
        else: art(o,'gen/art1.jpg',.9)
if TV: exec(open('style-tv.py').read())
cutleaves(); diffuser(2.8,3.75,1.5)

# ------------------------------------------------------------ light and camera
EXPOSURE=float(OPT['ev']) if 'ev' in OPT else 1.15 if EVE else 1.0
exec(open('lights.py').read())
S.view_settings.white_balance_temperature=5100 if EVE else 4950   # daylight neutral, so the cabinets keep the colour of the company's sample
for o in list(S.objects):   # one real lamp in every downlight
    if o.type=='MESH' and matn(o)=='hl.spot': lo,hi=bb(o); c=(lo+hi)/2; light('SPOT',(c.x,c.y,lo.z-.012),(2.2 if EVE else 1.6),WL,(0,0,0),'down',spot_size=math.radians(78),spot_blend=.85,shadow_soft_size=.035)
for l in J['lamps']:
    if l['type']=='globe': light('POINT',V(l['pos'][0],l['pos'][1]-.18,l['pos'][2]),5 if EVE else 1,WL,name='pendant',shadow_soft_size=.05)
if EVE:
    for q in J['strips']:
        if q.get('toe'): light('AREA',V(q['pos'][0],.03,q['pos'][2]),2.4*q['len'],WL,(0,0,q['turn']),'toe',shape='RECTANGLE',size=q['len'],size_y=.012)
f=light('AREA',V(3.4,CEIL-.3,4.2),2.5 if EVE else 26,WL if EVE else (1.,.95,.89),(0,0,0),'fill',shape='RECTANGLE',size=4.2,size_y=3.2); f.visible_camera=False; f.visible_glossy=False; f.visible_transmission=False
t,c=J['view']['t'],J['view']['c']; num=lambda k,d:[float(v) for v in OPT[k].split(',')] if k in OPT else d
P=num('at',[2.95,1.32,4.5] if TV else [c[0],1.55,c[2]]); L=num('to',[2.55,1.14,0] if TV else [t[0],1.02,t[2]]); fov=math.radians(float(OPT.get('fov',45 if int(RW)/int(RH)>1.2 else 52)))
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera=cam; cam.location=V(*P); d=V(L[0],P[1],L[2])-V(*P); cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
cam.data.sensor_fit='VERTICAL'; cam.data.angle_y=fov; cam.data.shift_y=(L[1]-P[1])/d.length/(2*math.tan(fov/2)); cam.data.clip_start=.02   # a level camera with a shifted lens keeps every cabinet upright
S.render.resolution_x=int(RW); S.render.resolution_y=int(RH); S.cycles.samples=int(SPP); S.render.filepath=os.path.abspath(OUT); S.render.image_settings.file_format='PNG'
b=time.time(); bpy.ops.render.render(write_still=True); print('SHOT',ID,TIME,round(time.time()-b,1),'s',flush=True)
