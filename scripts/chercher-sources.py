"""Cherche une source Wikipédia pour chaque réponse de la banque : banque/sources.tsv, puis data/sources.json.

Une source est gardée quand la réponse et les mots de la question se trouvent dans un même passage de l'article.
Ce contrôle est automatique : il aide à vérifier, il ne remplace pas une relecture.
Les articles notés à la main dans banque/sources-choisies.tsv passent avant la recherche.
Lancé par .github/workflows/sources.yml. Reprend là où il s'est arrêté.
"""
import html,json,os,re,time,unicodedata,urllib.error,urllib.parse,urllib.request
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D=json.load(open(ROOT+'/data/banque.json',encoding='utf8'))['items']; TSV=ROOT+'/banque/sources.tsv'; JSONF=ROOT+'/data/sources.json'
out={}
if os.path.exists(TSV):
    for l in open(TSV,encoding='utf8'):
        c=l.rstrip('\n').split('\t')
        if not l.startswith('#') and len(c)==4: out[c[0]]=[float(c[1]),c[2],c[3]]
STOP=set("le la les un une des du de d l et ou en au aux a à dans sur pour par avec sans que qui quoi quel quelle quels quelles comment combien est sont ont on il elle ils elles ce cette ces se sa son ses ne pas plus fait faire faut trouve appelle nomme quand où y t s n c qu m j si tout tous très bien veut dire peut être était été a-t-il est-ce plutôt deux donc surtout même comme lequel laquelle souvent".split())
def norm(s): return ''.join(c for c in unicodedata.normalize('NFD',s.lower().replace('œ','oe').replace('’',"'")) if not unicodedata.combining(c))
def words(s): return [w for w in re.findall(r"[a-z0-9]+",norm(s)) if (len(w)>2 or w.isdigit()) and w not in {norm(x) for x in STOP}]
stem=lambda w: w if w.isdigit() else w.rstrip('sx')[:7]
NUM={'un':1,'deux':2,'trois':3,'quatre':4,'cinq':5,'six':6,'sept':7,'huit':8,'neuf':9,'dix':10,'onze':11,'douze':12}
def clean(t):
    t=re.sub(r'<ref[^>]*/>|<ref.*?</ref>|<!--.*?-->','',t,flags=re.S)
    for _ in range(3): t=re.sub(r'\{\{(?:unité|nobr|nombre|formatnum:|citation|lang\|\w+)\|?([^{}|]*)\|?([^{}|]*)[^{}]*\}\}',r'\1 \2',t,flags=re.I)
    return re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]',r'\1',t).replace("'''",'').replace("''",'').replace('\xa0',' ')
def jobs():
    for q in D:
        d=q['data']; v=d.get('variant')
        if q['type']=='N' and not v: yield q['id'],d['question'],d['answer'+d['correctAnswer']]
    for q in D:
        d=q['data']
        if q['type']=='L':
            for i,x in enumerate(d['questions']): yield q['id']+'#'+str(i),d['name']+' '+x['q'] if len(words(x['q']))<2 else x['q'],x['a']
    for q in D:
        if q['type']=='S' and norm(q['data']['answer'])!='les deux': yield q['id'],q['data']['question'].split(' : ')[-1],q['data']['answer']
    for q in D:
        if q['type']=='B' : yield q['id'],q['data']['question'],q['data'].get('hostNote','')
        if q['type']=='M' : yield q['id'],q['data']['answer'],q['data'].get('hostNote','')
stat={'ok':0,'no':0}
def fetch(path):
    while True:
        try:
            r=urllib.request.urlopen(urllib.request.Request('https://fr.wikipedia.org/w/index.php?'+path,headers={'User-Agent':'BurgerQuizSourceCheck/1.0'}),timeout=40); stat['ok']+=1; time.sleep(1.2); return r.read().decode('utf8','ignore')
        except urllib.error.HTTPError as e:
            if e.code==404: time.sleep(1.2); return ''
            stat['no']+=1; time.sleep(int(e.headers.get('Retry-After') or 5)+1)
        except Exception: time.sleep(8)
