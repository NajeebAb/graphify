# Lamps that only the whole home has: table lamps, a soft fill per room, lighting inside the wardrobes. Run by scene.py after lights.py.
for lx in (6.38,9.62): light('POINT',V(lx,.90,4.70),16 if EVE else 2.5,(1.,.74,.46),name='tablelamp',shadow_soft_size=.06)
for (fx,fz,sx,sy,e) in ((8.4,4.0,3.6,2.6,30 if not EVE else 3),(8.2,2.0,3.2,1.2,8 if not EVE else 1.2),(14.0,4.2,2.6,2.2,9 if not EVE else 2)):   # a photographer's soft fill: lights the room, never seen itself
    q=light('AREA',V(fx,CEIL-.35,fz),e,(1.,.93,.85) if not EVE else WL,(0,0,0),'fill',shape='RECTANGLE',size=sx,size_y=sy); q.visible_camera=False; q.visible_glossy=False; q.visible_transmission=False
for (x0,z0,x1,z1) in ((11.40,.62,11.40,3.2),(11.95,.30,14.75,.30)):   # lighting inside the wardrobes, just behind the glass
    n=5
    for i in range(n):
        x,z=x0+(x1-x0)*(i+.5)/n,z0+(z1-z0)*(i+.5)/n; light('AREA',V(x+(.40 if x0==x1 else 0),1.98,z+(0 if x0==x1 else .24)),1.7 if EVE else 2.1,WL,(0,0,0),'ward',shape='RECTANGLE',size=.02 if x0==x1 else .5,size_y=.5 if x0==x1 else .02,spread=math.radians(150))
