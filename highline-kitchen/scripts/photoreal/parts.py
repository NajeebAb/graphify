# How things are made: cloth simulation, upholstery, turned shapes, scans, plants, books. Run by furnish.py and style.py.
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

# ------------------------------------------------------------ upholstery and rugs
def sofa(x,z,L=2.5,mat=None,scatter=('rust','cream','velvetgreen','mustard'),rot=0):
    parts=[]; dp=.98; arm=.20; seat=(L-2*arm)/3; mat=mat or M['sofa']
    base=softbox(L-.02,dp-.06,.17,mat,.3,.03,shrink=-.002,welt=False); place(base,0,.225,0); parts.append(base)
    for s in (-1,1): a=softbox(arm,dp,.46,mat,1.5,.045); place(a,s*(L/2-arm/2),.37,0); parts.append(a)
    bk=softbox(L-2*arm+.02,.20,.52,mat,.5,.045,shrink=-.004,welt=False); place(bk,0,.50,dp/2-.10); parts.append(bk)
    for i in range(3):
        cx=(i-1)*seat; c=softbox(seat-.008,.74,.175,mat,3.4,.045); place(c,cx,.40,-.085,RNG.uniform(-.006,.006)); parts.append(c)
        b=softbox(seat-.02,.20,.46,mat,4.2,.06,shrink=-.045); place(b,cx,.70,.245,RNG.uniform(-.02,.02),math.radians(-13)); parts.append(b)
    for sx in (-1,1):
        for sz in (-1,1): parts.append(leg((sx*(L/2-.16),-sz*(dp/2-.13),0),(sx*(L/2-.16),-sz*(dp/2-.13),.15),.014,.018,M['blackmetal']))
    for (w,m,px,pz,py,ro,ti) in ((.50,scatter[0],-(L/2-.42),.06,.70,.30,-24),(.44,scatter[1],-(L/2-.73),-.02,.665,.10,-28),(.50,scatter[2],L/2-.39,.06,.70,-.28,-24),(.40,scatter[3],L/2-.69,-.03,.645,-.08,-30)):
        p=pillow(w,w,M[m]); p.matrix_world=Matrix(); place(p,px,py,pz,ro,math.radians(90+ti)); parts.append(p)
    group(parts,x,0,z,rot)
def rugmesh(x,z,w,d,mat,h=.013,r=.03,name='rug'):
    o=block(w,d,h,mat,.004,name); place(o,x,h/2+.0005,z); freeze(o); return o
def rugmat(name,x,z,w,d,img): # the design is painted once across the whole rug; pile gives it depth
    def col(b):
        mp=b.n('Mapping',i={0:b.n('NewGeometry').outputs['Position'],1:(-(x-w/2)/w,-(-z-d/2)/d,0),3:(1/w,1/d,1)}); t=b.n('TexImage',image=image(img)); b.put(t.inputs[0],mp.outputs[0]); f=ramp(b,noise(b,330,3,.7),.72,1.16); return b.n('MixRGB',blend_type='MULTIPLY',i={0:1.,1:t.outputs[0],2:f}).outputs[0]
    return surface(name,col,.97,lambda b:(noise(b,420,4,.75),1.,.007),0,Sheen_Weight=.45,Sheen_Roughness=.5)
def chair(mat,seat_h=.475,stool=False,legs=None,back=None):
    w=.47 if not stool else .43; parts=[]; m=legs or M['blackmetal']; st=softbox(w,.46 if not stool else .42,.085,mat,2.6,.10,welt=True); place(st,0,seat_h-.045,0); parts.append(st)
    hb=back or (.40 if not stool else .27); b=softbox(w+.01,.065,hb,mat,2.4,.028,cell=.02); bendx(b,.62); place(b,0,seat_h+.05+hb/2+(.03 if not stool else .06),.205 if not stool else .185,0,math.radians(-9)); parts.append(b)
    H=seat_h-.09
    for sx in (-1,1):
        for sz in (-1,1): parts.append(leg((sx*(w/2+.005),-sz*.215,0),(sx*(w/2-.05),-sz*.165,H),.0075,.0125,m))
        parts.append(leg((sx*(w/2-.09),-.19,H+.01),(sx*(w/2-.075),-.232,seat_h+.20),.008,.008,m))
    if stool:
        k=.30; e=lambda sx,sz:(sx*(w/2+.005-.055*k/H),-sz*(.215-.05*k/H),k)
        for a,b_ in (((-1,-1),(1,-1)),((1,-1),(1,1)),((1,1),(-1,1)),((-1,1),(-1,-1))): parts.append(leg(e(*a),e(*b_),.007,.007,m))
    return parts
