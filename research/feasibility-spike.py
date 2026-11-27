"""Feasibility spike: can rules find evidence cards in real PODC briefs and reproduce coach flags?
Reads Google Docs HTML exports. Not the product; a throwaway check."""
import sys,re,html,json
from html.parser import HTMLParser
from urllib.parse import urlparse,parse_qs,unquote
BLOCK=('p','h1','h2','h3','h4','h5','h6','li')
class P(HTMLParser):
    def __init__(s): super().__init__(); s.blocks=[]; s.cur=None; s.st=[]; s.inlink=0
    def handle_starttag(s,t,a):
        a=dict(a)
        if t in BLOCK: s.cur={'tag':t,'runs':[],'hrefs':[]}; s.blocks.append(s.cur)
        elif t=='span' and s.cur is not None: s.st.append(a.get('style',''))
        elif t=='a' and s.cur is not None:
            s.inlink+=1; h=a.get('href','')
            if 'google.com/url' in h:
                q=parse_qs(urlparse(h).query).get('q',[''])[0]; h=q or h
            if h and not h.startswith('#') : s.cur['hrefs'].append(h)
    def handle_endtag(s,t):
        if t=='span' and s.st: s.st.pop()
        elif t=='a': s.inlink=max(0,s.inlink-1)
        elif t in BLOCK: s.cur=None
    def handle_data(s,d):
        if s.cur is not None and d: s.cur['runs'].append((s.st[-1] if s.st else '',d,bool(s.inlink)))
def g(style,k):
    m=re.search(r'(?:^|;)\s*'+k+r':([^;]+)',style); return m.group(1).strip() if m else ''
def summ(b):
    text=''.join(d for _,d,_ in b['runs']); n=len(text.strip()) or 1
    bold=ital=ul=0; sizes={}
    for sty,d,link in b['runs']:
        k=len(d.strip())
        if g(sty,'font-weight') in('700','bold'): bold+=k
        if g(sty,'font-style')=='italic': ital+=k
        if 'underline' in g(sty,'text-decoration') and not link: ul+=k
        sz=g(sty,'font-size'); sizes[sz]=sizes.get(sz,0)+k
    size=max(sizes,key=sizes.get) if sizes else ''
    return dict(tag=b['tag'],text=re.sub(r'\s+',' ',text.replace('\xa0',' ')).strip(),bold=bold/n,ital=ital/n,ul=ul/n,size=size,hrefs=b['hrefs'])
QUOTE_OPEN='“"“'
def kind(b):
    t=b['text']
    if not t: return 'empty'
    if b['tag'].startswith('h'): return 'heading'
    if t[0] in QUOTE_OPEN and len(t)>60 and not re.search(r'access',t[:400],re.I): return 'quote'
    has_url=bool(b['hrefs']) or 'http' in t
    if (has_url and re.search(r'access',t,re.I)) or (b['size'] in('10pt','8pt','9pt') and re.search(r'(19|20)\d\d|no date',t,re.I) and len(t)<1500 and b['ital']<0.9): return 'cite'
    if has_url and len(t)<160 and re.match(r'\W*https?:',t): return 'cite'
    if b['bold']>=0.9 and len(t)<140: return 'heading'
    if b['ul']>0.25 and len(t)>80: return 'quote'
    return 'analysis'
