"""Furniture and plants for the live 3D: the same pieces the photo renders use, thinned out for the web.

    SITE=<site folder> python web-models.py [name …]        (run inside the Blender folder, like style.py)

Writes public/models/<name>.bin: [uint32 length][JSON][data]. JSON: { parts: [{ m: material slot, n: vertices, i: indices, lo, size, uv?: [u0, v0, du, dv] }] };
data per part: uint16 position ×3 (scaled into lo..lo+size), int8 normal ×3, uint16 uv ×2 (scans only), uint16 indices. Leaf pictures go to public/img/tex.
"""
import bpy,sys,os,json,math,re,random,time
from mathutils import Vector,Matrix
ROOT=os.getcwd(); HERE=os.path.dirname(os.path.abspath(__file__)); SITE=os.environ['SITE']; OUT=f'{SITE}/public/models'; os.makedirs(OUT,exist_ok=True); ONLY=sys.argv[1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='io_scene_gltf2'); S=bpy.context.scene; EVE=False; random.seed(4)
V=lambda x,y,z: Vector((x,-z,y))
exec(open(f'{HERE}/mats.py').read()); exec(open(f'{HERE}/parts.py').read())
src=open(f'{HERE}/style.py').read()
for fn in ('espresso','woodstool','rattan'): a=src.index(f'def {fn}('); b=re.search(r'\n(?=\S)',src[a:]); exec(src[a:a+b.start()])
import numpy as np
from PIL import Image as PI
def slot(n):
    m=bpy.data.materials.get('w.'+n) or bpy.data.materials.new('w.'+n); return m
def thin(o,tris):
    o.data.calc_loop_triangles(); n=len(o.data.loop_triangles)
    if n>tris: m=o.modifiers.new('d','DECIMATE'); m.ratio=tris/n; me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data=me
    return o