def drum(x,z,r,h,mat):
    seg=180; prof=[(0,h+.012),(r*.5,h+.010),(r*.86,h),(r*.97,h*.93),(r,h*.8),(r*1.01,h*.5),(r,h*.2),(r*.97,h*.06),(r*.9,.03),(0,.03)]; o=lathe(prof,mat,seg,'pouf')
    for v in o.data.vertices:
        a=math.atan2(v.co.y,v.co.x); q=math.hypot(v.co.x,v.co.y)
        if q>r*.9: k=1-.022*(1-abs(math.sin(a*14)))**3; v.co.x*=k; v.co.y*=k
    sub(o); place(o,x,0,z); lathe([(0,0),(r*.88,0),(r*.88,.03),(0,.03)],M['black'],64).matrix_world=Matrix.Translation(V(x,0,z))

# ------------------------------------------------------------ on the table and the worktop
bowl=lambda r,h,m:lathe([(0,.004),(r*.42,.004),(r*.45,0),(r*.50,.004),(r*.74,h*.35),(r*.93,h*.78),(r,h),(r*.985,h+.003),(r*.965,h),(r*.89,h*.78),(r*.69,h*.38),(r*.4,h*.14),(0,h*.11)],m,96,'bowl')
def fruit(x,y,z,r,kinds,n):
    a=0
    for i in range(n):
        k=kinds[i%len(kinds)]; ring=0 if i<max(3,n-2) else 1; rr=r*(.47 if ring==0 else .12); a+=2*math.pi/max(3,n-2); o=put(k,0,0,0); T=Matrix.Translation(V(x+rr*math.cos(a),y+(.025 if ring==0 else .071),z+rr*math.sin(a)))@Matrix.Rotation(RNG.uniform(0,6),4,'Z')@Matrix.Translation((0,0,.036))@Matrix.Rotation(RNG.uniform(1.0,1.8) if k=='lemon' else RNG.uniform(-.3,.3),4,'X')@Matrix.Translation((0,0,-.045))
        for q in o: q.matrix_world=T@q.matrix_world
def bottle(x,z,y,r,h,m,cap):
    place(lathe([(0,0),(r,0),(r*1.02,h*.05),(r,h*.55),(r*.75,h*.68),(r*.32,h*.78),(r*.30,h*.95),(0,h*.95)],m,48,'bottle'),x,y,z); place(lathe([(0,h*.95),(r*.36,h*.95),(r*.36,h*1.03),(0,h*1.03)],cap,32),x,y,z)

# ------------------------------------------------------------ plants
def pot(x,z,r,h,m): 
    place(lathe([(0,0),(r*.70,0),(r*.74,.006),(r*.95,h*.55),(r,h*.97),(r*.985,h),(r*.93,h),(r*.92,h*.9),(0,h*.9)],m,96,'pot'),x,0,z)
    o=lathe([(0,.012),(r*.4,.010),(r*.7,.006),(r*.915,0)],M['soil'],64,'soil'); place(o,x,h*.885,z)
def stems(x,y,z,k,s,rot,n=1): put('searsia_lucida',x,y,z,rot,s,f'_{k}_LOD0')
def cutleaves():
    """The leaf cards of the vase plant come on a black sheet: cut them out by brightness, keep only leaf."""
    for m in bpy.data.materials:
        if m.name.startswith('searsia_lucida_leaves') and m.node_tree:
            nt_=m.node_tree; p=next(n for n in nt_.nodes if n.type=='BSDF_PRINCIPLED'); src=p.inputs['Base Color'].links[0].from_socket
            sp=nt_.nodes.new('ShaderNodeSeparateColor'); nt_.links.new(src,sp.inputs[0]); gt=nt_.nodes.new('ShaderNodeMath'); gt.operation='GREATER_THAN'; gt.inputs[1].default_value=.034; nt_.links.new(sp.outputs[1],gt.inputs[0]); nt_.links.new(gt.outputs[0],p.inputs['Alpha'])
            hs=nt_.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value=1.45; nt_.links.new(src,hs.inputs['Color']); nt_.links.new(hs.outputs[0],p.inputs['Base Color'])

