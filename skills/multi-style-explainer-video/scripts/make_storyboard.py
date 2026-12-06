# Write STORYBOARD.md and frame.md from video.json (scene worlds, palette) plus the measured voice
# timings in tools/cues.json, then build one packet per scene for the frame workers.
# Usage, from the project root: python3 <skill>/scripts/make_storyboard.py
# Both files are generated: change video.json or the script and rerun, never hand-edit them.
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import json, os
import common

cfg = common.config()
cues_path = os.path.join(common.PROJ, "tools", "cues.json")
if not os.path.exists(cues_path):
    common.die("tools/cues.json is missing; run build_voice.py first (scene lengths come from the real voice)")
cues = json.load(open(cues_path))
frames = cfg["frames"]
if len(frames) != len(cues):
    common.die(f"video.json has {len(frames)} frames but the script has {len(cues)} scenes; they must match one to one")
worlds = [f["world"].split(":")[0].split(".")[0].strip().lower() for f in frames]
pal, cap = cfg["palette"], cfg["caption"]
minpx, band = cfg.get("min_text_px", 28), cfg.get("caption_band_top", 880)
fonts = sorted(f[:-4] for f in os.listdir(os.path.join(common.PROJ, "assets", "fonts")) if f.endswith(".ttf"))
banned = ", ".join(pal.get("banned") or []) or "none listed"
total = round(sum(c["duration_s"] for c in cues.values()), 1)

hard_rules = [
    f"Each frame is its own radically different visual world (named per frame). The world sets its own ground, fonts and drawing style; these hard rules always apply.",
    f"On-screen copy: use exactly the quoted labels in the frame's World text and nothing else. Short words only; the voiceover carries the sentence. {cfg.get('language', 'UK English')}. No em dashes or en dashes.",
    f"Readability: no visible text under {minpx}px." + (f" Captions are on: keep key content above y {band}." if cfg.get("captions", True) else ""),
    f"Colours never used for text: {banned}. The danger colour {pal['danger']} is only for an error or warning mark.",
    "People are simple, friendly, gender-neutral flat figures. No names, no photos, no real logos or brand names. Placeholder labels must be obviously anonymous (A v B, Team 1), never plausible invented detail.",
    "Hand-made for its idea, not generic AI imagery: no glowing brains, circuit boards, robots, sparkle icons, gradient blobs, lens flares or meaningless HUDs.",
    "Pace: fast. Reveal each piece on its spoken word cue, settle quickly, then hold. Never show an outcome before the voice reaches it. No infinite loops, no randomness, no CSS transitions.",
    'Fonts: Inter by Google Fonts @import, or a scene font loaded with @font-face from url("assets/fonts/<Name>.ttf") (relative to the project root, never ../../).',
]

out = ["---", f"format: {cfg['format']}", f"duration: {round(total)}s", f"message: {json.dumps(cfg.get('message', ''))}",
       "arc: " + " -> ".join(worlds), f"audience: {cfg.get('audience', '')}", "mode: autonomous",
       f"music: {'supplied track' if (cfg.get('music') or {}).get('path') else 'none'}", "---", "", "## Video direction", ""]
out += [f"- {r}" for r in hard_rules] + [""]
for i, fr in enumerate(frames, 1):
    c = cues[str(i)]
    vo = " ".join(s["text"] for s in c["segments"])
    out += [f"## Frame {i} — {fr['title']}", "", f"- scene: {fr['title']}", f'- voiceover: "{vo}"', f"- duration: {c['duration_s']}s",
            "- transition_in: cut", "- status: outline", f"- src: compositions/frames/{fr['id']}.html", "- blueprint: compose",
            f"- focal: {fr['title']}", "", f"World: {fr['world']}", "", "Segments (frame-local seconds):"]
    out += [f"  - {s['kind'].upper()} {s['start']:.2f}s to {s['end']:.2f}s: \"{s['text']}\"" for s in c["segments"]]
    out += ["", "Word cues: " + " ".join(c["words"]), ""]
open(os.path.join(common.PROJ, "STORYBOARD.md"), "w").write("\n".join(out))

tpl = open(os.path.join(common.SKILL, "assets", "frame-template.md")).read()
subs = {"<VIDEO TITLE>": cfg["title"], "<FORMAT>": cfg["format"], "<GROUND>": pal["ground"], "<INK>": pal["ink"], "<ACCENT>": pal["accent"],
        "<ACCENT2>": pal["accent2"], "<DANGER>": pal["danger"], "<SCENE FONTS>": ", ".join(fonts), "<MIN PX>": str(minpx),
        "<HARD RULES>": "\n".join(f"{n}. {r}" for n, r in enumerate(hard_rules, 1)),
        "<WORLDS>": "\n".join(f"{n}. {f['title']}: {f['world'].split('.')[0]}." for n, f in enumerate(frames, 1))}
for k, v in subs.items():
    tpl = tpl.replace(k, v)
open(os.path.join(common.PROJ, "frame.md"), "w").write(tpl)
common.node("frame-packets.mjs", "--project", common.PROJ, "--storyboard", os.path.join(common.PROJ, "STORYBOARD.md"))
for i, fr in enumerate(frames, 1):
    d = cues[str(i)]["duration_s"]
    if d > 14 and i != len(frames):
        print(f"NOTE: scene {fr['id']} runs {d}s. Over about 12s a single picture drags: split it into two scenes with different worlds, or cut words.")
print(f"STORYBOARD.md and frame.md written: {len(frames)} scenes, {total}s")
