# Shared helpers. Every script runs from the video project root (the folder holding video.json).
import re, sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import json, os, shutil, subprocess, sys

SKILL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VENDOR = os.path.join(SKILL, "vendor", "hyperframes", "scripts")
HF_VERSION = "0.8.113"  # must match engine/package-lock.json
PROJ = os.getcwd()


def die(msg):
    sys.exit(f"ERROR: {msg}")


def config():
    p = os.path.join(PROJ, "video.json")
    if not os.path.exists(p):
        die(f"no video.json in {PROJ}. Run the scripts from the video project root.")
    return json.load(open(p))


def segments():
    """tools/segments.json: {"1": [["body", "One spoken line.", pause_seconds], ...], "2": ...}"""
    return json.load(open(os.path.join(PROJ, "tools", "segments.json")))


def _has_x264(ff):
    try:
        out = subprocess.run([ff, "-hide_banner", "-encoders"], capture_output=True, text=True, timeout=20).stdout
    except Exception:
        return False
    return "libx264" in out


def ffmpeg():
    """First ffmpeg that can encode H.264. Some bundled builds (conda) cannot, and the render then fails."""
    cands = [os.environ.get("FFMPEG"), shutil.which("ffmpeg"), "/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/opt/homebrew/bin/ffmpeg"]
    for c in cands:
        if c and os.path.exists(c) and _has_x264(c):
            return c
    return None


def ffprobe():
    ff = ffmpeg()
    if ff:
        p = os.path.join(os.path.dirname(ff), "ffprobe" + (".exe" if ff.endswith(".exe") else ""))
        if os.path.exists(p):
            return p
    return shutil.which("ffprobe")


def kokoro_python():
    """A Python that can import kokoro_onnx (the local voice). The CLI reads HYPERFRAMES_PYTHON."""
    cands = [os.environ.get("HYPERFRAMES_PYTHON"), sys.executable, shutil.which("python3"), shutil.which("python")]
    for c in cands:
        if not c:
            continue
        try:
            if subprocess.run([c, "-c", "import kokoro_onnx, soundfile"], capture_output=True, timeout=60).returncode == 0:
                return c
        except Exception:
            pass
    return None


def hf_env():
    env = dict(os.environ)
    # Stop the CLI installing or updating its own agent skills: this skill carries what it needs.
    env.update(HYPERFRAMES_SKIP_SKILLS="1", HYPERFRAMES_NO_UPDATE_CHECK="1", HYPERFRAMES_SKILL_PKG_VERSION=HF_VERSION)
    for k in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENAI_API_KEY"):
        env.pop(k, None)  # the engine would otherwise send stills to an outside service for description
    ff = ffmpeg()
    if ff:
        env["PATH"] = os.path.dirname(ff) + os.pathsep + env.get("PATH", "")
    py = kokoro_python()
    if py:
        env["HYPERFRAMES_PYTHON"] = py
    return env


def engine_dir():
    base = os.environ.get("EXPLAINER_ENGINE_DIR") or os.path.join(os.path.expanduser("~"), ".cache", "multi-style-explainer-video")
    return os.path.join(base, f"engine-{HF_VERSION}")


def engine_bin():
    return os.path.join(engine_dir(), "node_modules", ".bin", "hyperframes" + (".cmd" if os.name == "nt" else ""))


def install_engine():
    """Install the render engine from the lockfile shipped in this skill (exact versions, integrity-checked).
    `npm ci` installs only what the lockfile names, so a fresh machine gets the same engine the skill was tested with."""
    if os.path.exists(engine_bin()):
        return True, "already installed"
    npm = shutil.which("npm")
    if not npm:
        return False, "npm not found (install Node.js 20 or newer)"
    d = engine_dir(); os.makedirs(d, exist_ok=True)
    for f in ("package.json", "package-lock.json"):
        shutil.copy(os.path.join(SKILL, "engine", f), os.path.join(d, f))
    r = subprocess.run([npm, "ci", "--no-audit", "--no-fund"], cwd=d, capture_output=True, text=True)
    if r.returncode != 0 or not os.path.exists(engine_bin()):
        return False, (r.stdout + r.stderr).strip()[-500:]
    return True, "installed"


def hf_cmd(*args):
    if not os.path.exists(engine_bin()):
        ok, why = install_engine()
        if not ok:
            die(f"could not install the render engine: {why}\nRun preflight.py for the fix.")
    return [engine_bin(), *args]


def hf(*args, capture=False, check=False, cwd=None):
    """Run the pinned HyperFrames CLI."""
    return subprocess.run(hf_cmd(*args), env=hf_env(), cwd=cwd or PROJ, capture_output=capture, text=True, check=check)


def node(script, *args, check=True):
    """Run a vendored HyperFrames helper script."""
    return subprocess.run(["node", os.path.join(VENDOR, script), *args], cwd=PROJ, check=check)


def duration(path):
    return float(subprocess.check_output([ffprobe(), "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path]))


def elevenlabs_key():
    """The ElevenLabs key, or None. Looks in the environment first, then for a line
    ELEVENLABS_API_KEY=... in the project's .env and the user's shell start-up files, because a key
    put in ~/.bashrc is often not exported to the shell these scripts run in. Never print the value."""
    k = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if k:
        return k
    home = os.path.expanduser("~")
    files = [os.path.join(os.getcwd(), ".env")] + [os.path.join(home, f) for f in (".bashrc", ".bash_profile", ".profile", ".zshrc", ".zshenv", ".env")]
    for f in files:
        try:
            for line in open(f, encoding="utf8", errors="replace"):
                m = re.match(r"""\s*(?:export\s+)?ELEVENLABS_API_KEY\s*=\s*["']?([^"'\s#]+)""", line)
                if m:
                    return m.group(1)
        except OSError:
            pass
    return None
