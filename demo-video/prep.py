"""Prépare une COPIE de l'app pour le tournage : noms fictifs, tarifs inventés, aucune adresse externe. python3 prep.py SRC DST"""
import re, sys, os, shutil
SRC, DST = sys.argv[1:3]
shutil.copytree(SRC, DST, ignore=shutil.ignore_patterns('.git', 'demo-video', 'node_modules', 'target', '.next', '.context', 'scripts'), dirs_exist_ok=True)
def rd(p): return open(p, encoding='utf8').read()
def wr(p, s): open(p, 'w', encoding='utf8').write(s)
def walk(d, ext):
    for r, _, fs in os.walk(d):
        for f in fs:
            if f.endswith(ext): yield os.path.join(r, f)
def inv(x):
    """tarif inventé, déterministe"""
    v = round(x * .83 + 4.5, 2) if x else 0.; return int(round(v)) if float(x).is_integer() else v
def inv_txt(s):
    def f(m):
        t = m.group(0); c = ',' in t; v = inv(float(t.replace(',', '.'))); o = str(v)
        return o.replace('.', ',') if c else o
    return re.sub(r'\d+(?:[.,]\d+)?', f, s)
FE, BE = DST + '/frontend/src', DST + '/Workflow/src/main/java/com/kyntus/Workflow'
# ---- interface
R = [(r'Kyntus', 'Orvane'), (r'KYNTUS', 'ORVANE'), (r'TISSEO', 'LUMEA'), (r'Tisseo', 'Lumea'), (r'TISSUE', 'LUMEA'), (r'(?<![A-Za-z])Tissue(?![A-Za-z])', 'Lumea'),
     (r'BYTEL', 'TELVO'), (r'(?<![A-Za-z])Bytel(?![A-Za-z])', 'Telvo'), (r'telenco', 'fixation'), (r'TELENCO', 'FIXATION'), (r'CATT LOG', 'LOGEMENT'), (r'MF-3762-6DKT', 'RX-4410-2ABC'),
     (r'EPS-0016243542', 'EPS-204817'), (r'EPS-0016677821', 'EPS-204903'), (r'EPS-M002973905', 'EPS-205126'), (r'EPS-0021045162', 'EPS-204817'),
     (r'<b>Port 8082</b>', '<b>En ligne</b>'), (r'http://10\.10\.10\.25', 'http://127.0.0.1'), (r'http://localhost:8741', '#'), (r'elabdi', 'nora'), (r'FIBRE_OUJDA_PHASE_1', 'FIBRE_PHASE_1'), (r'l&apos;API Gringotts', 'l&apos;API partenaire'), (r"l'API Gringotts", "l'API partenaire")]
for p in list(walk(FE, ('.tsx', '.ts'))) + [DST + '/frontend/next.config.ts']:
    s = o = rd(p)
    for a, b in R: s = re.sub(a, b, s)
    if s != o: wr(p, s)
p = FE + '/components/layout/Sidebar.tsx'; wr(p, rd(p).replace('<span className={styles.mark}>K</span>', '<span className={styles.mark}>O</span>'))
p = FE + '/components/ui/CyberLoader.tsx'; wr(p, rd(p).replace('<path className={styles.k} d="M47 40 V80 M73 40 L50 61 L74 80" />', '<path className={styles.k} d="M60 41 A19 19 0 1 1 59.9 41" />'))
p = FE + '/app/pilot/parametrage/page.tsx'; s = rd(p); a = s.index('const GRID'); b = s.index('const MODULES')
wr(p, s[:a] + re.sub(r'((?:kyntus|tisseo): ")([^"]*)(")', lambda m: m[1] + inv_txt(m[2]) + m[3], s[a:b]) + s[b:])
p = FE + '/app/pilot/facture/page.tsx'; s = rd(p); a = s.index('const LUMEA_PREVIEW'); b = s.index('const FACTURE_TYPES')
wr(p, s[:a] + re.sub(r'\["([^"]*)", "([^"]*)"\]', lambda m: f'["{inv_txt(m[1])}", "{inv_txt(m[2])}"]', s[a:b]) + s[b:])
# ---- moteur
for p in walk(BE, '.java'):
    s = o = rd(p)
    for a, b in [(r'KYNTUS', 'ORVANE'), (r'Kyntus', 'Orvane'), (r'TISSEO', 'LUMEA'), (r'Tisseo', 'Lumea'), (r'BYTEL', 'TELVO'), (r'Commentaire Bytel', 'Commentaire Telvo'), (r'vers Bytel', 'vers Telvo'),
                 (r'http://10\.10\.10\.25:8117', 'http://127.0.0.1:9100'), (r'https://partner\.api\.sandbox\.[^}"]*', 'http://127.0.0.1:9/off'), (r'"elabdi"', '"Nora"')]: s = re.sub(a, b, s)
    if s != o: wr(p, s)
for f in ('DataSeeder.java', 'controller/RescueController.java'): os.remove(f'{BE}/{f}')
NUM = r'(?<![\w.])\d+(?:\.\d+)?(?![\w.])'
def lines(path, pat, skip=None):
    s = rd(path).split('\n')
    for i, l in enumerate(s):
        if re.search(pat, l) and not (skip and re.search(skip, l)): s[i] = re.sub(NUM, lambda m: (lambda v: f'{v:.2f}' if '.' in m[0] else str(v))(inv(float(m[0]))), l)
    wr(path, '\n'.join(s))
sv = BE + '/service/'
lines(sv + 'InstParametrageService.java', r'^\s*(kyntus\(\d|orvane\(\d|LUMEA\.put|private static final double ORVANE_BRASSAGE)')
def first_num(path, pat):
    s = rd(path); wr(path, re.sub(pat, lambda m: m[1] + f'{float(inv(float(m[2]))):.2f}' + m[3], s))
first_num(sv + 'MesParametrageService.java', r'((?:LUMEA|DICTIONARY)\.put\()(\d+(?:\.\d+)?)(, new)')
p = sv + 'LogistiqueParametrageService.java'; wr(p, rd(p).replace('? 14.0 : 13.0', '? 16.0 : 15.0'))
p = sv + 'facture/RepeteurProcessorService.java'; wr(p, rd(p).replace('validImeiCount * 13', 'validImeiCount * 15'))
p = sv + 'facture/MesProcessorService.java'; wr(p, re.sub(r'(mesResult\.mt(?:PlusDiagWifi)? \+?= )([1-9]\d*);', lambda m: m[1] + str(inv(float(m[2]))) + ';', rd(p)))
lines(sv + 'facture/FactureMasterService.java', r'lumeaRule\(LUMEA|tisseoRule\(LUMEA|val == \d|materielVal == |rawInstallation == |categ\.contains')
print('copie prête')
