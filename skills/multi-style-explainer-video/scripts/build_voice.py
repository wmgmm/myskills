# Join the voiced lines into one track per scene and measure when each word is spoken.
# Usage, from the project root: python3 <skill>/scripts/build_voice.py
# Reads tools/segments.json and tools/seg/NN_i.wav.
# Writes assets/voice/NN.wav, audio_meta.json (keeps any music entry) and tools/cues.json (word@seconds per scene).
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import difflib, json, os, re, subprocess
import common

cfg = common.config()
FF = common.ffmpeg() or common.die("no ffmpeg with H.264 found; run preflight.py")
T = os.path.join(common.PROJ, "tools"); SEG = os.path.join(T, "seg")
trim = ("silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,"
        "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse")
TARGET_DB = float(cfg["voice"].get("level_db", -20.0))
tempo = float(cfg["voice"].get("tempo", 1.0))
if tempo != 1.0:
    trim += f",atempo={tempo}"

segs = common.segments()
meta_path = os.path.join(common.PROJ, "audio_meta.json")
meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {"bgm": None, "bgm_pending": False, "sfx": []}
music = cfg.get("music") or {}
if music.get("path"):
    meta["bgm"] = {"path": music["path"], "volume": music.get("volume", 0.18)}
os.makedirs(os.path.join(common.PROJ, "assets", "voice"), exist_ok=True)


def word_times(wav, script_words, tdir):
    """One {start,end} per script word. Whisper may split, merge or mishear words, so align by letters."""
    os.makedirs(tdir, exist_ok=True)
    common.hf("transcribe", wav, "--model", "small.en", "--dir", tdir, capture=True)
    try:
        w = json.load(open(os.path.join(tdir, "transcript.json")))
    except Exception:
        w = []
    if len(w) == len(script_words):
        return w, "exact"
    heard = [(c, j) for j, x in enumerate(w) for c in x["text"].lower() if c.isalnum()]
    want = [(c, j) for j, x in enumerate(script_words) for c in x.lower() if c.isalnum()]
    m = {}
    sm = difflib.SequenceMatcher(None, "".join(c for c, _ in want), "".join(c for c, _ in heard), autojunk=False)
    for blk in sm.get_matching_blocks():
        for q in range(blk.size):
            m.setdefault(want[blk.a + q][1], heard[blk.b + q][1])
    if m and len(m) >= 0.7 * len(script_words):
        idx, last = [], min(m.values())
        for j in range(len(script_words)):
            last = max(last, m.get(j, last)); idx.append(last)
        return [{"start": w[j]["start"], "end": w[j]["end"]} for j in idx], "letter-aligned"
    if len(m) >= 2:
        # Some words matched (numbers are often heard as digits: "one two three" -> "123").
        # Keep the measured times for matched words and spread the rest evenly between their neighbours.
        n = len(script_words); t = [None] * n
        for j, h in m.items():
            t[j] = (w[h]["start"], w[h]["end"])
        known = sorted(m)
        edges = [(-1, w[0]["start"])] + [(j, t[j][1]) for j in known] + [(n, w[-1]["end"])]
        for (a, ta), (b, _tb) in zip(edges, edges[1:]):
            gap = [j for j in range(a + 1, b)]
            if not gap:
                continue
            tb = t[b][0] if b < n else w[-1]["end"]
            step = (tb - ta) / len(gap)
            for q, j in enumerate(gap):
                t[j] = (ta + q * step, ta + (q + 1) * step)
        est = [script_words[j] for j in range(n) if j not in m]
        return [{"start": a, "end": b} for a, b in t], f"part-estimated ({len(est)} of {n} words placed between measured ones: {' '.join(est)[:60]})"
    a = w[0]["start"] if w else 0.05
    b = w[-1]["end"] if w else common.duration(wav)
    step = (b - a) / len(script_words)
    return [{"start": a + j * step, "end": a + (j + 1) * step} for j in range(len(script_words))], "EVEN-SPREAD (timings are a guess; check cues on this line)"


voices, cues = [], {}
last_scene = max(segs, key=int)
for f, lines in segs.items():
    n = int(f); parts = []; t = 0.0; segt = []; words = []
    for i, (kind, txt, pause) in enumerate(lines):
        if f == last_scene and i == len(lines) - 1:
            pause = max(pause, 2.5)  # the closing card must stay up long enough to read
        src = os.path.join(SEG, f"{n:02d}_{i}.wav")
        if not os.path.exists(src):
            common.die(f"missing {src}; run voice.py gen")
        tr, pp = src[:-4] + "_t.wav", src[:-4] + "_p.wav"
        subprocess.run([FF, "-y", "-loglevel", "error", "-i", src, "-af", trim, "-ar", "48000", "-ac", "1", tr], check=True)
        subprocess.run([FF, "-y", "-loglevel", "error", "-i", tr, "-af", f"apad=pad_dur={pause}", pp], check=True)
        sw = txt.split()
        wt, how = word_times(tr, sw, os.path.join(T, "trseg", f"{n:02d}_{i}"))
        if how != "exact":
            print(f"  {n:02d}_{i}: {how}")
        st = [y["start"] for y in wt]
        run = next((j for j in range(len(st) - 3) if st[j + 3] - st[j] < 0.3), None)
        if run is not None:  # four words inside 0.3 s: nobody speaks that fast, so the transcriber bunched them
            print(f"  {n:02d}_{i}: SUSPECT timings around '{' '.join(sw[run:run + 4])}' (bunched together). Do not tie a reveal to these words.")
        words += [{"text": x, "start": round(y["start"] + t, 3), "end": round(y["end"] + t, 3)} for x, y in zip(sw, wt)]
        sd, pd = common.duration(tr), common.duration(pp)
        segt.append({"kind": kind, "text": txt, "start": round(t, 3), "speech_end": round(t + sd, 3), "end": round(t + pd, 3)})
        t += pd; parts.append(pp)
    lst = os.path.join(SEG, f"{n:02d}.txt")
    open(lst, "w").write("".join(f"file '{p}'\n" for p in parts))
    out = os.path.join(common.PROJ, "assets", "voice", f"{n:02d}.wav")
    raw = out[:-4] + "_raw.wav"
    subprocess.run([FF, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c:a", "pcm_s16le", raw], check=True)
    # Level every scene to the same loudness (mean near -20 dB, peaks kept under -1.5 dB), whichever voice made it.
    v = subprocess.run([FF, "-hide_banner", "-i", raw, "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
    mean, peak = re.search(r"mean_volume: (-?[\d.]+)", v), re.search(r"max_volume: (-?[\d.]+)", v)
    gain = min(TARGET_DB - float(mean.group(1)), -1.5 - float(peak.group(1))) if mean and peak else 0.0
    subprocess.run([FF, "-y", "-loglevel", "error", "-i", raw, "-af", f"volume={gain:.2f}dB", "-c:a", "pcm_s16le", out], check=True)
    os.remove(raw)
    total = round(common.duration(out), 3)
    words = [dict(id=f"w{j}", **x) for j, x in enumerate(words)]
    voices.append({"frame": n, "path": f"assets/voice/{n:02d}.wav", "duration_s": total, "words": words})
    cues[f] = {"duration_s": total, "segments": segt, "words": [f"{x['text']}@{x['start']}" for x in words]}
meta["voices"] = voices
json.dump(meta, open(meta_path, "w"), indent=2)
json.dump(cues, open(os.path.join(T, "cues.json"), "w"), indent=1)
print({v["frame"]: v["duration_s"] for v in voices}, "total", round(sum(v["duration_s"] for v in voices), 1), "s")