pages={}
def raw(title):
    if title not in pages: pages[title]=fetch(urllib.parse.urlencode(dict(title=title,action='raw')))
    return pages[title]
def get(term):
    h=fetch(urllib.parse.urlencode(dict(search=term,ns0=1,fulltext=1)))
    ts=list(dict.fromkeys(html.unescape(x) for x in re.findall(r'mw-search-result-heading[^>]*>\s*(?:<[^>]*>\s*)*?<a href="[^"]*" title="([^"]+)"',h)))[:3]
    if not ts: ts=list(dict.fromkeys(html.unescape(x) for x in re.findall(r'<a href="/wiki/[^":]+" title="([^"]+)" data-serp-pos',h)))[:3]
    for x in ts: yield {'title':x,'revisions':[{'slots':{'main':{'*':raw(x)}}}]}
def best(q,a,pages):
    A=[stem(w) for w in words(a)] or [norm(a).strip()]; Q=list(dict.fromkeys(stem(w) for w in words(q) if stem(w) not in A)); top=None
    alt={k:str(v) for k,v in NUM.items()}
    for p in pages:
        t=clean(p['revisions'][0]['slots']['main']['*']); T=norm(p['title'])
        for para in re.split(r'\n+|(?<=[.!?]) (?=[A-ZÉÀ])',t):
            ws={stem(w) for w in re.findall(r"[a-z0-9]+",norm(para))}; tw={stem(w) for w in re.findall(r"[a-z0-9]+",T)}
            ha=sum(1 for w in A if w in ws or w in tw or alt.get(w) in ws)/len(A); hq=sum(1 for w in Q if w in ws or w in tw)
            inp=any(w in ws or alt.get(w) in ws for w in A); s=ha*2+ (hq/max(1,len(Q)))*2
            if inp and ha>=.6 and hq>=min(2,len(Q)) and (not top or s>top[0]): top=(round(s,2),p['title'],para.strip()[:260])
        if top and top[0]>=3.4: break
    return top
def save():
    with open(TSV,'w',encoding='utf8') as f:
        f.write('# question | score | article de Wikipédia (fr) | passage trouvé (CC BY-SA). Fait par scripts/chercher-sources.py\n')
        for id,r in sorted(out.items()): f.write('\t'.join([id,*map(str,r)])+'\n')
    json.dump({id:r[1] for id,r in sorted(out.items()) if r[1]},open(JSONF,'w',encoding='utf8'),ensure_ascii=False,separators=(',',':'))

CHOIX=ROOT+'/banque/sources-choisies.tsv'; LU=ROOT+'/banque/sources-lues.json'
def choisies():
    """Lit les articles choisis à la main et garde le passage où se trouve la réponse. Sans passage : pas de source."""
    if not os.path.exists(CHOIX): return
    choix=dict(l.rstrip('\n').split('\t') for l in open(CHOIX,encoding='utf8') if '\t' in l and l[0]!='#')
    fait=json.load(open(LU,encoding='utf8')) if os.path.exists(LU) else {}
    J={id:(q,a) for id,q,a in jobs()}
    faire={id:t for id,t in choix.items() if id in J and fait.get(id)!=t}
    titres=list(dict.fromkeys(t.split('#')[0] for ts in faire.values() if ts!='-' for t in ts.split(';'))); lus={}
    print(len(faire),'choix,',len(titres),'articles à lire',flush=True)
    for i in range(0,len(titres),20):
        lot=titres[i:i+20]
        while lot:
            u='https://fr.wikipedia.org/w/api.php?'+urllib.parse.urlencode(dict(action='query',prop='revisions',rvprop='content',rvslots='main',format='json',formatversion=2,redirects=1,titles='|'.join(lot)))
            try: r=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'BurgerQuizSourceCheck/1.0'}),timeout=60))['query']
            except urllib.error.HTTPError as e: time.sleep(int(e.headers.get('Retry-After') or 5)+1); continue
            except Exception: time.sleep(8); continue
            vers={x['from']:x['to'] for k in ('normalized','redirects') for x in r.get(k,[])}; P={p['title']:p for p in r['pages']}
            for t in list(lot):
                x=t
                for _ in range(3): x=vers.get(x,x)
                p=P.get(x)
                if p and ('revisions' in p or 'missing' in p or 'invalid' in p): lus[t]=p if 'revisions' in p else None; lot.remove(t)
            time.sleep(1.2)
        print(len(lus),'lus',flush=True)
    for id,ts in faire.items():
        q,a=J[id]; r=None
        for t in ts.split(';'):
            t,_,mots=t.partition('#'); p=lus.get(t)
            if not p: continue
            p={'title':p['title'],'revisions':[{'slots':{'main':{'*':p['revisions'][0]['slots']['main']['content']}}}]}
            r=repere(q,p,mots) if mots else passage(q,a,p,liste=id[0]=='M' and q.startswith('Citez'))
            if r: break
        out[id]=[r[0],r[1],re.sub(r'\s+',' ',r[2])[:240]] if r else [0,'','']; fait[id]=ts
    json.dump(dict(sorted(fait.items())),open(LU,'w',encoding='utf8'),ensure_ascii=False,indent=0)
    save()