def write(name,parts):
    """parts: [(object, slot, triangle budget, leafy centre or None)]"""
    groups={}
    for o,s,t,leaf in parts:
        o.data=o.data.copy(); o.data.transform(o.matrix_world); o.matrix_world=Matrix(); o.parent=None; thin(o,t); me=o.data; me.calc_loop_triangles(); L=len(me.loops)
        co=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); vi=np.empty(L,np.int32); me.loops.foreach_get('vertex_index',vi); no=np.empty(L*3,np.float32); me.corner_normals.foreach_get('vector',no); no=no.reshape(-1,3); tr=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('loops',tr)
        P=co[vi]; uv=np.zeros((L,2),np.float32)
        if me.uv_layers: me.uv_layers.active.uv.foreach_get('vector',(u:=np.empty(L*2,np.float32))); uv=u.reshape(-1,2)
        if leaf is not None: d=P-np.array(leaf,np.float32); d/=np.linalg.norm(d,axis=1,keepdims=True)+1e-6; no=d*.75+np.array([0,0,.45],np.float32); no/=np.linalg.norm(no,axis=1,keepdims=True)   # light a plant as a soft crown, not as single cards
        g=groups.setdefault(s,[[],[],[]]); g[0].append(P[tr]); g[1].append(no[tr]); g[2].append(uv[tr])
    head,blob=[],b''
    for s,(P,Nn,U) in groups.items():
        P,Nn,U=map(np.concatenate,(P,Nn,U)); P=np.stack([P[:,0],P[:,2],-P[:,1]],1); Nn=np.stack([Nn[:,0],Nn[:,2],-Nn[:,1]],1); lo=P.min(0); size=np.maximum(P.max(0)-lo,1e-5); tx=s.startswith('t-'); u0=U.min(0); du=np.maximum(U.max(0)-u0,1e-5)
        q=np.concatenate([np.round((P-lo)/size*65535),np.round(Nn*127)+200,np.round((U-u0)/du*65535) if tx else np.zeros_like(U)],1).astype(np.int64); uq,inv=np.unique(q,axis=0,return_inverse=True); assert len(uq)<65536,(name,s,len(uq))
        if len(blob)%2: blob+=b'\0'
        e={'m':s,'n':len(uq),'i':len(inv),'lo':[round(float(x),5) for x in lo],'size':[round(float(x),5) for x in size]}
        blob+=uq[:,:3].astype(np.uint16).tobytes(); 
        if tx: e['uv']=[round(float(x),5) for x in (*u0,*du)]; blob+=uq[:,6:].astype(np.uint16).tobytes()
        blob+=inv.astype(np.uint16).tobytes()+(uq[:,3:6]-200).astype(np.int8).tobytes(); head.append(e)
    h=json.dumps({'parts':head},separators=(',',':')).encode(); h+=b' '*((4-len(h)%4)%4); open(f'{OUT}/{name}.bin','wb').write(len(h).to_bytes(4,'little')+h+blob)
    print('MODEL',name,[(e['m'],e['n'],e['i']//3) for e in head],round((len(h)+len(blob))/1024),'KB',flush=True)
def picture(i,out,px=512,alpha=None,val=1.,q=82):
    """The scan's colour picture. alpha: cut the leaves out of the black sheet they were scanned on."""
    import glob; p=[x for x in glob.glob(f'assets/{i}/**/*',recursive=True) if re.search(r'diff.*\.(jpg|png)$',x)][0]; im=PI.open(p).convert('RGB'); a=np.asarray(im,np.float32)/255; a=np.clip(a*val,0,1)
    if alpha:
        g=np.asarray(im.convert('L'),np.float32)/255; m=np.clip((g-.10)/.10,0,1)
        if m.min()>.9: m[:]=1
        # carry the leaf colour out past its edge, so no dark rim shows when the picture is scaled down
        from PIL import ImageFilter; w=(m>.6).astype(np.float32); c=a*w[...,None]; W=w; 
        for r in (3,8,24): cb=np.stack([np.asarray(PI.fromarray((c[...,k]*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)),np.float32)/255 for k in range(3)],-1); wb=np.asarray(PI.fromarray((W*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)),np.float32)/255; f=(W<.5)&(wb>.02); c[f]=(cb/np.maximum(wb,.02)[...,None])[f]; W=np.where(f,1,W)
        im=PI.fromarray((np.dstack([np.clip(c,0,1),m])*255).astype(np.uint8),'RGBA')
    else: im=PI.fromarray((a*255).astype(np.uint8))
    im.resize((px,px),PI.LANCZOS).save(f'{SITE}/public/img/tex/{out}.webp',quality=q,method=5); print('PICTURE',out,os.path.getsize(f'{SITE}/public/img/tex/{out}.webp')//1024,'KB',flush=True)
F,G,L_,W_=slot('fabric'),slot('leg'),slot('fabric2'),slot('wood')
def clear():
    for o in list(S.objects): bpy.data.objects.remove(o)
    LIB.clear()
def kinds(objs,rules):
    out=[]
    for o in objs:
        n=o.material_slots[0].material.name if o.material_slots else ''; r=next((r for r in rules if re.search(r[0],n)),rules[-1]); out.append((o,r[1],r[2],None))
    return out
def fresh(f): before=set(S.objects); r=f(); return [o for o in S.objects if o not in before]
def m_stool(): return kinds(chair(F,.67,True,G),[('fabric','fabric',1100),('leg','leg',60)])
def m_stoolc(): return kinds(chair(F,.67,True,G,.36),[('fabric','fabric',1100),('leg','leg',60)])
def m_stoolw(): return kinds(woodstool(W_),[('wood','wood',900)])
def m_chair(): return kinds(chair(F,legs=G),[('fabric','fabric',1200),('leg','leg',60)])
def m_espresso():
    for k,s in (('steel','steel'),('black','black'),('chrome','chrome'),('trim','white'),('ceramic','ceramic')): M[k]=slot(s)
    objs=fresh(lambda:espresso(0,0,0)); return [(o,re.sub(r'^w\.','',o.material_slots[0].material.name),{'cup':170,'machine':44}.get(re.sub(r'\.\d+$','',o.name),130),None) for o in objs]
def m_fruit():
    objs=fresh(lambda:fruit(0,.008,0,.165,['food_apple_01','lemon'],7)); objs=[o for o in objs if not o.hide_render]; b=bowl(.165,.08,slot('bowl')); return [(b,'bowl',1500,None)]+[(o,'t-apple' if 'apple' in o.name else 't-lemon',420,None) for o in objs]
def m_stems():
    objs=[o for o in fresh(lambda:stems(0,0,0,'f',.72,.6)) if not o.hide_render]; out=[]
    for o in objs:   # one object with bark, leaves and twigs: all share the sheet
        out.append((o,'t-stems',5200,(0,0,.18)))
    return out
def m_plant():
    objs=[o for o in fresh(lambda:put('potted_plant_04',0,0,0)) if not o.hide_render]; return [(o,'t-plant',{'ground':200,'dirt':100,'plant':2600,'pot':700}[re.sub(r'\.\d+$','',o.name).split('_')[-1]],(0,0,.12) if 'plant_04_plant' in o.name else None) for o in objs]
def m_pachira():
    objs=[o for o in fresh(lambda:put('pachira_aquatica_01',0,.302,0,.4,.92,r'_d$|_d\.')) if not o.hide_render]; p=fresh(lambda:pot(0,0,.19,.36,slot('pot')))
    return [(o,'t-pachira' if 'leaves' in o.name else 't-bark',9500 if 'leaves' in o.name else 1200,(0,0,1.15) if 'leaves' in o.name else None) for o in objs]+[(o,'soil' if 'soil' in o.name else 'pot',900,None) for o in p]
def m_sofa():
    for i,k in enumerate(('rust','cream','velvetgreen','mustard')): M[k]=slot(f'pillow{i}')
    M['blackmetal']=G; objs=fresh(lambda:sofa(0,0,2.5,F)); objs=[o for o in objs if o.type=='MESH']; return kinds(objs,[('fabric','fabric',900),('leg','leg',50)]+[(f'pillow{i}',f'pillow{i}',700) for i in range(4)])
def m_table():
    return [(o,'t-table',2200,None) for o in fresh(lambda:put('modern_coffee_table_01',0,0,0,math.pi/2,.95)) if not o.hide_render]
def m_rattan():
    global tube; T=tube
    def tube(points,r,mat,cyclic=True,name='cane'):
        pts=points[::2] if len(points)<40 else points[::3]; cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=r*1.15; cu.bevel_resolution=0; sp=cu.splines.new('POLY'); sp.points.add(len(pts)-1); sp.use_cyclic_u=cyclic
        for p,q in zip(sp.points,pts): p.co=(*q,1)
        o=bpy.data.objects.new(name,cu); S.collection.objects.link(o); cu.materials.append(mat); me=bpy.data.meshes.new_from_object(o); bpy.data.objects.remove(o); return link(me,name,None)
    o=rattan(0,0,0,slot('cane')); tube=T; return [(o,'cane',99999,None)]
ALL={'stool':m_stool,'stool-classic':m_stoolc,'stool-wood':m_stoolw,'chair':m_chair,'espresso':m_espresso,'fruit':m_fruit,'stems':m_stems,'plant':m_plant,'pachira':m_pachira,'sofa':m_sofa,'table':m_table,'rattan':m_rattan}
for n,f in ALL.items():
    if ONLY and n not in ONLY: continue
    clear(); t=time.time(); write(n,f()); print('  ',round(time.time()-t,1),'s',flush=True)
PICS={'fruit':[('food_apple_01','m-apple',256),('lemon','m-lemon',256)],'stems':[('searsia_lucida','m-stems',512,('black','.'),1.3)],'plant':[('potted_plant_04','m-plant',512)],'pachira':[('pachira_aquatica_01','m-pachira',512,(None,'leaves')),('pachira_aquatica_01','m-bark',256,(None,'bark'))],'table':[('modern_coffee_table_01','m-table',512)]}
for n,ps in PICS.items():
    if ONLY and n not in ONLY: continue
    for p in ps:
        if len(p)>3 and p[3][0] is None:
            import glob; f=[x for x in glob.glob(f'assets/{p[0]}/**/*',recursive=True) if re.search(p[3][1]+r'.*diff.*\.(jpg|png)$',x)][0]; PI.open(f).convert('RGB').resize((p[2],p[2]),PI.LANCZOS).save(f'{SITE}/public/img/tex/{p[1]}.webp',quality=80); continue
        picture(*p)
