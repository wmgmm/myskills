# Measure a rendered video: duration, codecs, size and loudness. Report these numbers to the user.
# Usage, from the project root: python3 <skill>/scripts/measure.py renders/<name>_v1.mp4
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import re, subprocess
import common

mp4 = sys.argv[1] if len(sys.argv) > 1 else common.die("give the mp4 path")
probe = subprocess.check_output([common.ffprobe(), "-v", "error", "-show_entries", "format=duration:stream=codec_name,width,height",
                                 "-of", "default=nw=1", mp4], text=True)
vol = subprocess.run([common.ffmpeg(), "-hide_banner", "-i", mp4, "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
codecs = re.findall(r"codec_name=(\w+)", probe); dur = float(re.search(r"duration=([\d.]+)", probe).group(1))
size = re.search(r"width=(\d+)\s+height=(\d+)", probe)
mean = re.search(r"mean_volume: (-?[\d.]+) dB", vol); peak = re.search(r"max_volume: (-?[\d.]+) dB", vol)
cfg = common.config()
v = cfg.get("voice", {})
print(f"voice: {v.get('engine', 'kokoro')} / {v.get('name') or v.get('id')}" + (f" / {v.get('model', 'eleven_multilingual_v2')}" if v.get("engine") == "elevenlabs" else ""))
print(f"file: {mp4}\nduration: {dur:.1f}s (asked for about {cfg.get('length_s')}s)\ncodecs: {', '.join(codecs)}\nframe: {size.group(1)}x{size.group(2) if size else '?'}"
      f"\nmean volume: {mean.group(1) if mean else '?'} dB (aim near -20)\npeak volume: {peak.group(1) if peak else '?'} dB")
if mean and not -24 <= float(mean.group(1)) <= -16:
    print("NOTE: the sound is quieter or louder than usual. With music it reads lower; otherwise rerun build_voice.py, assemble.py and the render.")
ok = "h264" in codecs and "aac" in codecs
print("OK" if ok else "PROBLEM: expected h264 video and aac audio")
sys.exit(0 if ok else 1)
