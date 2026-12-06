# Take three stills per scene and write a contact sheet, plus stills.md saying what the voice has
# reached at each still (a caption shows its whole sentence at once, so a still alone cannot show timing).
# Usage, from the project root: python3 <skill>/scripts/stills.py
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import json, os
import common

cfg = common.config()
cues = json.load(open(os.path.join(common.PROJ, "tools", "cues.json")))
times, rows, start = [], [], 0.0
for i, fr in enumerate(cfg["frames"], 1):
    c = cues[str(i)]; d = c["duration_s"]
    for frac in (0.3, 0.62, 0.93):
        local = round(d * frac, 2); t = round(start + local, 2); times.append(t)
        said = [w.split("@")[0] for w in c["words"] if float(w.split("@")[1]) <= local]
        rows.append([f"{t}s", fr["id"], fr["title"], " ".join(said[-8:]) or "(nothing yet)"])
    start += d
out = os.path.join(common.PROJ, "snapshots")
import glob, re
for old in glob.glob(os.path.join(out, "frame-*.png")) + glob.glob(os.path.join(out, "contact-sheet*.jpg")):
    os.remove(old)  # stills of an earlier build would be mistaken for this one
r = common.hf("snapshot", "--at", ",".join(str(t) for t in times), "--no-end", "--output", out)
pngs = sorted(glob.glob(os.path.join(out, "frame-*.png")), key=lambda p: int(re.search(r"frame-(\d+)", p).group(1)))
sheets = sorted(glob.glob(os.path.join(out, "contact-sheet*.jpg")))
for i, row in enumerate(rows):
    row.append(os.path.basename(pngs[i]) if len(pngs) == len(rows) else "")
open(os.path.join(out, "stills.md"), "w").write(
    "# Stills\n\nEach caption shows its whole sentence at once. \"Last words spoken\" is what the voice has actually said by that moment.\n"
    "The last spoken line of the video has no caption by design: the closing card shows it.\n\n"
    "| Time | Scene | Idea the scene should carry | Last words spoken by then | Full-size still |\n|---|---|---|---|---|\n"
    + "\n".join("| " + " | ".join(r) + " |" for r in rows) + "\n")
print("contact sheet(s), in order:\n  " + "\n  ".join(sheets) + f"\nfull-size stills: {out}/frame-*.png\nnotes for the reviewer: {os.path.join(out, 'stills.md')}")
sys.exit(r.returncode)
