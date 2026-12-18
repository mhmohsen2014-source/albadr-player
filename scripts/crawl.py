#!/usr/bin/env python3
"""يجمع عناوين الدروس وروابط MP3 لكل سلسلة من الموقع الرسمي al-badr.net
ويحفظها في data/<id>.json ليقرأها المشغّل.

التشغيل:  python3 scripts/crawl.py            (كل السلاسل)
          python3 scripts/crawl.py 251 337    (سلاسل بعينها)
يعتمد على مكتبة بايثون القياسية فقط.
"""
import html
import http.cookiejar
import json
import os
import re
import sys
import time
import urllib.request

BASE = "https://www.al-badr.net"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
PER_PAGE = 20
DELAY = 1.0  # ثانية بين الطلبات حتى لا نثقل على الموقع

jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
opener.addheaders = [
    ("User-Agent", "Mozilla/5.0 (compatible; albadr-player-index/1.0)"),
    ("Accept-Language", "ar,en;q=0.8"),
]

# روابط الدرس: <a href="/detail/ID">العنوان</a>  وروابط الصوت: href="...mp3"
TOKEN = re.compile(
    r'<a[^>]+href="(?P<href>[^"]+)"[^>]*>(?P<text>.*?)</a>', re.S | re.I)
TAGS = re.compile(r"<[^>]+>")


def get(url, tries=4):
    last = None
    for i in range(tries):
        try:
            with opener.open(url, timeout=40) as r:
                body = r.read().decode("utf-8", "replace")
            # صفحة التحقق من البوت: ننتظر ونعيد المحاولة بنفس الكوكيز
            if "request is being verified" in body or "being verified" in body:
                last = "verification page"
                time.sleep(3 + i * 3)
                continue
            return body
        except Exception as e:  # شبكة أو مهلة
            last = repr(e)
            time.sleep(3 + i * 3)
    raise RuntimeError(f"فشل جلب {url}: {last}")


def parse(body):
    items, cur = [], None
    for m in TOKEN.finditer(body):
        href = html.unescape(m.group("href"))
        text = html.unescape(TAGS.sub("", m.group("text"))).replace("\u202c", "").strip()
        path = href.replace(BASE, "").replace("https://al-badr.net", "")
        dm = re.match(r"^/detail/([A-Za-z0-9]+)/?$", path)
        if dm and text:
            cur = {"d": dm.group(1), "t": text, "a": ""}
            items.append(cur)
        elif path.lower().endswith(".mp3") and "/download/" in path and cur and not cur["a"]:
            cur["a"] = path
    return [x for x in items if x["a"]]


def crawl_series(sid):
    out, seen, offset = [], set(), 0
    while True:
        url = f"{BASE}/sub/{sid}" + (f"/?q=&page={offset}" if offset else "")
        page = parse(get(url))
        new = [x for x in page if x["d"] not in seen]
        if not new:
            break
        for x in new:
            seen.add(x["d"])
        out.extend(new)
        if len(page) < PER_PAGE:
            break
        offset += PER_PAGE
        time.sleep(DELAY)
    return out


def main():
    with open(os.path.join(DATA, "series.json"), encoding="utf-8") as f:
        cats = json.load(f)
    ids = [int(a) for a in sys.argv[1:]] or [s["id"] for c in cats for s in c["series"]]
    ok = fail = 0
    for sid in ids:
        try:
            items = crawl_series(sid)
            if not items:
                print(f"[{sid}] لا توجد دروس (أو تغيّر شكل الصفحة)")
                fail += 1
                continue
            with open(os.path.join(DATA, f"{sid}.json"), "w", encoding="utf-8") as f:
                json.dump({"id": sid, "items": items}, f, ensure_ascii=False)
            print(f"[{sid}] {len(items)} درس")
            ok += 1
        except Exception as e:
            print(f"[{sid}] خطأ: {e}")
            fail += 1
        time.sleep(DELAY)
    print(f"تم: {ok} سلسلة، فشل: {fail}")
    if ok == 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
