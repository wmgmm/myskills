#!/usr/bin/env python3
"""Mirror single-file skills into skills-for-any-chatbot/ for easy download.

Usage (from the repo root):
    python skills/skill-builder/scripts/sync_chatbot_skills.py          copy
    python skills/skill-builder/scripts/sync_chatbot_skills.py --check  report only

A skill is mirrored when its SKILL.md works alone: the skill has no scripts/
folder and SKILL.md names no bundled file. Each copy is saved as
<skill-name>-SKILL.md so downloads stay distinguishable.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from validate_skill import REPO_ROOT, referenced_paths  # noqa: E402

MIRROR = REPO_ROOT / "skills-for-any-chatbot"


def expected():
    """Return {mirror file name: SKILL.md text} for every single-file skill."""
    wanted = {}
    for skill_md in sorted((REPO_ROOT / "skills").glob("*/SKILL.md")):
        text = skill_md.read_text()
        if (skill_md.parent / "scripts").exists() or referenced_paths(text):
            continue
        wanted[f"{skill_md.parent.name}-SKILL.md"] = text
    return wanted


def problems():
    """List mirror files that are missing, stale or left over."""
    wanted = expected()
    found = []
    for name, text in wanted.items():
        path = MIRROR / name
        if not path.exists():
            found.append(f"{name} is missing")
        elif path.read_text() != text:
            found.append(f"{name} is out of date")
    for path in MIRROR.glob("*-SKILL.md"):
        if path.name not in wanted:
            found.append(f"{path.name} has no matching single-file skill")
    return found


def main(argv):
    if "--check" in argv:
        found = problems()
        for item in found:
            print(f"skills-for-any-chatbot: {item}")
        return 1 if found else 0
    wanted = expected()
    MIRROR.mkdir(exist_ok=True)
    for path in MIRROR.glob("*-SKILL.md"):
        if path.name not in wanted:
            path.unlink()
            print(f"Removed {path.name}")
    for name, text in wanted.items():
        (MIRROR / name).write_text(text)
        print(f"Wrote skills-for-any-chatbot/{name}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
