# Restyle the built captions: one caption per sentence, held a moment after the last word, plain
# text on a pill (no word-by-word highlight), and no caption over the closing card's own text.
# Called by assemble.py after the captions build. Colours, font and hold time come from video.json "caption".
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import json, os, re
import common


JOINERS = {"and", "but", "or", "so", "because", "who", "which", "that", "when", "while", "if", "then", "until", "after", "before", "with", "for", "to"}


def split(ws, max_chars):
    """A caption must fit on one line, or the pill grows upwards over the picture. Split a long
    sentence where it reads best: at punctuation near the middle, else at the middle word gap."""
    text = lambda x: " ".join(w["text"] for w in x)
    if len(text(ws)) <= max_chars or len(ws) < 4:
        return [ws]
    half, best, pos = len(text(ws)) / 2, None, 0
    for j, w in enumerate(ws[:-1]):
        pos += len(w["text"]) + 1
        if j < 1 or j > len(ws) - 3:
            continue
        score = abs(pos - half) - {".": 22, "?": 22, "!": 22, ",": 14, ";": 14, ":": 14}.get(w["text"][-1:], 0)
        if ws[j + 1]["text"].lower().strip(",.") in JOINERS:
            score -= 8  # a break just before "and", "who", "because" reads naturally
        if best is None or score < best[0]:
            best = (score, j)
    j = best[1]
    return split(ws[:j + 1], max_chars) + split(ws[j + 1:], max_chars)


def run():
    cfg = common.config(); cap = cfg["caption"]
    P = os.path.join(common.PROJ, "compositions", "captions.html")
    segs = common.segments()
    meta = json.load(open(os.path.join(common.PROJ, "audio_meta.json")))
    voice = {v["frame"]: v for v in meta["voices"]}
    html = open(P).read()
    old = json.loads(re.search(r"var GROUPS = (\[.*?\]);\n", html, re.S).group(1))
    starts = {}  # where each scene starts on the whole-video clock
    for f, v in voice.items():
        g = next((x for x in old if x["frame"] == f), None)
        if g:
            starts[f] = round(g["words"][0]["start"] - v["words"][0]["start"], 3)
    groups = []
    last_frame = max(int(k) for k in segs)
    for f, lines in segs.items():
        f = int(f); words = voice[f]["words"]; i = 0
        for li, (_kind, txt, _pause) in enumerate(lines):
            n = len(txt.split()); line_words = words[i:i + n]; i += n
            if f == last_frame and li == len(lines) - 1:
                continue  # the closing line is on screen already
            out = split(line_words, cap.get("max_chars", 66))
            for ws in out:
                gid = len(groups)
                groups.append({"id": f"caption-group-{gid}", "frame": f, "start": round(starts[f] + ws[0]["start"], 3),
                               "end": round(starts[f] + ws[-1]["end"], 3), "text": " ".join(w["text"] for w in ws),
                               "words": [{"id": f"caption-word-{gid}-{j}", "text": w["text"], "start": round(starts[f] + w["start"], 3),
                                          "end": round(starts[f] + w["end"], 3)} for j, w in enumerate(ws)]})
    hold = cap.get("hold_s", 0.8)
    html = re.sub(r"var GROUPS = \[.*?\];\n", lambda _m: "var GROUPS = " + json.dumps(groups).replace("<", "\\u003c") + ";\n", html, count=1, flags=re.S)
    html = html.replace("Number(group.end) + 0.3)", f"Number(group.end) + {hold})")
    html = html.replace("var end = isLast ? DURATION :", f"var end = isLast ? Math.min(DURATION, Number(group.end) + {hold}) :")
    css = f'''<style>
  .caption-line {{ line-height: 1.2 !important; font-family: "{cap.get("font", "Inter")}", sans-serif !important; font-weight: 600 !important; font-size: {cap.get("size_px", 46)}px !important; letter-spacing: -0.005em !important; gap: 0.08em 0.28em !important; }}
  .caption-word, .caption-word.is-active, .caption-word.is-spoken {{ color: {cap.get("text", "#1E293B")} !important; border-bottom-color: transparent !important; transform: none !important; }}
  .caption-pill {{ max-width: 90% !important; padding: 18px 40px 20px !important; background: {cap.get("pill", "#FFFFFF")} !important; border-color: rgba(30,41,59,0.14) !important; }}
</style>
</template>'''
    k = html.rindex("</template>")
    html = html[:k] + css + html[k + len("</template>"):]
    open(P, "w").write(html)
    print(f"captions: {len(groups)} caption(s), one per sentence, held {hold}s")


if __name__ == "__main__":
    run()
