# Everything soft, grown or worn: rebuilt with cloth simulation, scans and proper upholstery. Sizes in metres, site coordinates.
import bmesh, numpy as np
RNG=random.Random(11)
def drop(pred):
    for o in list(S.objects):
        if o.type=='MESH' and pred(o): bpy.data.objects.remove(o)
matn=lambda o: re.sub(r'\.\d{3}$','',o.material_slots[0].material.name) if o.material_slots else ''
def bb(o): c=[v.co for v in o.data.vertices]; return Vector(map(min,zip(*c))),Vector(map(max,zip(*c)))
def link(me,name,mat,smooth=True):
    o=bpy.data.objects.new(name,me); S.collection.objects.link(o)
    if mat: me.materials.append(mat)
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def place(o,x,y,z,rot=0,tilt=0,roll=0,s=1): o.matrix_world=Matrix.Translation(V(x,y,z))@Matrix.Rotation(rot,4,'Z')@Matrix.Rotation(tilt,4,'X')@Matrix.Rotation(roll,4,'Y')@Matrix.Scale(s,4)@o.matrix_world; return o
def freeze(o):
    """Move the object's placement into its points (materials read world positions)."""
    o.data.transform(o.matrix_world); o.matrix_world=Matrix(); return o
def dup(o,name=None): q=o.copy(); q.data=o.data.copy(); S.collection.objects.link(q); q.name=name or o.name; return q
def simulate(o,frames=26,pressure=2.,shrink=-.03,pin=None,stiff=22,bend=.6,gravity=0.,collide=False):
    m=o.modifiers.new('c','CLOTH'); c=m.settings; c.quality=6; c.mass=.25; c.tension_stiffness=c.compression_stiffness=stiff; c.shear_stiffness=stiff*.6; c.bending_stiffness=bend; c.air_damping=3
    if pressure: c.use_pressure=True; c.uniform_pressure_force=pressure
    c.shrink_min=shrink; c.effector_weights.gravity=gravity; m.collision_settings.use_collision=collide; m.collision_settings.distance_min=.004
    if pin: c.vertex_group_mass=pin; c.pin_stiffness=1.
    m.point_cache.frame_start=1; m.point_cache.frame_end=frames+1; S.frame_start=1; S.frame_end=frames+1
    for f in range(1,frames+1): S.frame_set(f)
    me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); old=o.data; o.modifiers.clear(); o.data=me; bpy.data.meshes.remove(old); S.frame_set(1); return o
def sub(o,n=1): m=o.modifiers.new('s','SUBSURF'); m.levels=0; m.render_levels=n; return o
def tube(points,r,mat,cyclic=True,name='welt'):
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=3; sp=cu.splines.new('POLY'); sp.points.add(len(points)-1); sp.use_cyclic_u=cyclic
    for p,q in zip(sp.points,points): p.co=(*q,1)
    o=bpy.data.objects.new(name,cu); S.collection.objects.link(o); cu.materials.append(mat); me=bpy.data.meshes.new_from_object(o); bpy.data.objects.remove(o); return link(me,name,None)
def merge(o,extra):
    bm=bmesh.new(); bm.from_mesh(o.data)
    for e in extra: bm.from_mesh(e.data)
    bm.to_mesh(o.data); bm.free()
    for e in extra: bpy.data.objects.remove(e)
    o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons)); return o
def softbox(w,d,h,mat,crown=2.2,r=.05,cell=.024,shrink=-.03,welt=True,name='cushion'):
    """An upholstered block: cloth panels sewn along the top and bottom seams, blown up from inside so they crown and crease."""
    nx,ny,nz=max(4,round(w/cell)),max(4,round(d/cell)),max(2,round(h/cell)); bm=bmesh.new(); vs={}
    def P(i,j,k):
        x,y,z=(i/nx-.5)*w,(j/ny-.5)*d,(k/nz-.5)*h; cx,cy=max(abs(x)-(w/2-r),0),max(abs(y)-(d/2-r),0)
        if cx and cy: l=math.hypot(cx,cy); f=max(cx,cy)/l; x=math.copysign(w/2-r+cx*f,x); y=math.copysign(d/2-r+cy*f,y)
        return (x,y,z)
    def G(i,j,k):
        if (i,j,k) not in vs: vs[i,j,k]=bm.verts.new(P(i,j,k))
        return vs[i,j,k]
    for i in range(nx):
        for j in range(ny): bm.faces.new((G(i,j,nz),G(i+1,j,nz),G(i+1,j+1,nz),G(i,j+1,nz))); bm.faces.new((G(i,j,0),G(i,j+1,0),G(i+1,j+1,0),G(i+1,j,0)))
    ring=[(i,0) for i in range(nx)]+[(nx,j) for j in range(ny)]+[(i,ny) for i in range(nx,0,-1)]+[(0,j) for j in range(ny,0,-1)]; L=len(ring)
    for q in range(L):
        a,b=ring[q],ring[(q+1)%L]
        for k in range(nz): bm.faces.new((G(*a,k),G(*b,k),G(*b,k+1),G(*a,k+1)))
    me=bpy.data.meshes.new(name); bm.verts.ensure_lookup_table(); bm.verts.index_update(); seam=[[vs[(*a,k)].index for a in ring] for k in (0,nz)]; bm.to_mesh(me); bm.free(); o=link(me,name,mat)
    g=o.vertex_groups.new(name='pin'); g.add(seam[0]+seam[1],1.,'REPLACE'); n=len(me.vertices); jit=[RNG.random()-.5 for _ in range(n)]
    for v,q in zip(me.vertices,jit): v.co+=v.normal*q*.002
    simulate(o,24,crown,shrink,'pin'); sub(o)
    if welt: merge(o,[tube([o.data.vertices[i].co.copy() for i in s],.0042,mat) for s in seam])
    return o
def pillow(w,h,mat,puff=3.2,shrink=-.045,name='pillow'):
    """A loose scatter cushion: two squares sewn at the edge and filled."""
    n=26; bm=bmesh.new(); F=[[bm.verts.new(((i/n-.5)*w,(j/n-.5)*h,.004*(1 if 0<i<n and 0<j<n else 0)+RNG.uniform(-.001,.001))) for j in range(n+1)] for i in range(n+1)]; B=[[F[i][j] if i in(0,n) or j in(0,n) else bm.verts.new((F[i][j].co.x,F[i][j].co.y,-.004)) for j in range(n+1)] for i in range(n+1)]
    for i in range(n):
        for j in range(n): bm.faces.new((F[i][j],F[i+1][j],F[i+1][j+1],F[i][j+1])); bm.faces.new((B[i][j],B[i][j+1],B[i+1][j+1],B[i+1][j]))
    me=bpy.data.meshes.new(name); bm.verts.index_update(); rim=[F[i][0].index for i in range(n)]+[F[n][j].index for j in range(n)]+[F[i][n].index for i in range(n,0,-1)]+[F[0][j].index for j in range(n,0,-1)]; bm.to_mesh(me); bm.free(); o=link(me,name,mat)
    simulate(o,30,puff,shrink,None,14,.35); sub(o); return merge(o,[tube([o.data.vertices[i].co.copy() for i in rim],.0032,mat)])
