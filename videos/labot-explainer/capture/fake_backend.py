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
# NONAME=1: no person names on screen (owner rule for the video) -- neutral role account, and
# equipment rows without holder / "added by" (the UI hides those lines when the fields are empty).
NONAME = __import__("os").environ.get("NONAME") == "1"
if NONAME:
    ME.update({"user_id": "u-admin", "sub": "u-admin", "email": "lab.admin@university-example.ac.il",
               "name": "lab.admin", "display_name": "lab.admin"})


def entry(e):
    dt = datetime.fromisoformat(f"{e['date']}T{e['time']}").replace(tzinfo=TZ)
    return {"id": e["id"], "text": e["text"], "plain_text": e["text"], "created_at": dt.isoformat(), "lab_id": LAB,
            "title": e.get("title"), "user_id": None, "author": e["author"], "authors": [e["author"]],
            "tags": e.get("tags", []), "category": e.get("category", "Note"), "image_urls": [], "file_urls": [],
            "mentions": e.get("mentions", []), "experiment_id": None, "edited_at": None, "edited_by": None,
            "edit_history": [], "audience": "lab", "owner_user_id": None, "text_format": None}


# Equipment for the shot: names and roles from the demo's STORY_BIBLE.md ("Equipment / entities");
# the production example-lab has no inventory loaded yet, so this list is composed from that story.
import time as _t
_now = int(_t.time())
def _eq(i, name, serial, cat, loc, notes, held=None, consumable=False, qty=1, thr=0, unit=None):
    return {"id": f"eq_{i}", "name": name, "serial": serial, "category": cat, "status": "in_use" if held else "available",
            "location": loc, "person": held or "—", "qty": qty, "threshold": thr, "max": max(qty, 1), "unit": unit,
            "notes": notes, "is_consumable": consumable, "held_by": held, "due_at": None, "notify_email": False,
            "lowstock_dismissed": False, "hazard": None, "hazard_color": None, "added_by": "Daniel Mizrahi",
            "added_at": _now - 86400 * 30, "updated_by": None, "updated_at": _now - 3600 * i}
EQUIP = [
    _eq(1, "Toptica DL pro HP 399", "DLP-399-0412", "optics", "Lab 014", "Blue MOT laser. Run at 132 mA (Toptica, 26.10).", held="Itai Levy"),
    _eq(2, "Toptica TA-SHG pro 556", "TA556-0098", "optics", "Lab 014", "Green MOT, locked to the ULE cavity."),
    _eq(3, "Menlo FC1500 frequency comb", "FC1500-250-77", "optics", "Lab 016", "Check f_ceo beat SNR daily (SOP).", held="Omer Katz"),
    _eq(4, "HighFinesse WS8 wavemeter", "WS8-2231", "electronics", "Lab 016", "Calibration against the comb pending (handover)."),
    _eq(5, "ULE reference cavity", "ULE-016-A", "vacuum", "Lab 016", "Setpoint 31.2 C since 31.10."),
    _eq(6, "Gamma Vacuum ion pump 75 L/s", "TiTan-75-3381", "vacuum", "Lab 014", "Main chamber."),
    _eq(7, "ThermoTek T257P chiller", "T257P-1190", "other", "Lab 014", "Oven and coils. Low-flow alarm 22.10."),
    _eq(8, "Moku:Pro", "MKP-0451", "electronics", "Lab 016", "PID / lock-in for the clock laser.", held="Yael Ben-Ami"),
    _eq(9, "IPA, HPLC grade (1 L)", "", "chemical", "Chem cabinet", "For fiber connectors.", consumable=True, qty=1, thr=2, unit="bottle"),
    _eq(10, "AA Opto AOM 80 MHz", "MT80-0331", "optics", "Lab 016", "Spare."),
]
USAGE = [
    {"id": "u1", "item_id": "eq_1", "item_name": "Toptica DL pro HP 399", "amount": 1, "unit": None, "person": "Itai Levy", "experiment": "399 lock after the fix", "qty_after": 0, "status_after": "in_use", "kind": "take", "due_at": None, "timestamp": _now - 3600 * 5},
    {"id": "u2", "item_id": "eq_3", "item_name": "Menlo FC1500 frequency comb", "amount": 1, "unit": None, "person": "Omer Katz", "experiment": "clock spectroscopy", "qty_after": 0, "status_after": "in_use", "kind": "take", "due_at": None, "timestamp": _now - 3600 * 26},
    {"id": "u3", "item_id": "eq_9", "item_name": "IPA, HPLC grade (1 L)", "amount": 1, "unit": "bottle", "person": "Itai Levy", "experiment": "f-2f connector cleaning", "qty_after": 1, "status_after": "available", "kind": "consume", "due_at": None, "timestamp": _now - 86400 * 2},
]

# Source preview (chip click -> GET /ingest/documents/{id}/signed -> new tab with the original file).
# Production returns a presigned URL to the uploaded blob, served inline as text/markdown; charset=utf-8
# (storage/base.py serve_content_type). Here the "blob" is the same seed file the demo loader uploaded,
# mapped document_id -> filename from the recorded citations.
import os as _os
DOCS = {}
for _a in answers:
    for _c in _a.get("citations") or []:
        _f = _os.path.join(SEED, "docs", _c.get("source_filename") or "")
        if _c.get("document_id") and _os.path.isfile(_f): DOCS[_c["document_id"]] = _c["source_filename"]

