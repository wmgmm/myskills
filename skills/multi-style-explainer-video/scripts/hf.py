# Run the pinned HyperFrames CLI with a working environment (H.264-capable ffmpeg first on PATH,
# a Python that has the local voice, no skill self-update).
# Usage, from the project root:  python3 <skill>/scripts/hf.py check
#                                python3 <skill>/scripts/hf.py snapshot --at 1.0,5.5
#                                python3 <skill>/scripts/hf.py render --quality high --output renders/name_v1.mp4
import sys; sys.dont_write_bytecode = True  # keep the skill folder clean
import sys
from common import hf

sys.exit(hf(*sys.argv[1:]).returncode)