def bendx(o,radius):
    """Curve a panel around the vertical axis (chair backs)."""
    for q in [o,*o.children]:
        for v in q.data.vertices: a=v.co.x/radius; rr=radius-v.co.y; v.co.x,v.co.y=math.sin(a)*rr,radius-math.cos(a)*rr
    return o
def lathe(profile,mat,seg=64,name='lathe'):
    bm=bmesh.new(); rings=[]
    for r,z in profile: rings.append([bm.verts.new((r*math.cos(2*math.pi*i/seg),r*math.sin(2*math.pi*i/seg),z)) for i in range(seg)] if r>1e-5 else [bm.verts.new((0,0,z))])
    for a,b in zip(rings,rings[1:]):
        for i in range(seg):
            q=[a[i%len(a)],a[(i+1)%len(a)],b[(i+1)%len(b)],b[i%len(b)]]; u=list(dict.fromkeys(q)); 
            if len(u)>2: bm.faces.new(u)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return link(me,name,mat)
def block(w,d,h,mat,r=.006,name='block'):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1.); 
    for v in bm.verts: v.co.x*=w; v.co.y*=d; v.co.z*=h
    if r: bmesh.ops.bevel(bm,geom=list(bm.edges),offset=r,segments=3,profile=.5,affect='EDGES')
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return link(me,name,mat,False)
def leg(p,q,r0,r1,mat,name='leg'):
    p,q=Vector(p),Vector(q); o=lathe([(0,0),(r0,0),(r1,(q-p).length),(0,(q-p).length)],mat,20,name); o.matrix_world=Matrix.Translation(p)@(q-p).to_track_quat('Z','Y').to_matrix().to_4x4(); return freeze(o)
def group(objs,x,y,z,rot=0):
    T=Matrix.Translation(V(x,y,z))@Matrix.Rotation(rot,4,'Z')
    for o in objs:
        for q in [o,*o.children]: q.parent=None if q is o else o; q.matrix_world=T@q.matrix_world
def clone(objs):
    out=[]
    for o in objs:
        c=dup(o)
        for q in o.children: k=dup(q); k.parent=c
        out.append(c)
    return out
LIB={}
def scan(i,only=None):
    """A scanned model, imported once; returns fresh copies of its parts."""
    if i not in LIB:
        before=set(S.objects); bpy.ops.import_scene.gltf(filepath=f'assets/{i}/{i}.gltf'); bpy.context.view_layer.update(); new=[o for o in S.objects if o not in before]; ms=[]
        for o in [o for o in new if o.type=='MESH']: o.data=o.data.copy(); o.data.transform(o.matrix_world); mw=o; ms.append(o)
        for o in ms: o.parent=None; o.matrix_world=Matrix()
        for o in [o for o in new if o not in ms]: bpy.data.objects.remove(o)
        for o in ms: o.hide_render=True; o.hide_viewport=False
        LIB[i]=ms
    out=[]
    for o in LIB[i]:
        if only is None or re.search(only,o.name): q=o.copy(); q.data=o.data; S.collection.objects.link(q); q.hide_render=False; out.append(q)
    return out
def ground(objs):
    """Centre on the axis with the lowest point at zero."""
    c=[v for o in objs for v in bb(o)]; lo=Vector(map(min,zip(*c))); hi=Vector(map(max,zip(*c))); T=Matrix.Translation((-(lo.x+hi.x)/2,-(lo.y+hi.y)/2,-lo.z))
    for o in objs: o.matrix_world=T
    return objs,hi-lo
def put(i,x,y,z,rot=0,s=1,only=None,**k): o,_=ground(scan(i,only)); [place(q,x,y,z,rot,s=s,**k) for q in o]; return o

# ------------------------------------------------------------ colours of the soft things
M['sofa']=fabric('hl.sofa2',hexc('#cfc5b5'),'assets/poly_wool_herringbone',.27,depth=.9,vary=.13); M['velvetgreen']=fabric('hl.vgreen',hexc('#3f4f42'),'assets/velour_velvet',.3,rough=.7,depth=.25,vary=.1,sheen=.9)
M['bouclew']=surface('hl.bouclew',lambda b:b.n('MixRGB',i={0:ramp(b,noise(b,210,3,.7),0,1),1:hexc('#d2c8b8'),2:hexc('#f2ece1')}).outputs[0],.95,lambda b:(b.n('TexVoronoi',i={'Scale':165.,'Vector':b.n('VectorMath',operation='ADD',i={0:b.n('NewGeometry').outputs['Position'],1:b.n('VectorMath',operation='SCALE',i={0:b.n('TexNoise',i={'Scale':60.}).outputs[1],3:.012}).outputs[0]}).outputs[0]}).outputs[0],.9,.0045),0,Sheen_Weight=.5)
M['throw']=fabric('hl.throw',hexc('#a9793f'),'assets/knitted_fleece',.30,depth=1.6,vary=.2); M['soil']=surface('hl.soil',lambda b:b.n('MixRGB',i={0:noise(b,90,5,.8),1:(.012,.008,.005),2:(.06,.042,.028)}).outputs[0],.95,lambda b:(noise(b,140,6,.8),1.,.010),0)
M['potdark']=surface('hl.potdark',lambda b:b.n('MixRGB',i={0:noise(b,14,5,.6),1:(.022,.021,.020),2:(.05,.047,.044)}).outputs[0],.62,lambda b:(noise(b,190,4,.7),.35,.0016),.002); M['potlight']=surface('hl.potlight',lambda b:b.n('MixRGB',i={0:noise(b,9,5,.6),1:hexc('#cfc6b8'),2:hexc('#e6dfd3')}).outputs[0],.6,lambda b:(noise(b,120,4,.7),.3,.0018),.002)

