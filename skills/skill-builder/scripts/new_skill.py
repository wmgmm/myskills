#!/usr/bin/env python3
"""Scaffold a new Claude skill in the wmgmm/myskills repository.

Usage (from the repo root):
    python skills/skill-builder/scripts/new_skill.py <name>

Copies template/ into skills/<name>/, sets the skill name, adds an evals stub
and registers the skill in .claude-plugin/marketplace.json. A plugin that does
not exist yet gets created with a placeholder description for you to rewrite.
"""

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
TEMPLATE = REPO_ROOT / "template"
MARKETPLACE = REPO_ROOT / ".claude-plugin" / "marketplace.json"


def main():
    parser = argparse.ArgumentParser(description="Scaffold a new Claude skill")
    parser.add_argument("name", help="lowercase letters, digits and hyphens, e.g. tidy-references")
    parser.add_argument("--plugin", default=None, help="marketplace plugin to list the skill under (default: a new plugin with the skill's own name, so people install it by the name they see)")
    args = parser.parse_args()

    name = args.name
    args.plugin = args.plugin or name
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", name) or len(name) > 64:
        sys.exit(f"error: '{name}' must be 1 to 64 characters: lowercase letters, digits and single hyphens")

    target = REPO_ROOT / "skills" / name
    if target.exists():
        sys.exit(f"error: {target.relative_to(REPO_ROOT)} already exists")

    shutil.copytree(TEMPLATE, target)
    skill_md = target / "SKILL.md"
    skill_md.write_text(skill_md.read_text().replace("name: template-skill", f"name: {name}", 1))

    evals_dir = target / "evals"
    evals_dir.mkdir()
    (evals_dir / "evals.json").write_text(json.dumps({"skill_name": name, "evals": []}, indent=2) + "\n")

    data = json.loads(MARKETPLACE.read_text())
    plugin = next((p for p in data["plugins"] if p["name"] == args.plugin), None)
    created = plugin is None
    if created:
        plugin = {
            "name": args.plugin,
            "description": "REPLACE: one plain sentence on what this plugin helps people do.",
            "source": "./",
            "strict": False,
            "skills": [],
        }
        data["plugins"].append(plugin)
    plugin["skills"].append(f"./skills/{name}")
    MARKETPLACE.write_text(json.dumps(data, indent=2) + "\n")

    print(f"Created skills/{name}/ and listed it under plugin '{args.plugin}'.")
    if created:
        print(f"New plugin '{args.plugin}': rewrite its description in .claude-plugin/marketplace.json.")
    print("Next: write SKILL.md, add 3 to 5 evals, add a README table row, then run validate_skill.py --all.")


if __name__ == "__main__":
    main()
