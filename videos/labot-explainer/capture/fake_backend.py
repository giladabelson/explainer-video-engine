#!/usr/bin/env python3
"""Stand-in API for screenshot capture only. Serves the fictional Yb demo lab
(scripts/demo_seed/yb_example_lab in kfirkatt/labot) to the REAL Labot frontend,
so screens can be captured without touching production. The chat answer is the
real answer production gave on 2026-11-09 (_verification/demo_answers_2026-11-09.json),
replayed as the same SSE events the backend sends. Unknown paths are logged and get
an empty JSON body.

usage: python3 fake_backend.py <yb_example_lab dir> [port]
"""
import json, re, sys, time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
from zoneinfo import ZoneInfo

SEED = sys.argv[1]; PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8000
LAB = "example-lab"; TZ = ZoneInfo("Asia/Jerusalem")
journal = json.load(open(f"{SEED}/journal.json"))
answers = json.load(open(f"{SEED}/_verification/demo_answers_2026-11-09.json"))
PEOPLE = ["Daniel Mizrahi", "Yael Ben-Ami", "Omer Katz", "Noa Peretz", "Itai Levy", "Ronen Sasson"]
ME = {"user_id": "u-daniel", "sub": "u-daniel", "email": "daniel.mizrahi@university-example.ac.il",
      "name": "Daniel Mizrahi", "display_name": "Daniel Mizrahi", "lab_id": LAB, "role": "admin",
      "allowed_labs": [LAB], "project_ids": []}
unknown = set()


def entry(e):
    dt = datetime.fromisoformat(f"{e['date']}T{e['time']}").replace(tzinfo=TZ)
    return {"id": e["id"], "text": e["text"], "plain_text": e["text"], "created_at": dt.isoformat(), "lab_id": LAB,
            "title": e.get("title"), "user_id": None, "author": e["author"], "authors": [e["author"]],
            "tags": e.get("tags", []), "category": e.get("category", "Note"), "image_urls": [], "file_urls": [],
            "mentions": e.get("mentions", []), "experiment_id": None, "edited_at": None, "edited_by": None,
            "edit_history": [], "audience": "lab", "owner_user_id": None, "text_format": None}


ENTRIES = sorted((entry(e) for e in journal), key=lambda x: x["created_at"], reverse=True)
if __import__("os").environ.get("EN_ONLY") == "1":   # English-only feed for an English video (subset of the same real entries)
    ENTRIES = [e for e in ENTRIES if not re.search("[\u0590-\u05FF]", e["text"])]


class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def send_json(self, obj, code=200):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code); self.send_header("content-type", "application/json"); self.send_header("content-length", len(b))
        self.end_headers(); self.wfile.write(b)

    def body(self):
        n = int(self.headers.get("content-length") or 0)
        try: return json.loads(self.rfile.read(n) or b"{}")
        except Exception: return {}

    def route(self, method):
        u = urlparse(self.path); p = u.path; q = parse_qs(u.query)
        if p in ("/me", "/auth/me", "/api/me"): return self.send_json(ME)
        if p == "/journal":
            if method == "POST": return self.send_json(self.body(), 201)
            lim = int(q.get("limit", ["100"])[0])
            return self.send_json(ENTRIES[:lim])
        if p == "/journal/lab-members": return self.send_json([{"name": n, "display_name": n} for n in PEOPLE])
        if p == "/journal/meta": return self.send_json({"categories": ["Milestone", "Operation", "Issue", "Note"], "tags": [], "authors": PEOPLE})
        if p in ("/chat", "/chat/stream") or p.startswith("/chat/"):
            if method == "GET" and "text/event-stream" not in (self.headers.get("accept") or "") and p != "/chat/stream":
                return self.send_json({})
            b = self.body() if method == "POST" else {}
            qtext = (b.get("message") or b.get("question") or b.get("query") or q.get("q", [""])[0] or q.get("message", [""])[0])
            a = next((x for x in answers if x["q"].strip().lower() == qtext.strip().lower()), answers[4])
            self.send_response(200); self.send_header("content-type", "text/event-stream"); self.end_headers()
            words = re.findall(r"\S+\s*", a["answer"])
            for i in range(0, len(words), 6):
                self.wfile.write(f"data: {json.dumps({'type': 'token', 'payload': ''.join(words[i:i+6])}, ensure_ascii=False)}\n\n".encode()); self.wfile.flush(); time.sleep(0.01)
            self.wfile.write(f"data: {json.dumps({'type': 'citations', 'payload': a.get('citations') or []}, ensure_ascii=False)}\n\n".encode())
            self.wfile.write(b'data: {"type": "done", "payload": null}\n\n'); self.wfile.flush(); return
        if p not in unknown:
            unknown.add(p); print("unknown", method, self.path, flush=True)
        return self.send_json([] if method == "GET" and not p.endswith(("config", "settings", "meta")) else {})

    def do_GET(self): self.route("GET")
    def do_POST(self): self.route("POST")
    def do_PATCH(self): self.route("PATCH")
    def do_PUT(self): self.route("PUT")


print(f"fake backend on :{PORT}, {len(ENTRIES)} journal entries, {len(answers)} recorded answers", flush=True)
ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