# ------------------------------------------------------------ remove what is being rebuilt
drop(lambda o: re.match(r'(sofa|armchair|stool|curtains|floorPlant|smallPlant|rug)\d',tag(o)))
drop(lambda o: tag(o).startswith('x') and matn(o)=='closet.rug')
drop(lambda o: re.search(r'\.leaf2?$|\.soil$|\.terracotta$|\.orange$|\.lemon$|\.apple$',matn(o)))
drop(lambda o: tag(o)=='diningSet28' and matn(o) in('hl.linen','hl.page','hl.boucle'))
# chairs of the dining set: every part away from the table top, the bar light and the centre pieces
def chair_part(o):
    if tag(o)!='diningSet28': return False
    lo,hi=bb(o); z=-(lo.y+hi.y)/2; return hi.z<1.1 and (abs(z-5.45)>.50 or (matn(o)=='hl.oak' and hi.x-lo.x<.6))
drop(chair_part)
drop(lambda o: tag(o)=='coffeeTables20' and bb(o)[1].z>.62)       # stick-like stems

# ------------------------------------------------------------ living room
def sofa(x,z,L=2.5):
    parts=[]; dp=.98; arm=.20; seat=(L-2*arm)/3; mat=M['sofa']
    base=softbox(L-.02,dp-.06,.17,mat,.3,.03,shrink=-.002,welt=False); place(base,0,.225,0); parts.append(base)
    for s in (-1,1): a=softbox(arm,dp,.46,mat,1.5,.045); place(a,s*(L/2-arm/2),.37,0); parts.append(a)
    bk=softbox(L-2*arm+.02,.20,.52,mat,.5,.045,shrink=-.004,welt=False); place(bk,0,.50,dp/2-.10); parts.append(bk)
    for i in range(3):
        cx=(i-1)*seat; c=softbox(seat-.008,.74,.175,mat,3.4,.045); place(c,cx,.40,-.085,RNG.uniform(-.006,.006)); parts.append(c)
        b=softbox(seat-.02,.20,.46,mat,4.2,.06,shrink=-.045); place(b,cx,.70,.245,RNG.uniform(-.02,.02),math.radians(-13)); parts.append(b)
    for sx in (-1,1):
        for sz in (-1,1): parts.append(leg((sx*(L/2-.16),-sz*(dp/2-.13),0),(sx*(L/2-.16),-sz*(dp/2-.13),.15),.014,.018,M['blackmetal']))
    for (w,m,px,pz,py,ro,ti) in ((.50,'rust',-.83,.06,.70,.30,-24),(.44,'cream',-.52,-.02,.665,.10,-28),(.50,'velvetgreen',.86,.06,.70,-.28,-24),(.40,'mustard',.56,-.03,.645,-.08,-30)):
        p=pillow(w,w,M[m]); p.matrix_world=Matrix(); place(p,px,py,pz,ro,math.radians(90+ti)); parts.append(p)
    group(parts,x,0,z)
sofa(8.0,4.6)
def throw(x,y,z):
    """A knitted blanket dropped over the sofa arm: gravity decides the folds."""
    ob=block(.26,1.0,.60,None,.05,'col'); place(ob,x,y-.30,z); sb=block(.9,.8,.20,None,.03,'col2'); place(sb,x+.5,y-.12-.10,z-.05); fl=block(3,3,.02,None,0,'col3'); place(fl,x,-.005,z)
    for q in (ob,sb,fl): m=q.modifiers.new('k','COLLISION'); q.collision.thickness_outer=.006; q.collision.cloth_friction=25
    n,m_=96,44; bm=bmesh.new(); w,h=1.30,.58; g=[[bm.verts.new(((i/n-.5)*w,(j/m_-.5)*h+.05*math.sin(i/n*5),.012*math.sin(j*.9)+RNG.uniform(-.002,.002))) for j in range(m_+1)] for i in range(n+1)]
    for i in range(n):
        for j in range(m_): bm.faces.new((g[i][j],g[i+1][j],g[i+1][j+1],g[i][j+1]))
    me=bpy.data.meshes.new('throw'); bm.to_mesh(me); bm.free(); o=link(me,'throw',M['throw']); place(o,x+.08,y+.10,z-.10,.18); freeze(o)
    simulate(o,75,0,0,None,9,.25,1.,False); sd=o.modifiers.new('t','SOLIDIFY'); sd.thickness=.007; sub(o)
    for q in (ob,sb,fl): bpy.data.objects.remove(q)
throw(6.85,.605,4.62)
for x,ro in ((6.12,math.radians(68)),(9.88,math.radians(-68))): put('modern_arm_chair_01',x,0,3.10,ro,.86)
def rugmesh(x,z,w,d,mat,h=.013,r=.03,name='rug'):
    o=block(w,d,h,mat,.004,name); place(o,x,h/2+.0005,z); freeze(o); return o
def rugmat(name,x,z,w,d,img): # the design is painted once across the whole rug; pile gives it depth
    def col(b):
        mp=b.n('Mapping',i={0:b.n('NewGeometry').outputs['Position'],1:(-(x-w/2)/w,-(-z-d/2)/d,0),3:(1/w,1/d,1)}); t=b.n('TexImage',image=image(img)); b.put(t.inputs[0],mp.outputs[0]); f=ramp(b,noise(b,330,3,.7),.72,1.16); return b.n('MixRGB',blend_type='MULTIPLY',i={0:1.,1:t.outputs[0],2:f}).outputs[0]
    return surface(name,col,.97,lambda b:(noise(b,420,4,.75),1.,.007),0,Sheen_Weight=.45,Sheen_Roughness=.5)
rugmesh(8.0,3.45,3.9,3.1,rugmat('hl.rug1',8.0,3.45,3.9,3.1,'gen/rug1.jpg'),.016); rugmesh(2.75,5.45,3.2,2.5,rugmat('hl.rug2',2.75,5.45,3.2,2.5,'gen/rug2.jpg'),.010); rugmesh(13.51,2.55,2.9,2.2,rugmat('hl.rug3',13.51,2.55,2.9,2.2,'gen/rug3.jpg'),.020); rugmesh(9.57,6.25,1.0,1.5,rugmat('hl.rug4',9.57,6.25,1.0,1.5,'gen/rug4.jpg'),.008)

