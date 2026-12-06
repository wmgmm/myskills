# Check every voiced line says what the approved script says. Text-to-speech sometimes drops,
# repeats or invents words, most often on very short lines.
# Usage, from the project root: python3 <skill>/scripts/verify.py [keys...]
# Transcribes each tools/seg/NN_i.wav on its own (one at a time: concurrent runs lose word timings),
# rechecks a doubtful line with a larger model before calling it bad, and writes tools/bad.json.
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import difflib, json, os, re, sys
import common

NUMBERISH = re.compile(r"^(\d[\d,.]*|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|"
                       r"seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|and|percent|per|cent)$")


def norm(t):
    # numbers are spoken and transcribed in many forms ("2,000" / "two thousand"), so they are left out of the comparison
    return [w for w in re.findall(r"[a-z0-9']+", t.lower().replace("-", " ").replace("%", " percent")) if not NUMBERISH.match(w)]


def heard(wav, d, model):
    os.makedirs(d, exist_ok=True)
    tj = os.path.join(d, "transcript.json")
    if os.path.exists(tj):
        os.remove(tj)
    common.hf("transcribe", wav, "--model", model, "--dir", d, capture=True)
    try:
        return " ".join(w["text"] for w in json.load(open(tj)))
    except Exception:
        return ""


segs = common.segments()
T = os.path.join(common.PROJ, "tools")
keys = sys.argv[1:] or [f"{int(f):02d}_{i}" for f, ss in segs.items() for i, _ in enumerate(ss)]
bad = []
for k in keys:
    f, i = k.split("_")
    txt = segs[str(int(f))][int(i)][1]
    wav = os.path.join(T, "seg", k + ".wav")
    if not os.path.exists(wav):
        bad.append(k); print(f"MISSING {k}"); continue
    for model in ("small.en", "medium.en"):
        got = heard(wav, os.path.join(T, "tr", k), model)
        r = difflib.SequenceMatcher(None, norm(txt), norm(got)).ratio()
        if r >= 0.9:
            break
    if r < 0.9:
        bad.append(k); print(f"BAD {k} {r:.2f}\n  script: {txt}\n  heard:  {got}")
    elif norm(txt) != norm(got):
        print(f"close {k} {r:.2f} (passes; usually the transcriber, not the voice)\n  script: {txt}\n  heard:  {got}")
json.dump(bad, open(os.path.join(T, "bad.json"), "w"))
print(f"checked {len(keys)} line(s); bad: {bad}")
sys.exit(1 if bad else 0)
