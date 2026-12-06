#!/usr/bin/env python3
"""Check Claude skills against the wmgmm/myskills house rules.

Usage (from the repo root):
    python skills/skill-builder/scripts/validate_skill.py skills/<name>
    python skills/skill-builder/scripts/validate_skill.py --all

Rules live in skills/skill-builder/references/repo-conventions.md.
Exit code 0 means no errors. Warnings never fail the run.
Requires PyYAML.
"""

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from quick_validate import validate_skill as spec_validate  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parents[3]
MARKETPLACE = REPO_ROOT / ".claude-plugin" / "marketplace.json"
MAX_BODY_LINES = 500
PATH_PREFIXES = ("scripts/", "references/", "assets/", "agents/", "eval-viewer/", "evals/")
TRIGGER_PHRASE = "use this when"


def marketplace_skills():
    """Return the set of resolved skill paths listed in marketplace.json."""
    data = json.loads(MARKETPLACE.read_text())
    listed = set()
    for plugin in data.get("plugins", []):
        source = REPO_ROOT / plugin.get("source", "./")
        for entry in plugin.get("skills", []):
            listed.add((source / entry).resolve())
    return listed


def referenced_paths(body):
    """Find backticked relative paths such as `scripts/foo.py` in SKILL.md."""
    found = set()
    for token in re.findall(r"`([^`\n]+)`", body):
        token = token.strip()
        if token.startswith(PATH_PREFIXES) and not re.search(r"[<>*{}\s]", token):
            found.add(token.rstrip("/.,"))
    return sorted(found)


def check_skill(skill_dir, listed, is_template=False):
    errors, warnings = [], []
    skill_dir = Path(skill_dir).resolve()
    skill_md = skill_dir / "SKILL.md"

    ok, message = spec_validate(skill_dir)
    if not ok:
        return [message], warnings

    content = skill_md.read_text()
    front, body = re.match(r"^---\n(.*?)\n---\n?(.*)$", content, re.DOTALL).groups()
    name = re.search(r"^name:\s*(.+)$", front, re.M).group(1).strip().strip("\"'")
    desc_match = re.search(r"^description:\s*(.+)$", front, re.M)
    description = desc_match.group(1).strip() if desc_match else ""

    if not is_template and name != skill_dir.name:
        errors.append(f"name '{name}' does not match folder '{skill_dir.name}'")

    total_lines = content.count("\n") + 1
    if total_lines > MAX_BODY_LINES:
        errors.append(f"SKILL.md has {total_lines} lines; the limit is {MAX_BODY_LINES}. Move detail into references/")

    if TRIGGER_PHRASE not in description.lower():
        errors.append("description needs a second sentence starting 'Use this when you ask to ...'")

    if not (skill_dir / "LICENSE.txt").exists():
        errors.append("LICENSE.txt is missing")

    if is_template:
        return errors, warnings

    for rel in referenced_paths(body):
        if not (skill_dir / rel).exists():
            errors.append(f"SKILL.md mentions `{rel}` but the path does not exist")

    evals_file = skill_dir / "evals" / "evals.json"
    if not evals_file.exists():
        errors.append("evals/evals.json is missing")
    else:
        try:
            evals = json.loads(evals_file.read_text())
            if evals.get("skill_name") != name:
                errors.append("evals.json skill_name does not match the skill name")
            count = len(evals.get("evals", []))
            if count < 3:
                warnings.append(f"evals.json holds {count} eval(s); aim for 3 to 5 realistic prompts")
        except json.JSONDecodeError as exc:
            errors.append(f"evals/evals.json does not parse: {exc}")

    if skill_dir not in listed:
        errors.append("skill is not listed in .claude-plugin/marketplace.json")

    return errors, warnings


def main(argv):
    if len(argv) != 2:
        print(__doc__)
        return 2

    listed = marketplace_skills()
    if argv[1] == "--all":
        targets = [(p.parent, False) for p in sorted((REPO_ROOT / "skills").glob("*/SKILL.md"))]
        targets.append((REPO_ROOT / "template", True))
        on_disk = {t[0].resolve() for t in targets}
        missing = [p for p in listed if p not in on_disk]
    else:
        target = Path(argv[1]).resolve()
        targets = [(target, target == (REPO_ROOT / "template").resolve())]
        missing = []

    failed = False
    for skill_dir, is_template in targets:
        errors, warnings = check_skill(skill_dir, listed, is_template)
        label = Path(skill_dir).resolve().relative_to(REPO_ROOT)
        status = "FAIL" if errors else "ok"
        print(f"[{status}] {label}")
        for item in errors:
            print(f"    error: {item}")
        for item in warnings:
            print(f"    warning: {item}")
        failed = failed or bool(errors)

    for path in missing:
        print(f"[FAIL] marketplace.json lists {path.relative_to(REPO_ROOT)} but no SKILL.md exists there")
        failed = True

    if argv[1] == "--all":
        from sync_chatbot_skills import problems  # imported late: that module imports this one
        for item in problems():
            print(f"[FAIL] skills-for-any-chatbot: {item}. Run scripts/sync_chatbot_skills.py")
            failed = True

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
