# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

Our own Claude skills, laid out like [anthropics/skills](https://github.com/anthropics/skills/tree/main) and published as the plugin marketplace `myskills`. People install with `/plugin marketplace add wmgmm/myskills`.

- `skills/<name>/`: one folder per skill (`SKILL.md`, `LICENSE.txt`, `evals/`, optional `scripts/`, `references/`, `assets/`).
- `template/`: the starter that `new_skill.py` copies.
- `.claude-plugin/marketplace.json`: plugins and the skills each one contains.
- `docs/PRD.md`: the plan for this repo.

## Creating or improving a skill

Invoke the `skill-builder` skill (`skills/skill-builder`, linked into `.claude/skills/`). Its `references/repo-conventions.md` carries the rules: friendly two-sentence descriptions, Apache 2.0 `LICENSE.txt` per skill, evals, a README table row.

```bash
python skills/skill-builder/scripts/new_skill.py <name> --plugin <plugin>
python skills/skill-builder/scripts/validate_skill.py --all   # needs PyYAML; CI runs the same check
```

## Style

UK English. No em dashes in our own copy. Text copied from an upstream source keeps its wording.

## Git

Commit as `wmgmm` with no co-author trailers. Push only when Matt asks.
