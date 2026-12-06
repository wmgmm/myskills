# Turn a source document into page images plus text, so the pictures get read as well as the words.
# A slide's meaning often sits in a cartoon or diagram that the text boxes never mention.
# Usage, from the project root: python3 <skill>/scripts/extract_source.py [--dpi 80] <file, folder or web address> [more...]   (pptx, docx, pdf, txt, md, html, images; a folder is read with its subfolders)
# Writes into source/<name>/: page-NN.png, text.txt, notes.txt (PowerPoint speaker notes, if any), and a copy of the original.
# Reports embedded audio or video, which page images cannot show. Rerun with --dpi 150 if small print is unreadable.
# Needs LibreOffice (soffice) for pptx/docx and pdftoppm for page images; without them, ask the user for a PDF or pasted text.
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import html, os, re, shutil, subprocess, zipfile
import common

args = sys.argv[1:]
dpi = "80"
if "--dpi" in args:
    i = args.index("--dpi"); dpi = args[i + 1]; del args[i:i + 2]
if not args:
    sys.exit("usage: extract_source.py [--dpi 80] <file or folder>...")
soffice = shutil.which("soffice") or shutil.which("libreoffice")
pdftoppm, pdftotext = shutil.which("pdftoppm"), shutil.which("pdftotext")


def office_extras(src, out):
    """Speaker notes and embedded media from a pptx/docx (they are zip files); neither shows in page images."""
    try:
        z = zipfile.ZipFile(src)
    except zipfile.BadZipFile:
        return
    names = z.namelist()
    notes = []
    for n in sorted((x for x in names if re.match(r"ppt/notesSlides/notesSlide\d+\.xml$", x)), key=lambda x: int(re.findall(r"\d+", x)[-1])):
        rel = "ppt/notesSlides/_rels/" + os.path.basename(n) + ".rels"
        slide = re.search(r"slides/slide(\d+)\.xml", z.read(rel).decode("utf8", "replace")) if rel in names else None
        paras = re.findall(r"<a:p\b.*?</a:p>", z.read(n).decode("utf8", "replace"), flags=re.S)
        text = "\n".join(t for t in ("".join(html.unescape(x) for x in re.findall(r"<a:t>(.*?)</a:t>", p, flags=re.S)) for p in paras) if t.strip() and not t.strip().isdigit())
        if text.strip():
            notes.append(f"--- slide {slide.group(1) if slide else '?'} ---\n{text}\n")
    if notes:
        open(os.path.join(out, "notes.txt"), "w", encoding="utf8").write("\n".join(notes))
        print(f"  speaker notes on {len(notes)} slide(s) -> notes.txt (read these too: they often say where a claim came from)")
    media = [x for x in names if re.search(r"/media/.*\.(mp4|m4v|mov|avi|wmv|mp3|m4a|wav|wma)$", x, re.I)]
    if media:
        print(f"  embedded audio/video not shown in the page images: {', '.join(os.path.basename(m) for m in media)}. Ask the user what they contain if it matters.")


TEXT = (".txt", ".md", ".html", ".htm", ".csv", ".json")
IMAGE = (".png", ".jpg", ".jpeg", ".webp", ".gif")
OFFICE = (".pptx", ".ppt", ".odp", ".docx", ".doc", ".odt")
files, skipped, fetched = [], [], {}


def page_text(raw):
    """Readable text from a saved web page: drop scripts, styles and tags, keep paragraphs."""
    raw = re.sub(r"<!--.*?-->|<(script|style|noscript|svg|nav|footer|form)\b.*?</\1>", " ", raw, flags=re.S | re.I)
    raw = re.sub(r"</(p|div|h\d|li|tr|section|article|blockquote)>|<br\s*/?>", "\n", raw, flags=re.I)
    lines = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", x))).strip() for x in raw.split("\n")]
    return "\n".join(x for x in lines if len(x) > 1)


seen_pages = {}


def download(url):
    """Save a web page into source/ as it was served, with the time it was fetched."""
    import datetime, urllib.request, urllib.error
    slug = re.sub(r"[^a-z0-9]+", "-", re.sub(r"^https?://(www\.)?", "", url.lower())).strip("-")[:60]
    tmp = os.path.join(common.PROJ, "source", "_downloads"); os.makedirs(tmp, exist_ok=True)
    dest = os.path.join(tmp, slug + ".html")
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; explainer-video-source-reader)", "Accept": "text/html"})
        resp = urllib.request.urlopen(req, timeout=60)
        body, final = resp.read(), resp.geturl()
        open(dest, "wb").write(body)
    except (urllib.error.URLError, OSError) as e:
        print(f"COULD NOT FETCH {url}: {e}\n  Some sites refuse automated readers. Use another outlet for the same story, or ask the user to save the page. Do not work around a paywall or a refusal.")
        return None
    bare = lambda u: re.sub(r"^https?://(www\.)?", "", u).rstrip("/")
    if bare(final) != bare(url):
        print(f"REDIRECTED: {url}\n  was served from {final}\n  Check that this is the page you meant before relying on it.")
    import hashlib
    digest = hashlib.sha256(body).hexdigest()
    if digest in seen_pages:
        print(f"SAME PAGE AS {seen_pages[digest]}: {url} returned identical content, so it is not a second source.")
    seen_pages.setdefault(digest, url)
    fetched[dest] = (final, datetime.datetime.now().astimezone().strftime("%Y-%m-%d %H:%M %Z"))
    return dest


