# Check this machine can build a video. Prints one line per check and the exact fix for each failure.
# Usage: python3 <skill>/scripts/preflight.py [--sources]   (--sources also checks the slide/document readers)
# Exit 0 = ready. Exit 1 = a required check failed.
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import os, shutil, subprocess, sys, tempfile
import common

bad = 0


def row(ok, name, detail, fix=None, required=True):
    global bad
    mark = "OK  " if ok else ("FAIL" if required else "note")
    print(f"[{mark}] {name}: {detail}")
    if not ok and fix:
        print(f"       fix: {fix}")
    if not ok and required:
        bad += 1


node = shutil.which("node")
ver = subprocess.run([node, "--version"], capture_output=True, text=True).stdout.strip() if node else ""
major = int(ver.lstrip("v").split(".")[0]) if ver else 0
row(major >= 20, "Node.js", ver or "not found", "install Node.js 20 or newer from https://nodejs.org")
row(bool(shutil.which("npx")), "npx", shutil.which("npx") or "not found", "comes with Node.js; reinstall Node.js")

ff = common.ffmpeg()
row(bool(ff), "ffmpeg with H.264 (libx264)", ff or "none found on PATH",
    "Ubuntu: sudo apt install ffmpeg | macOS: brew install ffmpeg | Windows: winget install ffmpeg. "
    "If you have one elsewhere, set FFMPEG=/path/to/ffmpeg")
row(bool(common.ffprobe()), "ffprobe", common.ffprobe() or "not found", "installed with ffmpeg")

py = common.kokoro_python()
row(bool(py), "Local voice (Kokoro)", py or "no Python found with kokoro_onnx",
    f"{sys.executable} -m pip install kokoro-onnx soundfile   (or set HYPERFRAMES_PYTHON to a Python that has them)")

engine_ok = False
if major >= 20 and ff:
    ok, why = common.install_engine()
    row(ok, f"Render engine {common.HF_VERSION} (locked install in {common.engine_dir()})", why,
        "needs internet for the one-off install from registry.npmjs.org; check the connection or proxy and rerun")
    out = ""
    if ok:
        r = common.hf("doctor", capture=True, cwd=tempfile.gettempdir())
        out = r.stdout + r.stderr
        engine_ok = "hyperframes doctor" in out
        row(engine_ok, "Render engine starts", "runs" if engine_ok else out.strip()[-300:], "delete the engine folder above and rerun preflight")
    for line in out.splitlines():
        s = line.strip()
        if s.startswith("✗") and any(k in s for k in ("whisper", "Chrome", "FFmpeg", "FFprobe")):
            row(False, "Engine check", s, "run: python3 <skill>/scripts/hf.py doctor   and follow its hint; whisper and Chrome download on first use",
                required=False)

if py and engine_ok and "--quick" not in sys.argv:
    d = tempfile.mkdtemp()
    wav = os.path.join(d, "t.wav")
    r = common.hf("tts", "Testing the voice.", "--voice", "bm_george", "-o", wav, capture=True, cwd=d)
    ok = os.path.exists(wav) and os.path.getsize(wav) > 1000
    row(ok, "Voice test (writes a wav)", "ok" if ok else (r.stdout + r.stderr).strip()[-300:],
        "the first run downloads the voice model; rerun with internet access")
    if ok:
        r = common.hf("transcribe", wav, "--model", "small.en", "--dir", d, capture=True, cwd=d)
        ok2 = os.path.exists(os.path.join(d, "transcript.json"))
        row(ok2, "Speech check (Whisper transcribe)", "ok" if ok2 else (r.stdout + r.stderr).strip()[-300:],
            "the first run downloads and builds whisper; it needs a C compiler (Ubuntu: sudo apt install build-essential cmake)")

if "--sources" in sys.argv:
    so = shutil.which("soffice") or shutil.which("libreoffice")
    row(bool(so), "LibreOffice (reads pptx/docx)", so or "not found",
        "Ubuntu: sudo apt install libreoffice | macOS: brew install --cask libreoffice | or export the file to PDF yourself", required=False)
    pp = shutil.which("pdftoppm")
    row(bool(pp), "pdftoppm (page images)", pp or "not found",
        "Ubuntu: sudo apt install poppler-utils | macOS: brew install poppler", required=False)

key = bool(common.elevenlabs_key())
print(f"[info] ElevenLabs voice: {'available (ELEVENLABS_API_KEY found)' if key else 'not configured (optional; the free local voice is used)'}")
print("READY" if not bad else f"NOT READY: {bad} required check(s) failed")
sys.exit(1 if bad else 0)
