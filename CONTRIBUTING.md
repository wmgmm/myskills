# Adding a skill to the library

Every skill lives in its own subfolder of `skills/`. The `skill-builder` skill does the heavy lifting: open this repo in Claude Code and ask it to create or improve a skill. It scaffolds from `template/`, writes test prompts, compares results with and without the skill, and runs the validator.

To work by hand:

```bash
python skills/skill-builder/scripts/new_skill.py <name> --plugin <plugin>
python skills/skill-builder/scripts/validate_skill.py --all   # needs PyYAML
```

Then:

1. Write `SKILL.md` and three to five test prompts in `evals/evals.json`.
2. Add a row to the "Skills" table in `README.md`.
3. Write a plain one-sentence plugin description in `.claude-plugin/marketplace.json`.
4. Run the validator. CI runs the same check on every pull request.

House rules sit in [`skills/skill-builder/references/repo-conventions.md`](skills/skill-builder/references/repo-conventions.md). The plan for the repo sits in [`docs/PRD.md`](docs/PRD.md).
