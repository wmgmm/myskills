# List the colours a brand source actually uses, so the palette comes from the brand and not from a guess.
# Usage, from anywhere: python3 <skill>/scripts/brand_colours.py <web address or file> [more...]
#   A web address: reads the page and up to six of its own stylesheets.
#   A file: html, css, svg, or any text file that holds colour codes (a brand guide saved as text or markdown).
# Prints the most used colours as hex with a count, most used first, greys and near-whites listed apart,
# and any colour the source names itself (a theme-color tag, or a CSS variable such as --brand-primary).
# It only counts colour codes written in the source. It cannot see colours inside pictures, logos or a PDF's
# artwork: for those, look at the page images from extract_source.py and confirm the hex codes with the user.
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import collections, os, re, urllib.error, urllib.parse, urllib.request

UA = {"User-Agent": "Mozilla/5.0 (compatible; explainer-video-source-reader)"}
NAMED = re.compile(r"(--[\w-]*(?:brand|primary|secondary|accent|theme|main|colou?r)[\w-]*)\s*:\s*([^;}{]+)", re.I)


def fetch(url):
    try:
        raw = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read(2_000_000)
        return raw.decode("utf8", errors="replace")
    except (urllib.error.URLError, OSError, ValueError) as e:
        print(f"  could not read {url}: {e}")
        return ""


def to_hex(r, g, b):
    return "#%02X%02X%02X" % (r, g, b)


def colours(text):
    found = []
    for h in re.findall(r"#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b(?![0-9a-fA-F])", text):
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        found.append("#" + h.upper())
    for r, g, b in re.findall(r"rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})", text):
        if all(int(v) <= 255 for v in (r, g, b)):
            found.append(to_hex(int(r), int(g), int(b)))
    return found


def is_neutral(h):
    r, g, b = int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)
    return max(r, g, b) - min(r, g, b) < 24  # white, black and greys


def read(source):
    """Return (text, label) for a web address or a file."""
    if re.match(r"https?://", source):
        page = fetch(source)
        text = page
        sheets = re.findall(r"<link[^>]+rel=[\"']?stylesheet[\"']?[^>]*>", page, re.I)
        hrefs = [m.group(1) for s in sheets for m in [re.search(r"href=[\"']([^\"']+)", s)] if m]
        host = urllib.parse.urlparse(source).netloc
        own = [urllib.parse.urljoin(source, h) for h in hrefs]
        own = [u for u in own if urllib.parse.urlparse(u).netloc.split(":")[0].endswith(host.replace("www.", ""))]
        for u in own[:6]:
            text += "\n" + fetch(u)
        return text, f"{source} (page and {min(len(own), 6)} of its stylesheets)"
    if not os.path.isfile(source):
        print(f"  not a file or web address: {source}")
        return "", source
    return open(source, encoding="utf8", errors="replace").read(), source


if len(sys.argv) < 2:
    sys.exit("usage: brand_colours.py <web address or file>...")

for source in sys.argv[1:]:
    text, label = read(source)
    print(f"\n{label}")
    if not text:
        continue
    theme = re.findall(r"<meta[^>]+name=[\"']theme-color[\"'][^>]+content=[\"']([^\"']+)", text, re.I)
    if theme:
        print(f"  the page names its own theme colour: {', '.join(dict.fromkeys(theme))}")
    named = [(n, v.strip()) for n, v in NAMED.findall(text) if colours(v)]
    for n, v in list(dict.fromkeys(named))[:12]:
        print(f"  named in the source: {n}: {v}")
    count = collections.Counter(colours(text))
    if not count:
        print("  no colour codes found. Look at the page images instead, and ask the user for the hex codes.")
        continue
    strong = [(h, n) for h, n in count.most_common() if not is_neutral(h)]
    neutral = [(h, n) for h, n in count.most_common() if is_neutral(h)]
    print("  colours, most used first: " + (", ".join(f"{h} ({n})" for h, n in strong[:10]) or "none"))
    print("  greys, black and white:   " + (", ".join(f"{h} ({n})" for h, n in neutral[:6]) or "none"))

print("\nThese are candidates, not a decision. A much-used colour can come from a cookie banner or an embedded"
      "\nwidget. Choose ground, ink and two accents, then show the user the hex codes and ask them to confirm.")