# ------------------------------------------------------------ dining: six upholstered chairs, stools at the island
def chair(mat,seat_h=.475,stool=False):
    w=.47 if not stool else .43; parts=[]; m=M['blackmetal']; st=softbox(w,.46 if not stool else .42,.085,mat,2.6,.10,welt=True); place(st,0,seat_h-.045,0); parts.append(st)
    hb=.40 if not stool else .27; b=softbox(w+.01,.065,hb,mat,2.4,.028,cell=.02); bendx(b,.62); place(b,0,seat_h+.05+hb/2+(.03 if not stool else .06),.205 if not stool else .185,0,math.radians(-9)); parts.append(b)
    H=seat_h-.09
    for sx in (-1,1):
        for sz in (-1,1): parts.append(leg((sx*(w/2+.005),-sz*.215,0),(sx*(w/2-.05),-sz*.165,H),.0075,.0125,m))
        parts.append(leg((sx*(w/2-.09),-.19,H+.01),(sx*(w/2-.075),-.232,seat_h+.20),.008,.008,m))
    if stool:
        k=.30; e=lambda sx,sz:(sx*(w/2+.005-.055*k/H),-sz*(.215-.05*k/H),k)
        for a,b_ in (((-1,-1),(1,-1)),((1,-1),(1,1)),((1,1),(-1,1)),((-1,1),(-1,-1))): parts.append(leg(e(*a),e(*b_),.007,.007,m))
    return parts
proto=chair(M['bouclew']); spots=[]; step=(2.0-.36)/3
for i in range(3):
    cx=1.75+.18+step*(i+.5)
    for s in (-1,1): spots.append((cx+RNG.uniform(-.012,.012),5.45+s*(.60+RNG.uniform(-.02,.05)),(0 if s>0 else math.pi)+RNG.uniform(-.06,.06)))
for q in spots[1:]: group(clone(proto),q[0],0,q[1],q[2])
group(proto,spots[0][0],0,spots[0][1],spots[0][2])
bar=chair(M['bouclew'],.67,True); xs=(2.0,2.79,3.58)
for i,x in enumerate(xs[1:]): group(clone(bar),x,0,3.02+.02*i,RNG.uniform(-.09,.09))
group(bar,xs[0],0,3.0,.05)
# on the table: linen runner with a hanging fold, stoneware bowl of real lemons, two candles
def runner(x,z,L,w,top,mat):
    n,m_=80,24; bm=bmesh.new(); g=[]
    for i in range(n+1):
        s=(i/n-.5)*(L); row=[]
        for j in range(m_+1): t=(j/m_-.5)*w; row.append(bm.verts.new((s,t+.004*math.sin(s*9),.0025+.0016*math.sin(s*31+t*11)*math.sin(t*23)+RNG.uniform(0,.0003))))
        g.append(row)
    for i in range(n):
        for j in range(m_): bm.faces.new((g[i][j],g[i+1][j],g[i+1][j+1],g[i][j+1]))
    me=bpy.data.meshes.new('runner'); bm.to_mesh(me); bm.free(); o=link(me,'runner',mat); o.modifiers.new('t','SOLIDIFY').thickness=.0016; place(o,x,top,z); freeze(o)
runner(2.75,5.45,1.45,.36,.775,M['linen'])
bowl=lambda r,h,m:lathe([(0,.004),(r*.42,.004),(r*.45,0),(r*.50,.004),(r*.74,h*.35),(r*.93,h*.78),(r,h),(r*.985,h+.003),(r*.965,h),(r*.89,h*.78),(r*.69,h*.38),(r*.4,h*.14),(0,h*.11)],m,96,'bowl')
def fruit(x,y,z,r,kinds,n):
    a=0
    for i in range(n):
        k=kinds[i%len(kinds)]; ring=0 if i<max(3,n-2) else 1; rr=r*(.50 if ring==0 else .12); a+=2*math.pi/max(3,n-2); o=put(k,0,0,0); T=Matrix.Translation(V(x+rr*math.cos(a),y+(.012 if ring==0 else .058),z+rr*math.sin(a)))@Matrix.Rotation(RNG.uniform(0,6),4,'Z')@Matrix.Translation((0,0,.036))@Matrix.Rotation(RNG.uniform(1.0,1.8) if k=='lemon' else RNG.uniform(-.3,.3),4,'X')@Matrix.Translation((0,0,-.045))
        for q in o: q.matrix_world=T@q.matrix_world
drop(lambda o: tag(o)=='diningSet28' and matn(o)=='hl.ceramic'); place(bowl(.17,.075,M['potlight']),2.75,.778,5.45); fruit(2.75,.785,5.45,.17,['lemon'],7)
drop(lambda o: tag(o)=='counterDecor9' and matn(o)=='hl.ceramic'); place(bowl(.165,.08,M['potdark']),3.12,.90,2.33); fruit(3.12,.908,2.33,.165,['food_apple_01','lemon'],7)
def candle(x,y,z,h):
    place(lathe([(0,0),(.034,0),(.034,.006),(.012,.014),(.010,.06),(.016,.07),(.016,.085),(.0115,.085),(.0115,.075),(0,.075)],M['brass'],48),x,y,z); place(lathe([(0,.075),(.0108,.075),(.0106,.075+h),(.008,.077+h),(0,.073+h)],M['wax'],32),x,y,z); place(lathe([(0,.07+h),(.0009,.07+h),(.0007,.085+h),(0,.085+h)],M['black'],8),x,y,z)
M['wax']=surface('hl.wax',hexc('#f0ead9'),.45,None,0)
drop(lambda o: tag(o)=='diningSet28' and matn(o)=='hl.brass'); candle(2.33,.777,5.42,.22); candle(2.45,.777,5.50,.16)

# ------------------------------------------------------------ plants
def pot(x,z,r,h,m): 
    place(lathe([(0,0),(r*.70,0),(r*.74,.006),(r*.95,h*.55),(r,h*.97),(r*.985,h),(r*.93,h),(r*.92,h*.9),(0,h*.9)],m,96,'pot'),x,0,z)
    o=lathe([(0,.012),(r*.4,.010),(r*.7,.006),(r*.915,0)],M['soil'],64,'soil'); place(o,x,h*.885,z)
for (x,z,v,s,rot,m,r,h) in ((4.74,.46,'d',.92,.4,'potdark',.19,.36),(10.62,.46,'d',.90,2.2,'potdark',.19,.36),(.50,6.70,'d',.95,4.0,'potlight',.20,.38),(16.40,6.72,'c',1.25,1.0,'potlight',.20,.38)):
    pot(x,z,r,h,M[m]); put('pachira_aquatica_01',x,h*.84,z,rot,s,f'_{v}$|_{v}\\.')
for i,x in enumerate((1.40,1.65,1.90)): put('potted_plant_04',x,1.119,.035,i*1.9,.72+.06*(i%2))
def stems(x,y,z,k,s,rot,n=1): put('searsia_lucida',x,y,z,rot,s,f'_{k}_LOD0')
stems(2.27,1.06,2.33,'f',.72,.6); stems(.25,1.05,1.50,'f',.50,2.); 
put('calathea_orbifolia_01',7.86,.62,3.14,.5,.62,'_b$') if False else None

