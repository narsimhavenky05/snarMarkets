#!/usr/bin/env python3
"""Dependency-free security regression checks for the snarMarkets static release."""
import argparse
import base64
import hashlib
from html.parser import HTMLParser
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = "https://narsimhavenky05.github.io/snarMarkets/"
PAGES = ("index.html", "learning/01-stock-card/index.html")
BASE_POLICY = {
    "default-src": "'none'",
    "style-src": "'self'",
    "script-src-attr": "'none'",
    "style-src-attr": "'none'",
    "img-src": "'self' data:",
    "font-src": "'self'",
    "connect-src": "'none'",
    "object-src": "'none'",
    "frame-src": "'none'",
    "worker-src": "'none'",
    "base-uri": "'none'",
    "form-action": "'none'",
    "require-trusted-types-for": "'script'",
    "trusted-types": "'none'",
}
ASSET_TAG = re.compile(r'<(?:script\b[^>]*\bsrc|link\b[^>]*\brel="stylesheet"[^>]*\bhref)="([^"]+)"[^>]*>', re.I)
CSP_META = re.compile(r'<meta\s+http-equiv="Content-Security-Policy"\s+content="[^"]*"\s*/?>', re.I)
FAILURES = []

def check(ok, message):
    if not ok:
        FAILURES.append(message)

def digest(data):
    return "sha384-" + base64.b64encode(hashlib.sha384(data).digest()).decode("ascii")

def local_asset(page, url):
    parsed = urlsplit(url)
    if parsed.scheme or parsed.netloc or parsed.path.startswith("/") or not parsed.path:
        raise ValueError("Asset must be a relative local path")
    path = (ROOT / page).parent / parsed.path
    path = path.resolve()
    if not path.is_relative_to(ROOT) or not path.is_file():
        raise ValueError("Asset is missing or outside repository")
    return path

def refresh():
    for page in PAGES:
        path = ROOT / page
        html = path.read_text(encoding="utf-8")
        script_hashes = []
        def replace(match):
            url = match.group(1)
            asset = local_asset(page, url)
            data = asset.read_bytes()
            integrity = digest(data)
            version = hashlib.sha256(data).hexdigest()[:16]
            new_url = urlsplit(url).path + "?v=" + version
            tag = match.group(0)
            tag = re.sub(r'\s+(?:integrity|crossorigin)="[^"]*"', "", tag)
            tag = tag.replace('"' + url + '"', '"' + new_url + '"', 1)
            if tag.lower().startswith("<script"):
                script_hashes.append("'" + integrity + "'")
            return tag.rstrip(">").rstrip("/").rstrip() + ' integrity="' + integrity + '" crossorigin="anonymous">'
        html = ASSET_TAG.sub(replace, html)
        policy = dict(BASE_POLICY)
        policy["script-src"] = " ".join(script_hashes) or "'none'"
        meta = '<meta http-equiv="Content-Security-Policy" content="' + "; ".join(k+" "+v for k,v in policy.items()) + '">'
        if CSP_META.search(html):
            html = CSP_META.sub(meta, html, count=1)
        else:
            # Security policy must precede any resource or active content.
            html = re.sub(r'(<meta\s+charset="[^"]+"\s*/?>)', r'\1\n    '+meta, html, count=1, flags=re.I)
        path.write_text(html, encoding="utf-8", newline="\n")
        print("Updated integrity:", page)