def repere(q,p,mots):
    """« Titre#mot+mot » : ces mots, choisis à la main, doivent être ensemble dans un paragraphe de l'article."""
    t=clean(p['revisions'][0]['slots']['main']['*']); Q={stem(w) for w in words(q)}; M=[norm(m).strip() for m in mots.split('+')]; top=None
    for para in re.split(r'\n+|(?<=[.!?]) (?=[A-ZÉÀ])',t):
        n=' '.join(re.sub(r'[\u00a0\u202f’]',lambda m:"'" if m[0]=='’' else ' ',norm(para)).split())
        if not all(re.search(r'(?<![a-z0-9])'+re.escape(m),n) for m in M): continue
        s=2+.3*len(Q&{stem(w) for w in re.findall(r'[a-z0-9]+',n)})
        if not top or s>top[0]:
            i=max(0,para.lower().find(mots.split('+')[0][:4])-120); top=(round(s,2),p['title'],para.strip()[i:i+260])
    return top
def passage(q,a,p,liste=False):
    """L'article est déjà le bon : la réponse (avant la virgule ou le point) doit s'y trouver, au plus près des mots de la question."""
    court=re.split(r'[.(,]| ou ',a)[0] if not liste else a
    if not liste and words(court) and best(q,court,[p]): return best(q,court,[p])
    t=clean(p['revisions'][0]['slots']['main']['*']); titre={stem(w) for w in words(p['title'])}
    A=[stem(w) for w in words(court)] or [norm(court).strip()]; Q={stem(w) for w in words(q)}-set(A)|(titre-set(A)); alt={k:str(v) for k,v in NUM.items()}; top=None; tous=set()
    for para in re.split(r'\n+|(?<=[.!?]) (?=[A-ZÉÀ])',t):
        ws={stem(w) for w in re.findall(r'[a-z0-9]+',norm(para))}; tous|=ws
        ha=sum(1 for w in A if w in ws or alt.get(w) in ws)/len(A); hq=len(Q&ws)
        s=ha*2+hq*.3
        if ha>=(.2 if liste else .6) and (hq or liste) and (not top or s>top[0]): top=(round(s,2),p['title'],para.strip()[:260])
    if liste and sum(w in tous for w in A)/len(A)<.6: return None
    return top

choisies()
todo=[(id,q,a) for id,q,a in jobs() if a and id not in out]
alive={id for id,_,_ in jobs()}
for id in [x for x in out if x not in alive]: del out[id]
print(len(todo),'à chercher',flush=True)
stop=time.time()+60*float(os.environ.get('MINUTES','330'))
for n,(id,q,a) in enumerate(todo,1):
    if time.time()>stop: break
    k=[w for w in re.findall(r"[\w'-]+",q) if words(w)]
    b=best(q,a,get(' '.join(k+[a])[:280])) or best(q,a,get(' '.join(k)[:280]))
    out[id]=[b[0],b[1],re.sub(r'\s+',' ',b[2])[:200]] if b else [0,'','']
    if n%20==0: save(); print(n,stat,flush=True)
save()
print(sum(1 for r in out.values() if r[1]),'sources pour',len(out),'questions')