# ------------------------------------------------------------ curtains: pleated from a heading, softer toward the floor
def curtain(x0,x1,z,top,bot,mat,seed,full=2.0,amp=.045,thick=0):
    r=random.Random(seed); w=x1-x0; n=int(w/.007); m_=60; k=2*math.pi*max(3,round(w/.115))/w; ph=[r.uniform(0,6.28) for _ in range(6)]; bm=bmesh.new(); g=[]
    for i in range(n+1):
        u=i/n*w; row=[]
        for j in range(m_+1):
            t=j/m_; a=amp*(.62+.55*t)*(1+.35*math.sin(u*5.1+ph[0]+t*1.2)); p=k*u+.55*math.sin(u*3.3+ph[1])+t*.55*math.sin(u*7+ph[2]); d=a*(math.sin(p)+.22*math.sin(2*p+ph[3])*t); sx=.010*t*math.sin(u*9+ph[4])+.35*a*math.cos(p)*(.4+t*.4); row.append(bm.verts.new((u+sx,d,top-(top-bot)*t+.004*math.sin(p*.5)*t)))
        g.append(row)
    for i in range(n):
        for j in range(m_): bm.faces.new((g[i][j],g[i][j+1],g[i+1][j+1],g[i+1][j]))
    me=bpy.data.meshes.new('curtain'); bm.to_mesh(me); bm.free(); o=link(me,'curtain',mat); place(o,x0,0,z); freeze(o)
    if thick: o.modifiers.new('t','SOLIDIFY').thickness=thick
    return o
def rod(x0,x1,z,y): tube([V(x0,y,z),V(x1,y,z)],.009,M['blackmetal'],False,'rod')
M['drape']=fabric('hl.drape2',hexc('#b9aa94'),vary=.10,depth=.5); M['sheer']=sheer('hl.sheer2',(.95,.94,.92),.55)
for (a,b,z,n,sd) in ((1.05,4.15,D,-1,3),(13.31,15.61,D,-1,9)):
    zi=z-.085; curtain(a-.42,a+.10,zi-.055,2.70,.012,M['drape'],sd,thick=.0015); curtain(b-.10,b+.42,zi-.055,2.70,.012,M['drape'],sd+1,thick=.0015); curtain(a-.05,a+.62,zi+.025,2.69,.014,M['sheer'],sd+2,amp=.028); curtain(b-.62,b+.05,zi+.025,2.69,.014,M['sheer'],sd+3,amp=.028); rod(a-.45,b+.45,zi-.05,2.715)
curtain(14.98,15.40,.13,2.70,.012,M['drape'],21,thick=.0015); curtain(16.32,16.74,.13,2.70,.012,M['drape'],22,thick=.0015); curtain(15.36,16.36,.075,2.69,.014,M['sheer'],23,amp=.026); rod(14.95,16.77,.12,2.715)

# ------------------------------------------------------------ the wardrobe: garments on hangers, folded knits, shoes, boxes
CL=lambda n,c,**k: fabric('hl.g'+n,hexc(c),**k)
TH=[CL('thobe','#f4f2ec',vary=.05,depth=.25,sheen=.1),CL('thobe2','#ece6d8',vary=.05,depth=.25,sheen=.1)]; DK=[CL('blk','#17171a',vary=.10,depth=.4),CL('navy','#1f2a3d',vary=.12),CL('char','#3a3a3d',vary=.14)]; MID=[CL('camel','#b08b5e'),CL('sand','#cdbb9f'),CL('blue','#8fa3b8',vary=.10),CL('olive','#5d6049'),CL('white','#f1efe9',vary=.05),CL('grey','#8b8a86')]
WOODH=M['oak']
def garment(axis,cx,cy,top,L,depth,mat,seed,sleeves=True):
    """axis: direction of the shoulders ('y' = wardrobe depth along Blender y, 'x' along x)."""
    r=random.Random(seed); A=depth/2; nu,nv=54,34; ph=[r.uniform(0,6.28) for _ in range(5)]; bm=bmesh.new(); rows=[]; T=.013+r.random()*.004
    for j in range(nv+1):
        t=j/nv; ring=[]
        for i in range(nu):
            a=2*math.pi*i/nu; c,s=math.cos(a),math.sin(a); u=math.copysign(abs(c)**.75,c)*A*(.88+.10*t+.02*math.sin(t*5+ph[0])); f=abs(u)/A; ytop=-.012-.095*f**1.5; y=ytop+(-L-ytop)*t
            fold=(.25+.95*t)*(.0085*math.sin(u*62+ph[1]+t*1.5)+.006*math.sin(u*33+ph[2])+.003*math.sin(u*110+ph[3])); th=(T*(1-.75*f**4)*(.55+.45*min(1,t*4)))*s+fold*(1-.5*f**3); ring.append(bm.verts.new((u,th,y)))
        rows.append(ring)
    for a,b in zip(rows,rows[1:]):
        for i in range(nu): bm.faces.new((a[i],a[(i+1)%nu],b[(i+1)%nu],b[i]))
    if sleeves:
        for sg in (-1,1):
            pr=[]; sl=min(L*.8,.60)
            for j in range(19):
                t=j/18; cu=sg*A*(.93+.035*math.sin(t*2.2)); yy=-.085-sl*t; w_=.052-.014*t; ring=[bm.verts.new((cu+w_*math.cos(2*math.pi*i/14)*.75,(.011+.003*math.sin(t*9+ph[4]))*math.sin(2*math.pi*i/14)+.012*math.sin(t*3+ph[0]),yy)) for i in range(14)]; pr.append(ring)
            for a,b in zip(pr,pr[1:]):
                for i in range(14): bm.faces.new((a[i],a[(i+1)%14],b[(i+1)%14],b[i]))
    me=bpy.data.meshes.new('garment'); bm.to_mesh(me); bm.free(); o=link(me,'garment',mat); R=Matrix.Rotation(math.pi/2 if axis=='y' else 0,4,'Z'); o.matrix_world=Matrix.Translation((cx,cy,top))@R@Matrix.Rotation(r.uniform(-.05,.05),4,'Z'); freeze(o)
    P=[(-A*.88,0,-.080),(-A*.5,0,-.035),(0,0,-.004),(A*.5,0,-.035),(A*.88,0,-.080)]; h=tube([Vector(p) for p in P],.0065,WOODH,False,'hanger'); k=tube([Vector((0,0,0)),Vector((0,0,.025)),Vector((.012,0,.040)),Vector((.012,0,.054)),Vector((0,0,.062)),Vector((-.011,0,.054))],.0014,M['chrome'],False,'hook')
    for q in (h,k): q.matrix_world=Matrix.Translation((cx,cy,top))@R; freeze(q)