class Page(HTMLParser):
    def __init__(self, name):
        super().__init__(convert_charrefs=True)
        self.name = name
        self.policy = {}
        self.csp_seen = False
        self.referrer = False
        self.assets = []
        self.ids = set()
        self.script = False
    def handle_starttag(self, tag, pairs):
        a = dict(pairs)
        label = f"{self.name}:{self.getpos()[0]}"
        check(len(a)==len(pairs), f"{label}: duplicate HTML attribute")
        for key, value in pairs:
            check(not key.startswith("on") and key not in ("srcdoc","style"), f"{label}: inline active attribute")
            if key in ("src","href","action","formaction","poster","data") and value:
                v = value.strip().lower()
                check(not v.startswith(("javascript:","vbscript:","data:text/html","http:","//")), f"{label}: unsafe URL scheme")
        if "id" in a:
            check(a["id"] not in self.ids, f"{label}: duplicate HTML id")
            self.ids.add(a["id"])
        check(tag not in ("iframe","object","embed","base","style","frame"), f"{label}: disallowed active tag")
        if tag == "meta":
            if (a.get("http-equiv") or "").lower() == "content-security-policy":
                check(not self.csp_seen, f"{label}: duplicate CSP")
                self.csp_seen = True
                for part in (a.get("content") or "").split(";"):
                    tokens = part.strip().split()
                    if tokens:
                        self.policy[tokens[0]] = " ".join(tokens[1:])
            if (a.get("name") or "").lower()=="referrer":
                self.referrer = a.get("content")=="no-referrer"
            check((a.get("http-equiv") or "").lower() != "refresh", f"{label}: meta redirect")
        if tag=="script" or (tag=="link" and a.get("rel")=="stylesheet"):
            check(self.csp_seen, f"{label}: asset before CSP")
            url = a.get("src") if tag=="script" else a.get("href")
            check(bool(url), f"{label}: inline script or missing asset")
            if url:
                self.assets.append((tag,url,a.get("integrity","")))
            if tag=="script":
                self.script=True
        if tag=="form":
            check(not a.get("action"), f"{label}: external form action")
        if a.get("target")=="_blank":
            check({"noopener","noreferrer"} <= set((a.get("rel") or "").split()), f"{label}: unsafe new-tab link")
    def handle_endtag(self, tag):
        if tag=="script":
            self.script=False
    def handle_data(self,data):
        if self.script:
            check(not data.strip(), f"{self.name}: inline script body")

def inspect_page(name, html, asset_reader):
    page=Page(name)
    page.feed(html)
    for key,value in BASE_POLICY.items():
        check(page.policy.get(key)==value, f"{name}: incorrect {key}")
    check(page.referrer, f"{name}: missing no-referrer")
    script_hashes=set()
    for tag,url,integrity in page.assets:
        try:
            data=asset_reader(url)
            check(integrity==digest(data), f"{name}: asset integrity mismatch: {url}")
            check(urlsplit(url).query=="v="+hashlib.sha256(data).hexdigest()[:16], f"{name}: asset version mismatch")
            if tag=="script":
                script_hashes.add("'"+integrity+"'")
        except (OSError, ValueError) as err:
            FAILURES.append(f"{name}: asset read failed ({type(err).__name__})")
    check(set(page.policy.get("script-src","").split())==(script_hashes or {"'none'"}), f"{name}: script allowlist mismatch")
    return page

