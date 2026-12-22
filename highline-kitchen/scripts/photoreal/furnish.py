# Everything soft, grown or worn: rebuilt with cloth simulation, scans and proper upholstery. Sizes in metres, site coordinates.
exec(open('parts.py').read())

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
rugmesh(8.0,3.45,3.9,3.1,rugmat('hl.rug1',8.0,3.45,3.9,3.1,'gen/rug1.jpg'),.016); rugmesh(2.75,5.45,3.2,2.5,rugmat('hl.rug2',2.75,5.45,3.2,2.5,'gen/rug2.jpg'),.010); rugmesh(13.51,2.55,2.9,2.2,rugmat('hl.rug3',13.51,2.55,2.9,2.2,'gen/rug3.jpg'),.020); rugmesh(9.57,6.25,1.0,1.5,rugmat('hl.rug4',9.57,6.25,1.0,1.5,'gen/rug4.jpg'),.008)

# ------------------------------------------------------------ dining: six upholstered chairs, stools at the island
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
drop(lambda o: tag(o)=='diningSet28' and matn(o)=='hl.ceramic'); place(bowl(.17,.075,M['potlight']),2.75,.778,5.45); fruit(2.75,.785,5.45,.17,['lemon'],7)
drop(lambda o: tag(o)=='counterDecor9' and matn(o)=='hl.ceramic'); place(bowl(.165,.08,M['potdark']),3.12,.90,2.33); fruit(3.12,.908,2.33,.165,['food_apple_01','lemon'],7)
def candle(x,y,z,h):
    place(lathe([(0,0),(.034,0),(.034,.006),(.012,.014),(.010,.06),(.016,.07),(.016,.085),(.0115,.085),(.0115,.075),(0,.075)],M['brass'],48),x,y,z); place(lathe([(0,.075),(.0108,.075),(.0106,.075+h),(.008,.077+h),(0,.073+h)],M['wax'],32),x,y,z); place(lathe([(0,.07+h),(.0009,.07+h),(.0007,.085+h),(0,.085+h)],M['black'],8),x,y,z)
M['wax']=surface('hl.wax',hexc('#f0ead9'),.45,None,0)
drop(lambda o: tag(o)=='diningSet28' and matn(o)=='hl.brass'); candle(2.33,.777,5.42,.22); candle(2.45,.777,5.50,.16)

# ------------------------------------------------------------ plants
for (x,z,v,s,rot,m,r,h) in ((4.74,.46,'d',.92,.4,'potdark',.19,.36),(10.62,.46,'d',.90,2.2,'potdark',.19,.36),(.50,6.70,'d',.95,4.0,'potlight',.20,.38),(16.40,6.72,'c',1.25,1.0,'potlight',.20,.38)):
    pot(x,z,r,h,M[m]); put('pachira_aquatica_01',x,h*.84,z,rot,s,f'_{v}$|_{v}\\.')
for i,x in enumerate((1.40,1.65,1.90)): put('potted_plant_04',x,1.119,.035,i*1.9,.72+.06*(i%2))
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
bindbooks()
print('FURNISHED',len(S.objects))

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
plate(10.32,1.15,D-.005,'z-',2); plate(11.14-.005,1.15,5.72,'x-',1); plate(11.26+.005,1.15,5.72,'x+',2); plate(5.62,.32,.005,'z+',2); plate(16.86-.005,.32,3.55,'x-',2); plate(.005,.32,4.7,'x+',1); plate(4.9,1.15,.005,'z+',1)
diffuser(2.8,4.05,1.5); diffuser(8.0,5.6,1.8); diffuser(14.0,5.6,1.5)
put('wooden_cutting_board',3.18,.901,.36,.25,.85); o=put('lemon',3.10,.925,.36,.4)
M['oil']=surface('hl.oil',(.10,.085,.012),.04,None,0,Transmission_Weight=.75,Coat_Weight=1.); bottle(3.42,.17,.90,.032,.27,M['oil'],M['black']); bottle(3.50,.20,.90,.028,.20,M['ceramic'],M['oak'])

# ------------------------------------------------------------ dressing table: a tray of perfume, a round box, a small vase
M['pglass']=surface('hl.pglass',(1.,1.,1.),.01,None,0,Transmission_Weight=1.,IOR=1.45)
for i,(px,pz,w_,h_,c_) in enumerate(((16.60,4.98,.052,.085,'#d9a04e'),(16.53,4.90,.040,.115,'#e9c7a8'),(16.63,4.87,.060,.060,'#b9874a'))):
    M['pf%d'%i]=surface('hl.pf%d'%i,hexc(c_),.02,None,0,Transmission_Weight=.92,IOR=1.36)
    g=block(w_,w_*.55,h_,M['pf%d'%i],.006,'perfume'); place(g,px,.789+h_/2,pz,math.radians(80+i*9)); place(lathe([(0,0),(w_*.20,0),(w_*.20,.026),(0,.026)],M['brass'],32),px,.789+h_,pz)
place(lathe([(0,0),(.125,0),(.128,.003),(.128,.010),(.124,.010),(.122,.004),(0,.004)],M['brass'],96,'tray'),16.59,.780,4.92)
place(lathe([(0,0),(.035,0),(.052,.03),(.055,.07),(.040,.115),(.018,.145),(.016,.165),(.020,.172),(.013,.170),(0,.16)],M['ceramic'],64,'vase'),16.66,.780,4.62)
cutleaves()
