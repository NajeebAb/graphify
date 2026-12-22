# python fetch.py model|tex|hdri RES id...   (Poly Haven, CC0)
import json,sys,os,urllib.request,concurrent.futures as cf
kind,res,ids=sys.argv[1],sys.argv[2],sys.argv[3:]
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'highline-tour-build'}),timeout=90).read()
def save(u,p,size=None):
    if os.path.exists(p) and (not size or os.path.getsize(p)==size): return
    os.makedirs(os.path.dirname(p),exist_ok=True); d=get(u); open(p,'wb').write(d)
def one(i):
    f=json.loads(get('https://api.polyhaven.com/files/'+i)); jobs=[]
    if kind=='model':
        r=f['gltf'].get(res) or f['gltf']['1k']; g=r['gltf']; jobs=[(g['url'],f'assets/{i}/{i}.gltf',g['size'])]+[(v['url'],f'assets/{i}/{k}',v['size']) for k,v in g['include'].items()]
    elif kind=='tex':
        for m in ('Diffuse','nor_gl','Rough','AO','Displacement'):
            x=f.get(m,{}).get(res,{}); y=x.get('jpg') or x.get('png')
            if y: jobs.append((y['url'],f'assets/{i}/{m}.'+('jpg' if x.get('jpg') else 'png'),y['size']))
    else: y=f['hdri'][res]['exr'] if 'exr' in f['hdri'][res] else f['hdri'][res]['hdr']; jobs=[(y['url'],f'assets/hdri/{i}.'+y['url'].rsplit('.',1)[1],y['size'])]
    for j in jobs: save(*j)
    return i,round(sum(j[2] for j in jobs)/1e6,1)
def safe(i):
    try: return one(i)
    except Exception as e: return i,0,type(e).__name__,str(e)[:60]
with cf.ThreadPoolExecutor(8) as ex:
    for r in ex.map(safe,ids): print(*r)
