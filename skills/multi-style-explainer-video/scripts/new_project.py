# Create a new video project folder.
# Usage: python3 <skill>/scripts/new_project.py <folder> "<Video title>"
# Writes video.json (settings, palette, scene worlds), BRIEF.md, the HyperFrames project files,
# the caption skin and the scene fonts. Never overwrites an existing project.
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import datetime, json, os, re, shutil, sys
from common import SKILL

if len(sys.argv) < 3:
    sys.exit(__doc__ or "usage: new_project.py <folder> <title>")
dest, title = os.path.abspath(sys.argv[1]), sys.argv[2]
if os.path.exists(os.path.join(dest, "video.json")):
    sys.exit(f"ERROR: {dest} already holds a project. Pick a new folder; never overwrite a video.")
name = re.sub(r"[^a-z0-9]+", "-", os.path.basename(dest).lower()).strip("-")
for d in ("assets/voice", "assets/bgm", "assets/fonts", "compositions/frames", "renders", "tools", ".hyperframes", "source"):
    os.makedirs(os.path.join(dest, d), exist_ok=True)

video = {
    "name": name,
    "title": title,
    "format": "1920x1080",
    "length_s": 60,
    "audience": "",
    "message": "",
    "language": "UK English",
    "twist": "none",
    "captions": True,
    "min_text_px": 28,
    "caption_band_top": 880,
    "palette": {"ground": "#14171C", "ink": "#EEF1F4", "accent": "#3F8CFF", "accent2": "#F2C14E", "danger": "#D64545", "banned": []},
    "caption": {"font": "Inter", "size_px": 46, "text": "#1E293B", "pill": "#FFFFFF", "hold_s": 0.8},
    "voice": {"engine": "kokoro", "id": "bm_george", "speed": 1.2, "tempo": 1.0},
    "music": {"path": None, "volume": 0.18},
    "frames": [
        {"id": "01-open", "title": "Open: <the hook>", "world": "<the visual world, its ground colour, fonts, exact on-screen labels in quotes, and what happens on which spoken words>"}
    ],
}
json.dump(video, open(os.path.join(dest, "video.json"), "w"), indent=2)
json.dump({"1": [["body", "Replace with the approved script, one sentence per entry.", 0.3]]}, open(os.path.join(dest, "tools", "segments.json"), "w"), indent=1)
json.dump({"paths": {"blocks": "compositions", "components": "compositions/components", "assets": "assets"}, "media": {"autoProxy": True}},
          open(os.path.join(dest, "hyperframes.json"), "w"), indent=2)
json.dump({"name": name, "private": True, "type": "module"}, open(os.path.join(dest, "package.json"), "w"), indent=2)
json.dump({"id": name, "name": name, "createdAt": datetime.datetime.now(datetime.timezone.utc).isoformat()}, open(os.path.join(dest, "meta.json"), "w"), indent=2)
shutil.copy(os.path.join(SKILL, "vendor", "hyperframes", "caption-skin.html"), os.path.join(dest, ".hyperframes", "caption-skin.html"))
for f in os.listdir(os.path.join(SKILL, "assets", "fonts")):
    if f.endswith(".ttf"):
        shutil.copy(os.path.join(SKILL, "assets", "fonts", f), os.path.join(dest, "assets", "fonts", f))
brief = open(os.path.join(SKILL, "assets", "brief-template.md")).read().replace("<VIDEO TITLE>", title).replace("<DATE>", datetime.date.today().isoformat())
open(os.path.join(dest, "BRIEF.md"), "w").write(brief)
print(f"created {dest}\nnext: fill BRIEF.md and video.json, then write tools/segments.json once the script is approved")
