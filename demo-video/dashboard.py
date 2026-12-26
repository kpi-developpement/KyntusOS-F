"""Source d'interventions locale (données inventées) : remplace l'API du partenaire. python3 dashboard.py dash.json"""
import json, sys, time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
DB = json.load(open(sys.argv[1]))
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        q = {k: v[0] for k, v in parse_qs(urlparse(self.path).query).items()}; rows = DB.get(q.get('period', ''), [])
        if 'search' in q: rows = [r for v in DB.values() for r in v if r['idIntervention'] == q['search']]
        n, p = int(q.get('size', 50)), int(q.get('page', 0)); time.sleep(.35)
        b = json.dumps({'content': rows[p*n:(p+1)*n], 'number': p, 'totalElements': len(rows), 'totalPages': -(-len(rows)//n)}).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
ThreadingHTTPServer(('127.0.0.1', 9100), H).serve_forever()