def local_checks():
    for name in PAGES:
        inspect_page(name, (ROOT/name).read_text(encoding="utf-8"), lambda u:local_asset(name,u).read_bytes())
    # Conservative regression rules for executable application source.
    unsafe_js = re.compile(r'\b(?:innerHTML|outerHTML|insertAdjacentHTML|eval|Function)\s*(?:=|\()|document\s*\.\s*write(?:ln)?\s*\(|\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(|\b(?:sendBeacon)\s*\(')
    for path in [*ROOT.glob("assets/*.js"), *ROOT.glob("learning/**/*.js")]:
        source=path.read_text(encoding="utf-8")
        check(not unsafe_js.search(source), f"{path.relative_to(ROOT)}: unsafe DOM or network sink")
    for path in [*ROOT.glob("assets/*.css"), *ROOT.glob("learning/**/*.css")]:
        source=path.read_text(encoding="utf-8")
        check(not re.search(r'@import\b|url\(\s*["\x27]?(?:https?:|//)',source,re.I), f"{path.relative_to(ROOT)}: remote stylesheet content")
    # Heuristic credential scan of tracked files; never print matching secret data.
    try:
        tracked=subprocess.check_output(["git","ls-files","-z"],cwd=ROOT,stderr=subprocess.DEVNULL).decode().split("\0")
        tracked=[ROOT/p for p in tracked if p]
    except (OSError,subprocess.CalledProcessError):
        tracked=[p for d in ("assets","learning",".github","tests","scripts") for p in (ROOT/d).rglob("*") if p.is_file()]+[ROOT/"index.html",ROOT/"README.md",ROOT/"SECURITY.md"]
    secret_patterns=[
        r'-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----',
        r'\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b',
        r'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b',
        r'\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b',
    ]
    for path in tracked:
        if not path.is_file() or path.resolve()==Path(__file__).resolve():
            continue
        rel=path.relative_to(ROOT)
        check(not (path.name==".env" or (path.name.startswith(".env.") and path.name!=".env.example") or path.suffix.lower() in (".pem",".key",".p12",".pfx")), f"{rel}: credential file in repository")
        if path.stat().st_size<=2_000_000:
            try: body=path.read_text(encoding="utf-8")
            except UnicodeDecodeError: continue
            check(not any(re.search(p,body) for p in secret_patterns), f"{rel}: possible credential; review privately")
    for path in (ROOT/".github/workflows").glob("*.yml"):
        workflow=path.read_text(encoding="utf-8")
        check("pull_request_target" not in workflow and "contents: read" in workflow and "persist-credentials: false" in workflow, f"{path.name}: CI permissions or event unsafe")
        check(not re.search(r'uses:\s*[^\s@]+@(?![a-f0-9]{40}\b)\S+',workflow), f"{path.name}: CI action is not pinned")
        check("chmod -R 777" not in workflow, f"{path.name}: CI uses world-writable permissions")
    print("Local audit: CSP, integrity, HTML, JS/CSS sinks, credential heuristics, CI permissions.")

def fetch(url):
    # Only fixed first-party website URLs and their HTTPS resources are checked.
    parsed=urlsplit(url)
    if parsed.scheme!="https" or parsed.netloc!="narsimhavenky05.github.io" or not parsed.path.startswith("/snarMarkets/"):
        raise ValueError("Unexpected URL")
    with urlopen(Request(url,headers={"User-Agent":"snarMarkets-security-audit/1.0","Cache-Control":"no-cache"}),timeout=20) as res:
        final=urlsplit(res.geturl())
        if final.scheme!="https" or final.netloc!=parsed.netloc or not final.path.startswith("/snarMarkets/"):
            raise ValueError("Unexpected redirect")
        data=res.read(2_000_001)
        if len(data)>2_000_000:
            raise ValueError("Unexpected resource size")
        return data,res.headers

def live_checks():
    for name in PAGES:
        url=PUBLIC if name=="index.html" else urljoin(PUBLIC,name)
        raw,headers=fetch(url)
        inspect_page(name,raw.decode("utf-8"),lambda u:fetch(urljoin(url,u))[0])
        print("HTTPS and asset integrity:", name)
        for header in ("Strict-Transport-Security","X-Content-Type-Options","Content-Security-Policy","X-Frame-Options","Referrer-Policy","Permissions-Policy"):
            if header in headers:
                print("  header present:",header)
            else:
                print("  HOSTING LIMITATION / REVIEW:",header,"not present")
        # A meta CSP cannot implement frame-ancestors; report without pretending it does.
        csp=headers.get("Content-Security-Policy","")
        if "frame-ancestors" not in csp and headers.get("X-Frame-Options","").upper() not in ("DENY","SAMEORIGIN"):
            print("  REVIEW: browser-enforced framing response header not verified")

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh-integrity",action="store_true")
    parser.add_argument("--live",action="store_true")
    args=parser.parse_args()
    if args.refresh_integrity:
        refresh()
    local_checks()
    if args.live:
        try: live_checks()
        except Exception as err: FAILURES.append("Live check could not complete: "+type(err).__name__)
    if FAILURES:
        for failure in FAILURES: print("FAIL:",failure,file=sys.stderr)
        return 1
    print("PASS: all required checks")
    return 0
if __name__=="__main__":
    sys.exit(main())