# Librarian contradictions screen (WO #23). The one planted contradiction from STORY_BIBLE.md:
# SOP v1 says 28.5 C, the 2026 report says 31.2 C. Quotes are verbatim from the two seed docs
# (markdown bold stripped); document ids are the production ones from the recorded citations.
# rationale/confidence are left empty rather than invented. Enabled only with LIBRARIAN=1, because
# the flag rides on /api/admin/labs/<lab>/navigation, which every layout reads.
LIBRARIAN = _os.environ.get("LIBRARIAN") == "1"
CASES = [{
    "id": "ule-setpoint", "status": "open", "verdict": "value_mismatch", "confidence": None, "rationale": None,
    "safety": False, "subject": "ULE reference cavity", "topic": "Zero-crossing temperature setpoint",
    "required_role": "admin", "created_at": None, "ruling": None, "can_rule": True,
    "a": {"claim_id": "c-sop-v1", "document_id": "fc8d3dd5bfa6e93d", "title": "sop_ule_cavity_temperature_v1.md",
          "doc_type": "Report", "page": 1, "quote": "Zero-crossing temperature setpoint: 28.5 C.",
          "modality": "value", "value": 28.5, "unit": "C", "conditions": None},
    "b": {"claim_id": "c-report-2026", "document_id": "e26911510b286053", "title": "report_ule_zero_crossing_2026.md",
          "doc_type": "Report", "page": 1,
          "quote": "The new zero-crossing is 31.2 C (fit uncertainty +/- 0.15 C). This is 2.7 C above the value in the SOP \"ULE reference cavity temperature stabilization\" (v1, 2025), which gives 28.5 C.",
          "modality": "value", "value": 31.2, "unit": "C", "conditions": None},
}]

if NONAME:
    for _it in EQUIP:
        _it.update({"held_by": None, "person": "—", "status": "available", "added_by": None})

# Shift-summary modal coverage, computed like backend/app/api/protocol.py:summary_coverage from the seed:
# days with journal entries in the window, has_summary = a seed shift summary exists for that date
# (the loader approves them after the entries were logged, so they cover the day).
SHIFTS = json.load(open(f"{SEED}/shift_summaries.json"))
def coverage(days):
    from datetime import date, timedelta
    start = (date.today() - timedelta(days=days - 1)).isoformat()
    done = {x["date"] for x in SHIFTS}
    counts = {}
    for e in journal:
        if e["date"] >= start: counts[e["date"]] = counts.get(e["date"], 0) + 1
    dl = [{"date": k, "entry_count": counts[k], "has_summary": k in done} for k in sorted(counts)]
    un = [d["date"] for d in dl if not d["has_summary"]]
    return {"days": dl, "uncovered": un, "suggested_from": un[0] if un else None, "suggested_to": un[-1] if un else None}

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
        m = re.fullmatch(r"/ingest/documents/([0-9a-f]{16})/signed", p)
        if m and m.group(1) in DOCS:
            return self.send_json({"url": f"http://localhost:{PORT}/blob/{m.group(1)}", "filename": DOCS[m.group(1)],
                                   "content_type": "text/markdown; charset=utf-8"})
        m = re.fullmatch(r"/blob/([0-9a-f]{16})", p)
        if m and m.group(1) in DOCS:
            b = open(_os.path.join(SEED, "docs", DOCS[m.group(1)]), "rb").read()
            self.send_response(200); self.send_header("content-type", "text/markdown; charset=utf-8")
            self.send_header("content-disposition", f'inline; filename="{DOCS[m.group(1)]}"')
            self.send_header("content-length", len(b)); self.end_headers(); self.wfile.write(b); return
        if LIBRARIAN and p == f"/api/admin/labs/{LAB}/navigation": return self.send_json({"features": {"librarian": True}})
        if LIBRARIAN and p == "/api/librarian/contradictions":
            st = q.get("status", ["open"])[0]
            cs = [c for c in CASES if (c["status"] == "resolved") == (st == "resolved")]
            return self.send_json({"cases": cs, "counts": {"open": 1, "resolved": 0, "safety_open": 0}, "safety_owner_role": "admin"})
        if LIBRARIAN and p == "/api/librarian/deviations": return self.send_json([])
        if p == "/protocol/summary-coverage": return self.send_json(coverage(int(q.get("days", ["30"])[0])))
        if p == "/equipment/inventory": return self.send_json({"version": 1, "items": EQUIP, "counter": len(EQUIP)})
        if p == "/equipment/usage-log": return self.send_json(USAGE)
        if p == "/equipment/usage-stats": return self.send_json({"total_events": len(USAGE), "by_person": [], "by_item": []})
        if p == "/equipment/metadata": return self.send_json({"categories": ["optics", "electronics", "vacuum", "chemical", "other"], "locations": ["Lab 014", "Lab 016", "Chem cabinet"]})
        if p == "/equipment/inventory/my-checkouts": return self.send_json([])
        if p not in unknown:
            unknown.add(p); print("unknown", method, self.path, flush=True)
        return self.send_json([] if method == "GET" and not p.endswith(("config", "settings", "meta")) else {})

    def do_GET(self): self.route("GET")
    def do_POST(self): self.route("POST")
    def do_PATCH(self): self.route("PATCH")
    def do_PUT(self): self.route("PUT")


print(f"fake backend on :{PORT}, {len(ENTRIES)} journal entries, {len(answers)} recorded answers", flush=True)
ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