for a in args:
    if re.match(r"https?://", a):
        d = download(a)
        if d:
            files.append(d)
        continue
    a = os.path.abspath(os.path.expanduser(a))
    if not os.path.exists(a):
        common.die(f"no such file or folder: {a}")
    if os.path.isdir(a):  # a folder: take every readable file in it, and in its subfolders
        for root, dirs, names in os.walk(a):
            dirs[:] = sorted(d for d in dirs if not d.startswith(".") and d not in ("node_modules", "__pycache__")
                             and os.path.join(root, d) != common.PROJ)
            for n in sorted(names):
                if n.startswith(".") or n.startswith("~$"):
                    continue
                (files if n.lower().endswith(TEXT + IMAGE + OFFICE + (".pdf",)) else skipped).append(os.path.join(root, n))
    else:
        files.append(a)
if not files:
    common.die("nothing readable found (pptx, docx, pdf, text, markdown, html, images)")
index, used = [], set()

for src in files:
    stem, ext = os.path.splitext(os.path.basename(src)); ext = ext.lower()
    name = stem if stem not in used else f"{stem}-{ext[1:]}-{len(used)}"  # two files may share a name
    used.add(name)
    out = os.path.join(common.PROJ, "source", name); os.makedirs(out, exist_ok=True)
    shutil.copy(src, out)
    if ext in (".html", ".htm"):
        txt = page_text(open(src, encoding="utf8", errors="replace").read())
        open(os.path.join(out, "text.txt"), "w", encoding="utf8").write(txt)
        url, when = fetched.get(src, (src, "a local file"))
        dated = re.findall(r"(?:datePublished|dateModified|article:published_time)\W+(\d{4}-\d\d-\d\dT[\d:]+)", open(src, encoding="utf8", errors="replace").read())
        if not dated:  # fall back to a date printed on the page, e.g. "Published 27 October 2016"
            dated = re.findall(r"(?:Published|Updated|Last updated|Reviewed)\W{1,3}(\d{1,2} [A-Z][a-z]+ \d{4})", txt)
        note = f"web page, {len(txt.split())} words, fetched {when}, page dated {dated[0] if dated else 'UNKNOWN: check the page itself'}"
        print(f"{name}: {note} -> {out}/text.txt")
        index.append((name, url, note)); continue
    if ext in TEXT:
        shutil.copy(src, os.path.join(out, "text.txt"))
        short = os.path.getsize(src) < 1500 or re.search(r"brief|readme|notes?|instructions|todo", stem, re.I)
        note = "text (short note: may be the user's instructions for the video rather than content; read it first)" if short else "text"
        print(f"{name}: {note} -> {out}/text.txt")
        index.append((name, src, note)); continue
    if ext in IMAGE:
        os.replace(os.path.join(out, os.path.basename(src)), os.path.join(out, "page-1" + ext)); print(f"{name}: one image -> {out}  (look at it)")
        index.append((name, src, "1 image")); continue
    pdf = src
    if ext != ".pdf":
        if not soffice:
            common.die(f"LibreOffice is needed to read {ext} files. Install it, or export {os.path.basename(src)} to PDF and pass the PDF.")
        subprocess.run([soffice, "--headless", "--convert-to", "pdf", "--outdir", out, src], check=True, capture_output=True)
        pdf = os.path.join(out, stem + ".pdf")
        if not os.path.exists(pdf):
            common.die(f"LibreOffice did not produce a PDF for {src}")
    if pdftotext:
        subprocess.run([pdftotext, "-layout", pdf, os.path.join(out, "text.txt")], check=True)
    if not pdftoppm:
        common.die("pdftoppm is needed for page images (Ubuntu: sudo apt install poppler-utils | macOS: brew install poppler)")
    for f in os.listdir(out):
        if re.match(r"page-\d+\.png$", f):
            os.remove(os.path.join(out, f))
    subprocess.run([pdftoppm, "-r", dpi, "-png", pdf, os.path.join(out, "page")], check=True)
    pages = sorted(f for f in os.listdir(out) if f.startswith("page") and f.endswith(".png"))
    print(f"{stem}: {len(pages)} page image(s) at {dpi} dpi and text.txt -> {out}\n  Read EVERY page image, not only text.txt.")
    index.append((name, src, f"{len(pages)} page image(s)"))
    if ext in (".pptx", ".docx"):
        office_extras(src, out)

sd = os.path.join(common.PROJ, "source")
with open(os.path.join(sd, "INDEX.md"), "a", encoding="utf8") as f:
    for name, src, what in index:
        f.write(f"- `{name}/`: {what}, from `{src}`\n")
    for x in skipped:
        f.write(f"- NOT READ (unsupported type): `{x}`\n")
print(f"\n{len(index)} source(s) read; list in {sd}/INDEX.md")
if skipped:
    print(f"{len(skipped)} file(s) NOT read (unsupported type). Tell the user which, in case one matters:")
    for x in skipped:
        print("  ", x)
if len(index) > 1:
    print("Several sources: say at the storyboard gate which ones the video draws on and which it leaves out.")
