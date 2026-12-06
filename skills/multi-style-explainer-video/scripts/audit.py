# Measured checks on the scene files that the engine's own check does not make.
# Usage, from the project root: python3 <skill>/scripts/audit.py
# Fails (exit 1) on: text smaller than the minimum, a banned colour, an em or en dash in visible text,
# anything non-deterministic, a texture filter that leaks into other scenes, a wrong font path, an <audio> tag in a scene, or a low-contrast caption.
# Layout overflow, the caption band and on-screen contrast are measured in a real browser by `hf.py check`.
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import html as htmllib, os, re, sys
import common

cfg = common.config()
minpx = cfg.get("min_text_px", 28)
banned = [b.lower() for b in (cfg["palette"].get("banned") or [])]
fails = []


def lum(hx):
    hx = hx.lstrip("#")
    if len(hx) == 3:
        hx = "".join(c * 2 for c in hx)
    ch = [int(hx[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    ch = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in ch]
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]


def contrast(a, b):
    hi, lo = sorted((lum(a), lum(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


cap = cfg["caption"]
if cfg.get("captions", True):
    r = contrast(cap.get("text", "#1E293B"), cap.get("pill", "#FFFFFF"))
    if r < 4.5:
        fails.append(("video.json", f"caption text on pill contrast is {r:.1f}:1, below the 4.5:1 minimum"))
    if cap.get("size_px", 46) < minpx:
        fails.append(("video.json", f"caption size {cap.get('size_px')}px is under the {minpx}px minimum"))

D = os.path.join(common.PROJ, "compositions", "frames")
for fr in cfg["frames"]:
    p = os.path.join(D, fr["id"] + ".html")
    if not os.path.exists(p):
        fails.append((fr["id"], "frame file is missing")); continue
    src = open(p, encoding="utf-8").read()
    code = re.sub(r"/\*.*?\*/|<!--.*?-->", "", src, flags=re.S)
    for m in re.finditer(r"font-size\s*[:=]\s*[\"']?\s*(\d+(?:\.\d+)?)\s*(px)?", code):
        if float(m.group(1)) < minpx:
            fails.append((fr["id"], f"text at {m.group(1)}px is under the {minpx}px minimum"))
    for m in re.finditer(r"fontSize\s*:\s*[\"']?(\d+(?:\.\d+)?)", code):
        if float(m.group(1)) < minpx:
            fails.append((fr["id"], f"animated fontSize {m.group(1)} is under the {minpx}px minimum"))
    low = code.lower()
    for b in banned:
        if b in low:
            fails.append((fr["id"], f"banned colour {b} is used"))
    visible = htmllib.unescape(re.sub(r"<(script|style)\b.*?</\1>|<[^>]+>", " ", code, flags=re.S))
    if re.search(r"[–—]", visible):
        fails.append((fr["id"], "an em or en dash is in the visible text"))
    for pat, why in ((r"Math\.random|Date\.now|new Date\(", "randomness or clock time (renders must be repeatable)"),
                     (r"repeat\s*:\s*-1|\binfinite\b", "an infinite loop"),
                     (r"(?<![-\w])transition\s*:", "a CSS transition (use the timeline)"),
                     (r"\.\./\.\./assets|\.\./assets", "an asset path that is not relative to the project root (fonts fall back silently)"),
                     (r"<audio\b", "an <audio> tag (audio is added at assembly)")):
        if re.search(pat, code):
            fails.append((fr["id"], why))
    for m in re.finditer(r"<filter\b.*?</filter>", code, flags=re.S | re.I):
        if "feturbulence" in m.group(0).lower() and not re.search(r"SourceGraphic|SourceAlpha", m.group(0)):
            fails.append((fr["id"], "a texture filter built only from feTurbulence: it keeps painting while its scene is hidden and "
                                    "streaks every other scene. End it with <feComposite in2=\"SourceGraphic\" operator=\"in\"/>"))
    if f'data-composition-id="{fr["id"]}"' not in src:
        fails.append((fr["id"], "root is missing data-composition-id matching the frame id"))
    if not src.lstrip().startswith("<template"):
        fails.append((fr["id"], "file must be exactly one <template> fragment"))

for where, why in fails:
    print(f"FAIL {where}: {why}")
print(f"audit: {len(cfg['frames'])} frame(s), {len(fails)} failure(s)")
sys.exit(1 if fails else 0)
