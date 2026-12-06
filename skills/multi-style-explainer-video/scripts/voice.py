# Make the voiceover, one script line per file, so each line can be checked and redone on its own.
# Usage, from the project root:
#   python3 <skill>/scripts/voice.py samples "A sentence from the script." [elevenlabs_voice_id ...]
#                                                                            -> tools/samples/*.wav for the user to choose from
#   python3 <skill>/scripts/voice.py gen                                     -> tools/seg/NN_i.wav for every line not yet voiced
#   python3 <skill>/scripts/voice.py gen 03_1 05_0                           -> redo just those lines
#   python3 <skill>/scripts/voice.py voices                                  -> list the ElevenLabs voices on the account
# The voice comes from video.json "voice": {"engine": "kokoro" | "elevenlabs", "id": ..., "speed": ...}.
# ElevenLabs needs ELEVENLABS_API_KEY (environment, project .env, or a line in ~/.bashrc and the like) and sends the script text to elevenlabs.io.
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import json, os, subprocess, sys, urllib.request, urllib.error
import common

KOKORO_UK = ["bm_george", "bf_emma", "bm_lewis", "bf_isabella"]
KOKORO_OTHER = ["bm_george", "bf_emma", "am_michael", "af_heart"]


def kokoro(text, voice, speed, out):
    r = common.hf("tts", text, "--voice", voice, "--speed", str(speed), "-o", out, capture=True)
    if not (os.path.exists(out) and os.path.getsize(out) > 1000):
        common.die(f"Kokoro wrote no audio for {out}:\n{(r.stdout + r.stderr)[-600:]}\nRun preflight.py for the fix.")


def elevenlabs(text, voice, out, model="eleven_multilingual_v2", settings=None):
    key = common.elevenlabs_key() or common.die("ELEVENLABS_API_KEY is not set (environment, .env or shell start-up file)")
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128"
    req = urllib.request.Request(url, data=json.dumps({"text": text, "model_id": model, "seed": 7, **({"voice_settings": settings} if settings else {})}).encode(),
                                 headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg"})
    try:
        audio = urllib.request.urlopen(req, timeout=120).read()
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="replace")[:400]
        hint = "\n  This voice is not available to this account through the API (free plans can use only 'premade' voices). Pick another from: voice.py voices" if e.code in (401, 402, 403) and "voice" in body.lower() else ""
        raise RuntimeError(f"ElevenLabs returned {e.code} for voice {voice}: {body}{hint}")
    mp3 = out[:-4] + ".mp3"
    open(mp3, "wb").write(audio)
    subprocess.run([common.ffmpeg(), "-y", "-loglevel", "error", "-i", mp3, "-ar", "48000", "-ac", "1", out], check=True)
    os.remove(mp3)


def speak(text, v, out):
    if v.get("engine") == "elevenlabs":
        elevenlabs(text, v["id"], out, v.get("model", "eleven_multilingual_v2"), v.get("settings"))
    else:
        kokoro(text, v.get("id", "bm_george"), v.get("speed", 1.2), out)


cfg = common.config()
mode = sys.argv[1] if len(sys.argv) > 1 else ""
if mode == "samples":
    text = sys.argv[2] if len(sys.argv) > 2 else common.die("give one sentence from the script to sample")
    d = os.path.join(common.PROJ, "tools", "samples"); os.makedirs(d, exist_ok=True)
    tag = "%08x" % (__import__("zlib").crc32(text.encode()))  # samples of the same sentence are not made twice
    for vid in (KOKORO_UK if "uk" in cfg.get("language", "UK English").lower() or "brit" in cfg.get("language", "").lower() else KOKORO_OTHER):
        out = os.path.join(d, f"kokoro_{vid}_{tag}.wav")
        if not os.path.exists(out):
            kokoro(text, vid, cfg["voice"].get("speed", 1.2), out)
        print(out)
    ids = sys.argv[3:] or ([cfg["voice"]["id"]] if cfg["voice"].get("engine") == "elevenlabs" else [])
    failed = 0
    for vid in ids:  # ElevenLabs voice ids named on the command line: sends this one sentence to elevenlabs.io
        out = os.path.join(d, f"elevenlabs_{vid}_{tag}.wav")
        try:
            if not os.path.exists(out):
                elevenlabs(text, vid, out, cfg["voice"].get("model", "eleven_multilingual_v2"))
            print(f"ElevenLabs sample {ids.index(vid) + 1}: {out}")
        except RuntimeError as e:
            failed += 1; print(f"SKIPPED {vid}: {e}")
    sys.exit(1 if ids and failed == len(ids) else 0)
elif mode == "gen":
    segs = common.segments()
    d = os.path.join(common.PROJ, "tools", "seg"); os.makedirs(d, exist_ok=True)
    want = set(sys.argv[2:])
    for f, lines in segs.items():
        for i, (_kind, text, _pause) in enumerate(lines):
            key = f"{int(f):02d}_{i}"; out = os.path.join(d, key + ".wav")
            if (want and key not in want) or (not want and os.path.exists(out)):
                continue
            try:
                speak(text, cfg["voice"], out)
            except RuntimeError as e:
                common.die(str(e))
            print(key, round(common.duration(out), 2), flush=True)
elif mode == "voices":
    key = common.elevenlabs_key() or common.die("ELEVENLABS_API_KEY is not set (environment, .env or shell start-up file)")
    req = urllib.request.Request("https://api.elevenlabs.io/v2/voices?page_size=100", headers={"xi-api-key": key})
    vs = json.load(urllib.request.urlopen(req, timeout=60)).get("voices", [])
    vs.sort(key=lambda v: (v.get("category") != "premade", v.get("name") or ""))
    print("id | name | category | accent | gender | age | use   (free plans can use only category 'premade' through the API)")
    for v in vs:
        L = v.get("labels") or {}
        print(" | ".join(str(x or "-") for x in (v.get("voice_id"), v.get("name"), v.get("category"), L.get("accent"), L.get("gender"), L.get("age"), L.get("use_case") or L.get("description"))))
else:
    sys.exit("usage: voice.py samples \"<line>\" | gen [keys...] | voices")