ORG=r'\b(U\.?S\.?|USDA|Department|Service|Office|Agency|Institute|Administration|Government|State of|Center|Bureau|Federation|Company|News|Corporation|Library|Team|Publishing|AGDAILY|Legis1|National)\b'
def check(card):
    c=card['cite']; q=card['quote']; f=[]
    c0=c.lstrip('-–— ')
    noauth=re.match(r'\W*\[?no author',c0,re.I) or re.search(r'no author( provided| given)?',c0[:400],re.I)
    head=re.split(r'[,(“"]',c0,1)[0].strip()
    if not noauth:
        if c0[:1] in QUOTE_OPEN or c0.lower().startswith('http'): f.append('REJECT author: citation starts with a title/link; name the author or write "No author provided"')
        elif re.search(ORG,head) or len(head.split())>5 or len(head.split())<2:
            if re.match(r'^[A-Z][\w\'-]+, [A-Z][\w\'-]+',c0) and not re.search(ORG,c0[:40]): pass
            else: f.append('REJECT author: no person named and no "No author provided" (starts: %r)'%head[:50])
    if re.match(r'^[A-Z][\w\'’-]+, [A-Z][\w\'’-]+( [A-Z]\.?)?\.',c0) and not re.search(ORG,c0[:30]): f.append('REJECT author order: looks like "Last, First"; write First Last')
    if re.search(r'\bet al\b',c,re.I): f.append('REJECT "et al.": list every author')
    parens=[p for p in re.findall(r'\(([^()]{0,600})\)',c) if len(p.split())>=4]
    if len(parens)==0: f.append('REJECT description: no credentials or publication description in parentheses')
    elif len(parens)==1 and not noauth: f.append('WARN only one description found: needs both author credentials and publication description')
    if not re.search(r'access',c,re.I): f.append('REJECT access date missing')
    urls=card['hrefs'] or re.findall(r'https?:\S+',c)
    if not urls: f.append('REJECT link missing')
    for u in urls:
        p=urlparse(u.strip('<>.,'))
        if p.scheme not in('http','https') or '.' not in p.netloc or ':' in p.netloc.strip(':').split('@')[-1][:1]: f.append('REJECT malformed link: %s'%u[:60])
    if re.search(r'h?ttps?:/[^/]|https?:/:',c,re.I): f.append('REJECT malformed link text')
    cn=re.sub(r'https?:\S+','',c)
    yrs=[int(y) for y in re.findall(r'(?<![\d-])(\d{4})(?![\d-])',cn)]
    bad=[y for y in yrs if y<1900 or y>2026]
    if bad: f.append('REJECT impossible date: %s'%bad)
    if not [y for y in yrs if 1900<=y<=2026] and not re.search(r'no (publication )?date|undated',c,re.I): f.append('REJECT publication date missing (or write "No date provided")')
    if re.search(r'\b[\w-]+\.(gov|com|org|edu)\b',re.sub(r'\([^()]*\)','',cn)) : f.append('WARN publication given as a web address; use its full name')
    if not q: f.append('REJECT no quoted text found under this citation')
    else:
        if q[0] not in QUOTE_OPEN: f.append('REJECT quote has no opening quotation mark')
        if card['ul']<=0.01: f.append('REJECT nothing underlined')
        if re.search(r'\.\.\.|…',q): f.append('REJECT ellipsis in quote (include the whole paragraph)')
    return f
def cards(path):
    p=P(); p.feed(open(path,encoding='utf-8').read())
    bl=[summ(b) for b in p.blocks]; bl=[b for b in bl if b['text']]
    out=[]; tag=''; cur=None; toc=True
    for b in bl:
        k=kind(b)
        if toc and b['hrefs']==[] and re.search(r'\s\d+$',b['text']) and len(b['text'])<90: continue
        if k=='heading': tag=b['text']; cur=None; continue
        if k=='cite':
            if cur and not cur['quote']: cur['cite']+=' '+b['text']; cur['hrefs']+=b['hrefs']
            else: cur={'tag':tag,'cite':b['text'],'hrefs':list(b['hrefs']),'quote':'','ul':0,'qn':0}; out.append(cur)
            toc=False
        elif k=='quote' and cur is not None:
            n=len(b['text']); cur['ul']=(cur['ul']*cur['qn']+b['ul']*n)/(cur['qn']+n); cur['qn']+=n
            cur['quote']+=(' ' if cur['quote'] else '')+b['text']
        elif k=='analysis' and cur is not None and not cur['quote'] and b['ital']<0.5 and len(b['text'])>120 and b['size']!='10pt':
            cur['quote']=b['text']; cur['ul']=b['ul']; cur['qn']=len(b['text'])
    return out
if __name__=='__main__':
    tot=0;totf=0
    for path in sys.argv[2:]:
        cs=cards(path); nf=0
        print('\n=====',path.split('/')[-1],'cards:',len(cs))
        for i,c in enumerate(cs,1):
            f=check(c); rej=[x for x in f if x.startswith('REJECT')]
            nf+=bool(rej)
            if sys.argv[1]=='full':
                print(f'\n[{i}] TAG: {c["tag"][:60]!r}\n    CITE: {c["cite"][:110]!r}')
                for x in f: print('     -',x)
        print('  cards with at least one rejection:',nf,'of',len(cs)); tot+=len(cs); totf+=nf
    print('\nTOTAL',tot,'cards;',totf,'with a rejection')
