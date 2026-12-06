# Put the built scenes together into one playable video project and check it.
# Usage, from the project root: python3 <skill>/scripts/assemble.py
# Steps: captions (on unless video.json "captions" is false) -> index.html -> transitions -> audit.py -> engine check.
# Exit 0 = ready to snapshot and render. Any failure prints the finding; fix the named frame and rerun.
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import os, subprocess, sys
import common, caption_post

sys.stdout.reconfigure(line_buffering=True)
cfg = common.config()
SB = os.path.join(common.PROJ, "STORYBOARD.md")
missing = [f["id"] for f in cfg["frames"] if not os.path.exists(os.path.join(common.PROJ, "compositions", "frames", f["id"] + ".html"))]
if missing:
    common.die(f"frames not built yet: {missing}")
# The assembler only mounts frames marked as built.
sb = open(SB).read().replace("- status: outline", "- status: animated")
open(SB, "w").write(sb)

cap_html = os.path.join(common.PROJ, "compositions", "captions.html")
if cfg.get("captions", True):
    common.node("captions.mjs", "build", "--storyboard", SB, "--audio-meta", "audio_meta.json", "--hyperframes", ".", "--out", "caption_groups.json")
    caption_post.run()
elif os.path.exists(cap_html):
    os.remove(cap_html)
common.node("assemble-index.mjs", "--storyboard", SB, "--hyperframes", ".")
common.node("transitions.mjs", "inject", "--storyboard", SB, "--hyperframes", ".")
common.node("transitions.mjs", "verify", "--storyboard", SB, "--index", "index.html")

audit = subprocess.run([sys.executable, os.path.join(common.SKILL, "scripts", "audit.py")], cwd=common.PROJ).returncode
band = cfg.get("caption_band_top", 880) / int(cfg["format"].split("x")[1])
check = common.hf("check", "--caption-zone", f"x0=0;y0={band:.3f};x1=1;y1=1").returncode
print(f"audit: {'pass' if audit == 0 else 'FAIL'} | engine check: {'pass' if check == 0 else 'FAIL'}")
sys.exit(1 if (audit or check) else 0)