def folded(cx,cy,z,w,d,h,axis,mat,seed):
    r=random.Random(seed); n=22; bm=bmesh.new(); layers=2
    for l in range(layers):
        hh=h/layers; z0=z+l*hh; W_,D_=w*(1-.012*l),d*(1-.02*l); rows=[]; ph=r.uniform(0,6)
        for i in range(n+1):
            u=(i/n-.5)*W_; ring=[]
            for q in range(20):
                a=2*math.pi*q/20; c,s=math.cos(a),math.sin(a); e=.45; v=math.copysign(abs(c)**e,c)*D_/2; y=math.copysign(abs(s)**.8,s)*hh/2*(1-.45*(abs(u)/(W_/2))**8)+.0022*math.sin(u*28+v*17+ph); ring.append(bm.verts.new((u*(1-.012*abs(s)),v,z0+hh/2+y)))
            rows.append(ring)
        for a,b in zip(rows,rows[1:]):
            for q in range(20): bm.faces.new((a[q],a[(q+1)%20],b[(q+1)%20],b[q]))
        bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1])
    me=bpy.data.meshes.new('folded'); bm.to_mesh(me); bm.free(); o=link(me,'folded',mat); o.matrix_world=Matrix.Translation((cx,cy,0))@Matrix.Rotation((math.pi/2 if axis=='y' else 0)+r.uniform(-.03,.03),4,'Z'); freeze(o)
def shoe(cx,cy,z,yaw,mat,sole,seed):
    """A plain leather loafer: outline, instep and heel shaped from cross-sections."""
    secs=[(0,.024,.052,.0),(.02,.030,.062,0),(.06,.031,.064,0),(.10,.030,.060,0),(.14,.031,.055,0),(.18,.036,.044,.002),(.215,.036,.034,.003),(.245,.029,.027,.004),(.262,.014,.018,.005)]
    bm=bmesh.new(); rows=[]
    for x,w,h,l in secs:
        ring=[]
        for i in range(16):
            a=math.pi*2*i/16; c,s=math.cos(a),math.sin(a); ring.append(bm.verts.new((x-.13,w*math.copysign(abs(c)**.8,c)*(1-.22*max(0,s)),.012+l+max(0,s)**.9*h if s>0 else .012+l)))
        rows.append(ring)
    for a,b in zip(rows,rows[1:]):
        for i in range(16): bm.faces.new((a[i],a[(i+1)%16],b[(i+1)%16],b[i]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1]); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new('shoe'); bm.to_mesh(me); bm.free(); o=link(me,'shoe',mat); sub(o,2)
    bm=bmesh.new(); top=[];bot=[]
    for x,w in [(s[0]-.13,s[1]+.004) for s in secs]: top.append((x,w)); 
    pts=[(x,w) for x,w in top]+[(x,-w) for x,w in top[::-1]]; f=bm.faces.new([bm.verts.new((x,y,.0)) for x,y in pts]); e=bmesh.ops.extrude_face_region(bm,geom=[f]); [setattr(v.co,'z',.013) for v in e['geom'] if isinstance(v,bmesh.types.BMVert)]; bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new('sole'); bm.to_mesh(me); bm.free(); so=link(me,'sole',sole,False)
    for q in (o,so): q.matrix_world=Matrix.Translation((cx,cy,z))@Matrix.Rotation(yaw,4,'Z'); freeze(q)
SHOE=[M['leather'],surface('hl.sh1',(.012,.011,.011),.22,None,0,Coat_Weight=.5),surface('hl.sh2',hexc('#4a2c1b'),.28,None,0,Coat_Weight=.4),surface('hl.sh3',hexc('#d8cdbc'),.55,None,0)]; SOLE=surface('hl.sole',(.02,.017,.015),.6)
i=0
for o in list(S.objects):
    if o.type!='MESH' or tag(o)!='x' or not re.match(r'hl\.c[0-9a-f]{6}$|hl\.leather$',matn(o)): continue
    lo,hi=bb(o)
    if lo.x<11.2: continue
    sz=hi-lo; c=(lo+hi)/2; i+=1; along='y' if sz.y>sz.x else 'x'; dp=max(sz.x,sz.y); th=min(sz.x,sz.y)
    if sz.z>.35 and th<.06:
        rr=random.Random(i*7); long_=sz.z>.92; mat=rr.choice(TH*3+DK) if long_ else rr.choice(MID*2+DK); garment(along,c.x,c.y,hi.z+.004,sz.z,dp,mat,i)
    elif abs(sz.z-.05)<.006: folded(c.x,c.y,lo.z,max(sz.x,.0) if along=='x' else dp,th if along=='x' else th,.054,along,RNG.choice(MID+DK[1:]+TH[:1]),i)
    elif abs(sz.z-.07)<.006:
        # toes point out of the cabinet
        yaw=(0 if along=='x' else -math.pi/2); shoe(c.x,c.y,lo.z,yaw,SHOE[int((c.y if along=='x' else c.x)*6.1+c.z*5)%4],SOLE,i)
    else:
        b=block(sz.x,sz.y,sz.z*.80,CL('box'+str(i),RNG.choice(['#d9cfbf','#8d7a63','#4a443d']),vary=.12),.008,'storage'); b.matrix_world=Matrix.Translation((c.x,c.y,lo.z+sz.z*.40)); freeze(b); l=block(sz.x+.008,sz.y+.008,sz.z*.20,b.data.materials[0],.006,'lid'); l.matrix_world=Matrix.Translation((c.x,c.y,lo.z+sz.z*.90)); freeze(l)
    bpy.data.objects.remove(o)
# pouf by the island: channel-stitched boucle drum
drop(lambda o: tag(o)=='x' and matn(o) in('hl.linen',) and bb(o)[0].x>14.3 and bb(o)[1].z<.5)
def drum(x,z,r,h,mat):
    seg=180; prof=[(0,h+.012),(r*.5,h+.010),(r*.86,h),(r*.97,h*.93),(r,h*.8),(r*1.01,h*.5),(r,h*.2),(r*.97,h*.06),(r*.9,.03),(0,.03)]; o=lathe(prof,mat,seg,'pouf')
    for v in o.data.vertices:
        a=math.atan2(v.co.y,v.co.x); q=math.hypot(v.co.x,v.co.y)
        if q>r*.9: k=1-.022*(1-abs(math.sin(a*14)))**3; v.co.x*=k; v.co.y*=k
    sub(o); place(o,x,0,z); lathe([(0,0),(r*.88,0),(r*.88,.03),(0,.03)],M['black'],64).matrix_world=Matrix.Translation(V(x,0,z))