# ------------------------------------------------------------ cloth-bound books
CL=lambda n,c,**k: fabric('hl.g'+n,hexc(c),**k)
BK=[CL('b%d'%i,c,vary=.10,depth=.3,sheen=0.) for i,c in enumerate(['#2f3a34','#8a4a2f','#d9cdb8','#23262b','#a08a68','#6b2f2a','#e8e2d6'])]
def bindbooks():
    n=0
    for o in list(S.objects):
        if o.type!='MESH' or not re.search(r'\.book[123]$|fm\.books\d$',matn(o)): continue
        lo,hi=bb(o); sz=hi-lo; c=(lo+hi)/2; n+=1; mat=BK[(n*5)%7]; t=min(sz)
        if sz.z==t or sz.z<.07: # lying flat
            for z0 in (lo.z+.0015,hi.z-.0015): b=block(sz.x,sz.y,.003,mat,.0008,'board'); b.matrix_world=Matrix.Translation((c.x,c.y,z0)); freeze(b)
            p=block(sz.x-.008,sz.y-.008,sz.z-.006,M['page'],.0005,'pages'); p.matrix_world=Matrix.Translation((c.x+.002,c.y,c.z)); freeze(p); sp=block(.004,sz.y,sz.z,mat,.0015,'spine'); sp.matrix_world=Matrix.Translation((lo.x+.002,c.y,c.z)); freeze(sp); bpy.data.objects.remove(o)
        else: o.data.materials[0]=mat

# ------------------------------------------------------------ small things on the walls and the ceiling
def art(o,img,relief):
    lo,hi=bb(o); u=0 if hi.x-lo.x>hi.y-lo.y else 1; flip=-1 if (u==1 and lo.x>5) or (u==0 and lo.y<-3) else 1
    def uv(b):
        g=b.n('SeparateXYZ',i={0:b.n('NewGeometry').outputs['Position']}); a=b.n('MapRange',i={0:g.outputs[u],1:lo[u] if flip>0 else hi[u],2:hi[u] if flip>0 else lo[u],3:0.,4:1.}); c=b.n('MapRange',i={0:g.outputs[2],1:lo.z,2:hi.z,3:0.,4:1.}); return b.n('CombineXYZ',i={0:a.outputs[0],1:c.outputs[0]}).outputs[0]
    def T(b,p,d=False): t=b.n('TexImage',image=image(p,d)); b.put(t.inputs[0],uv(b)); return t.outputs[0]
    o.data.materials[0]=surface('hl.art'+o.name,lambda b:T(b,img),.75,lambda b:(T(b,img.replace('.jpg','_h.png'),True),relief,.006),0)
def plate(x,y,z,facing,n=1):   # light switches and sockets
    w=.086*n; o=block(w,.009,.086,M['trimring'],.003,'plate'); R=Matrix.Rotation({'z+':math.pi,'z-':0,'x+':math.pi/2,'x-':-math.pi/2}[facing],4,'Z'); T=Matrix.Translation(V(x,y,z))@R; o.matrix_world=T; freeze(o)
    for i in range(n): k=block(.062,.004,.062,M['trim'],.002,'key'); k.matrix_world=T@Matrix.Translation(((i-(n-1)/2)*.086,-.0055,0)); freeze(k)
def diffuser(x,z,L,axis='x'): # linear air-conditioning slots in the ceiling
    for q in (-.018,.018): o=block(L if axis=='x' else .014,.014 if axis=='x' else L,.02,M['black'],0,'slot'); o.matrix_world=Matrix.Translation(V(x+(q if axis!='x' else 0),CEIL+.0085,z+(q if axis=='x' else 0))); freeze(o)
    o=block((L+.05) if axis=='x' else .085,.085 if axis=='x' else L+.05,.003,M['trimring'],.001,'frame'); o.matrix_world=Matrix.Translation(V(x,CEIL-.001,z)); freeze(o)
    for q in (-.018,.018): o=block(L if axis=='x' else .012,.012 if axis=='x' else L,.002,M['black'],0,'slot'); o.matrix_world=Matrix.Translation(V(x+(q if axis!='x' else 0),CEIL-.0032,z+(q if axis=='x' else 0))); freeze(o)
