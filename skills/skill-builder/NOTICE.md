# Notice

`skill-builder` is a modified copy of the `skill-creator` skill from
https://github.com/anthropics/skills (commit c82f95bc9d46711013adb11f692bcd915f559ce0),
Copyright 2026 Anthropic, PBC, licensed under the Apache License 2.0. See `LICENSE.txt`.

Changes made for the wmgmm/myskills repository:

- Renamed the skill from `skill-creator` to `skill-builder` and rewrote its description.
- Added the "Working in this repository" section to `SKILL.md`.
- Added `references/repo-conventions.md`, `scripts/new_skill.py`, `scripts/validate_skill.py` and `evals/evals.json`.
- Updated references to the skill's name in `references/schemas.md`, `scripts/aggregate_benchmark.py` and `scripts/utils.py`.
- Aligned the workspace layout in `SKILL.md` with what the scripts read (`eval-<ID>-<name>/<config>/run-1/outputs/`), set the test prompt count to 3 to 5, and added a line on testing multi-turn skills.
- `eval-viewer/generate_review.py` also looks for `eval_metadata.json` two folders above a run, and `scripts/aggregate_benchmark.py` reports the real number of runs.
- Added `scripts/sync_chatbot_skills.py`, which copies single-file skills into `skills-for-any-chatbot/`; `scripts/validate_skill.py --all` fails when a copy is stale.