drum(14.74,2.85,.235,.42,M['bouclew'])
# the vanity mirror: an arch of silvered glass in a thin brass edge, standing off the wall so its light washes the plaster
_m=[bb(o) for o in S.objects if o.type=='MESH' and tag(o).startswith('vanity') and matn(o)=='hl.mirror']; print('VANITY MIRROR',_m)
drop(lambda o: tag(o).startswith('vanity') and (matn(o)=='hl.boucle' or (bb(o)[0].z>.775 and 'walnut' not in matn(o)))); drum(15.98,4.60,.21,.44,M['bouclew'])
for o in S.objects:
    if o.type=='MESH' and tag(o).startswith('vanity') and matn(o)=='hl.boucle': o.data.materials[0]=M['bouclew']
def archmirror(x,y,w,z0,h):      # x: the wall it hangs on (facing -x), y: centre along the wall, z0: lower edge
    def line(g,dx): r=w/2-g; b=.05-g*.4; pts=[(-r+b*(1-math.cos(math.radians(a))),z0+g+b*(1-math.sin(math.radians(a)))) for a in range(0,91,15)]; pts+=[(-u,v) for u,v in reversed(pts)]; t=z0+h-w/2; pts+=[(r*math.cos(math.radians(a)),t+r*math.sin(math.radians(a))) for a in range(0,181,5)]; return [Vector((x+dx,y+u,v)) for u,v in pts]
    def face(p,mat,name): e=bmesh.new(); f=e.faces.new([e.verts.new(q) for q in p]); e.normal_update(); (f.normal_flip() if f.normal.x>0 else None); me=bpy.data.meshes.new(name); e.to_mesh(me); e.free(); return link(me,name,mat,False)
    face(line(0,-.030),M['mirror'],'vglass'); face(line(0,-.026),M['black'],'vback'); tube(line(0,-.027),.0065,M['brass'],True,'vframe'); tube(line(.045,-.012),.005,M['led'],True,'vhalo')
_lo,_hi=(min(a.x for a,_ in _m),max(b.x for _,b in _m)); archmirror(_hi+.012,(_m[0][0].y+_m[0][1].y)/2,.80,.93,1.16)

# ------------------------------------------------------------ books: cloth-bound boards, rounded spine, block of pages
BK=[CL('b%d'%i,c,vary=.10,depth=.3,sheen=0.) for i,c in enumerate(['#2f3a34','#8a4a2f','#d9cdb8','#23262b','#a08a68','#6b2f2a','#e8e2d6'])]
n=0
for o in list(S.objects):
    if o.type!='MESH' or not re.search(r'\.book[123]$|fm\.books\d$',matn(o)): continue
    lo,hi=bb(o); sz=hi-lo; c=(lo+hi)/2; n+=1; mat=BK[(n*5)%7]; t=min(sz)
    if sz.z==t or sz.z<.07: # lying flat
        for z0 in (lo.z+.0015,hi.z-.0015): b=block(sz.x,sz.y,.003,mat,.0008,'board'); b.matrix_world=Matrix.Translation((c.x,c.y,z0)); freeze(b)
        p=block(sz.x-.008,sz.y-.008,sz.z-.006,M['page'],.0005,'pages'); p.matrix_world=Matrix.Translation((c.x+.002,c.y,c.z)); freeze(p); sp=block(.004,sz.y,sz.z,mat,.0015,'spine'); sp.matrix_world=Matrix.Translation((lo.x+.002,c.y,c.z)); freeze(sp); bpy.data.objects.remove(o)
    else: o.data.materials[0]=mat
print('FURNISHED',len(S.objects))

def art(o,img,relief):
    lo,hi=bb(o); u=0 if hi.x-lo.x>hi.y-lo.y else 1; flip=-1 if (u==1 and lo.x>5) or (u==0 and lo.y<-3) else 1
    def uv(b):
        g=b.n('SeparateXYZ',i={0:b.n('NewGeometry').outputs['Position']}); a=b.n('MapRange',i={0:g.outputs[u],1:lo[u] if flip>0 else hi[u],2:hi[u] if flip>0 else lo[u],3:0.,4:1.}); c=b.n('MapRange',i={0:g.outputs[2],1:lo.z,2:hi.z,3:0.,4:1.}); return b.n('CombineXYZ',i={0:a.outputs[0],1:c.outputs[0]}).outputs[0]
    def T(b,p,d=False): t=b.n('TexImage',image=image(p,d)); b.put(t.inputs[0],uv(b)); return t.outputs[0]
    o.data.materials[0]=surface('hl.art'+o.name,lambda b:T(b,img),.75,lambda b:(T(b,img.replace('.jpg','_h.png'),True),relief,.006),0)
for o in list(S.objects):
    if o.type=='MESH' and tag(o).startswith('artwork') and 'map1' in matn(o): art(o,{'artwork25':'gen/art1.jpg','artwork29':'gen/art2.jpg','artwork31':'gen/art3.jpg'}[tag(o)],.9)

# ------------------------------------------------------------ the lived-in side of the dressing room, and the small things every real home has
def floormirror(x,z,w=.95,h=2.05):
    t=math.radians(5.5); ps=[]; fr=M['brass']; r=.012
    g=block(w,.004,h,M['mirror'],0,'glass'); ps.append(g); b=block(w+.01,.012,h+.01,M['black'],.002,'backing'); b.matrix_world=Matrix.Translation((0,.009,0)); ps.append(b)
    c=[]; R=.16
    for (cx,cz,a0) in ((w/2-R,h/2-R,0),(-w/2+R,h/2-R,90),(-w/2+R,-h/2+R,180),(w/2-R,-h/2+R,270)): c+=[Vector((cx+R*math.cos(math.radians(a0+q*7.5)),-.004,cz+R*math.sin(math.radians(a0+q*7.5)))) for q in range(13)]
    cu=bpy.data.meshes.new('m'); bm=bmesh.new(); bm.faces.new([bm.verts.new((p.x,-.003,p.z)) for p in c]); bm.to_mesh(cu); bm.free(); bpy.data.objects.remove(g); bpy.data.objects.remove(b); g=link(cu,'glass',M['mirror'],False)
    e=bmesh.new(); vs=[e.verts.new((p.x,.004,p.z)) for p in c]; e.faces.new(vs); bk=bpy.data.meshes.new('b'); e.to_mesh(bk); e.free(); b=link(bk,'backing',M['black'],False); f_=tube([p+Vector((0,.002,0)) for p in c],r,fr,True,'frame')
    for q in (g,b,f_): q.matrix_world=Matrix.Translation(V(x,h/2*math.cos(t)+r,z))@Matrix.Rotation(math.pi/2,4,'Z')@Matrix.Rotation(-t,4,'X'); freeze(q)
floormirror(11.26+.145,4.85)
def bench(x,z,L=1.25):
    ps=[]; s_=softbox(.44,L,.12,M['bouclew'],2.8,.05); place(s_,0,.41,0); ps.append(s_)
    for a in (-1,1):
        for c in (-1,1): ps.append(leg((a*.17,c*(L/2-.10),0),(a*.17,c*(L/2-.10),.35),.010,.014,M['brass']))
        ps.append(leg((a*.17,-L/2+.10,.34),(a*.17,L/2-.10,.34),.008,.008,M['brass']))
    group(ps,x,0,z)
bench(11.26+.32,3.35); p=pillow(.42,.42,M['velvetgreen']); p.matrix_world=Matrix(); place(p,11.26+.30,.60,2.98,0,math.radians(62)); 
folded(11.58,-3.72,.478,.34,.26,.06,'x',M['throw'],5)
def plate(x,y,z,facing,n=1):   # light switches and sockets
    w=.086*n; o=block(w,.009,.086,M['trimring'],.003,'plate'); R=Matrix.Rotation({'z+':math.pi,'z-':0,'x+':math.pi/2,'x-':-math.pi/2}[facing],4,'Z'); T=Matrix.Translation(V(x,y,z))@R; o.matrix_world=T; freeze(o)
    for i in range(n): k=block(.062,.004,.062,M['trim'],.002,'key'); k.matrix_world=T@Matrix.Translation(((i-(n-1)/2)*.086,-.0055,0)); freeze(k)
plate(10.32,1.15,D-.005,'z-',2); plate(11.14-.005,1.15,5.72,'x-',1); plate(11.26+.005,1.15,5.72,'x+',2); plate(5.62,.32,.005,'z+',2); plate(16.86-.005,.32,3.55,'x-',2); plate(.005,.32,4.7,'x+',1); plate(4.9,1.15,.005,'z+',1)
def diffuser(x,z,L,axis='x'): # linear air-conditioning slots in the ceiling
    for q in (-.018,.018): o=block(L if axis=='x' else .014,.014 if axis=='x' else L,.02,M['black'],0,'slot'); o.matrix_world=Matrix.Translation(V(x+(q if axis!='x' else 0),CEIL+.0085,z+(q if axis=='x' else 0))); freeze(o)
    o=block((L+.05) if axis=='x' else .085,.085 if axis=='x' else L+.05,.003,M['trimring'],.001,'frame'); o.matrix_world=Matrix.Translation(V(x,CEIL-.001,z)); freeze(o)
    for q in (-.018,.018): o=block(L if axis=='x' else .012,.012 if axis=='x' else L,.002,M['black'],0,'slot'); o.matrix_world=Matrix.Translation(V(x+(q if axis!='x' else 0),CEIL-.0032,z+(q if axis=='x' else 0))); freeze(o)
diffuser(2.8,4.05,1.5); diffuser(8.0,5.6,1.8); diffuser(14.0,5.6,1.5)
put('wooden_cutting_board',3.18,.901,.36,.25,.85); o=put('lemon',3.10,.925,.36,.4)
def bottle(x,z,y,r,h,m,cap):
    place(lathe([(0,0),(r,0),(r*1.02,h*.05),(r,h*.55),(r*.75,h*.68),(r*.32,h*.78),(r*.30,h*.95),(0,h*.95)],m,48,'bottle'),x,y,z); place(lathe([(0,h*.95),(r*.36,h*.95),(r*.36,h*1.03),(0,h*1.03)],cap,32),x,y,z)
M['oil']=surface('hl.oil',(.10,.085,.012),.04,None,0,Transmission_Weight=.75,Coat_Weight=1.); bottle(3.42,.17,.90,.032,.27,M['oil'],M['black']); bottle(3.50,.20,.90,.028,.20,M['ceramic'],M['oak'])

# ------------------------------------------------------------ dressing table: a tray of perfume, a round box, a small vase
M['pglass']=surface('hl.pglass',(1.,1.,1.),.01,None,0,Transmission_Weight=1.,IOR=1.45)
for i,(px,pz,w_,h_,c_) in enumerate(((16.60,4.98,.052,.085,'#d9a04e'),(16.53,4.90,.040,.115,'#e9c7a8'),(16.63,4.87,.060,.060,'#b9874a'))):
    M['pf%d'%i]=surface('hl.pf%d'%i,hexc(c_),.02,None,0,Transmission_Weight=.92,IOR=1.36)
    g=block(w_,w_*.55,h_,M['pf%d'%i],.006,'perfume'); place(g,px,.789+h_/2,pz,math.radians(80+i*9)); place(lathe([(0,0),(w_*.20,0),(w_*.20,.026),(0,.026)],M['brass'],32),px,.789+h_,pz)
place(lathe([(0,0),(.125,0),(.128,.003),(.128,.010),(.124,.010),(.122,.004),(0,.004)],M['brass'],96,'tray'),16.59,.780,4.92)
place(lathe([(0,0),(.035,0),(.052,.03),(.055,.07),(.040,.115),(.018,.145),(.016,.165),(.020,.172),(.013,.170),(0,.16)],M['ceramic'],64,'vase'),16.66,.780,4.62)
# leaf cards of the vase plant come on a black sheet: cut them out by brightness, keep only leaf
for m in bpy.data.materials:
    if m.name.startswith('searsia_lucida_leaves') and m.node_tree:
        nt_=m.node_tree; p=next(n for n in nt_.nodes if n.type=='BSDF_PRINCIPLED'); src=p.inputs['Base Color'].links[0].from_socket
        sp=nt_.nodes.new('ShaderNodeSeparateColor'); nt_.links.new(src,sp.inputs[0]); gt=nt_.nodes.new('ShaderNodeMath'); gt.operation='GREATER_THAN'; gt.inputs[1].default_value=.034; nt_.links.new(sp.outputs[1],gt.inputs[0]); nt_.links.new(gt.outputs[0],p.inputs['Alpha'])
        hs=nt_.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value=1.45; nt_.links.new(src,hs.inputs['Color']); nt_.links.new(hs.outputs[0],p.inputs['Base Color'])
