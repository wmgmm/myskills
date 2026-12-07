# Conventions for the wmgmm/myskills repository

House rules for every Claude skill under `skills/`. `scripts/validate_skill.py` enforces the ones marked (checked).

## What this repo holds

Claude skills for Claude Code, Claude.ai and the API, one folder per skill under `skills/`, published through the plugin marketplace in `.claude-plugin/marketplace.json`. The layout follows https://github.com/anthropics/skills. Skills here may run scripts and read files.

## Folder layout

```
skills/<name>/
├── SKILL.md          required (checked)
├── LICENSE.txt       required, Apache 2.0 (checked)
├── evals/evals.json  required, 3 to 5 realistic prompts (checked)
├── scripts/          optional: code Claude runs
├── references/       optional: longer documents Claude reads on demand
└── assets/           optional: files used in output
```

- `name` in the frontmatter equals the folder name: lowercase letters, digits and hyphens (checked).
- `SKILL.md` stays under 500 lines. Move detail into `references/` (checked).
- Every `scripts/`, `references/`, `assets/` or `agents/` path named in `SKILL.md` exists (checked).
- The skill appears in a plugin's `skills` array in `.claude-plugin/marketplace.json` (checked).
- Scripts run on Ubuntu with Python 3 or Bash. Declare any dependency at the top of `SKILL.md`.
- No secrets, credentials or personal data in any file.

## Descriptions people enjoy reading

Three texts describe each skill. Write all three.

| Text | Reader | Style |
|---|---|---|
| Plugin `description` in `marketplace.json` | A person browsing the marketplace | One plain sentence on the benefit. No jargon, no file formats, no trigger lists |
| Row in the README table "Skills" | A person browsing GitHub | One plain sentence plus one example request in quotes |
| `description` in `SKILL.md` | Claude first, people second | Sentence one: the benefit in plain language. Sentence two starts "Use this when you ask to" and lists everyday requests (checked) |

Example of a `SKILL.md` description:

> Turns meeting notes into a tidy action list with owners and dates. Use this when you ask to summarise a meeting, pull out actions or write up minutes.

Reasons for this shape: Claude sees the `name` and `description` of each installed skill and nothing else until it chooses one, so the description works as a classifier prompt. Trigger phrases written the way a person types match real requests better than keyword lists. Keep the description under 1,024 characters (checked) and free of angle brackets (checked).

## A skill's own README

A skill that has a `README.md` for people gives the install steps before anything else it asks of them, in this order:

1. **From the marketplace (recommended):** the command `/plugin install <name> --marketplace wmgmm/myskills` in its own code block, then "Press `y` when Claude Code asks to add the marketplace", then "Ask for ..." pointing at the examples.
2. **By hand:** for someone who has the folder as a download or a zip. Move it into `~/.claude/skills/`.

"Ask for ..." examples start from what the reader has (a document, some text, a web page, a folder, only a topic), not from what we happened to test. Follow them with a short list of ideas for what to make.

## Language and style

UK English. No em dashes in our own copy. Text copied from an upstream source keeps its original wording.

## Licence

Every skill folder carries `LICENSE.txt` with the Apache License 2.0. `new_skill.py` copies it from `template/`. A skill adapted from someone else's work keeps the original licence and copyright line, gains a `NOTICE.md` listing the changes, and gets an entry in `THIRD_PARTY_NOTICES.md` at the repo root.

## Workflow in this repo

1. `python skills/skill-builder/scripts/new_skill.py <name>` scaffolds the folder and registers it in the marketplace as a plugin with the same name as the skill, so the name people read in the README is the name they type to install.
2. Write `SKILL.md` and `evals/evals.json`, then run the eval loop described in `SKILL.md`. Keep eval workspaces (`<name>-workspace/`) out of git; `.gitignore` covers them.
3. Add a row to the "Skills" table in the root `README.md` and write the plugin description.
4. `python skills/skill-builder/scripts/sync_chatbot_skills.py` copies each skill that works as a single file into `skills-for-any-chatbot/`. Add its row to the table in that folder's `README.md`.
5. `python skills/skill-builder/scripts/validate_skill.py --all` must print no errors (needs PyYAML). It fails when a copy is missing or out of date (checked).

Keep the top level of the repo matching the template, https://github.com/anthropics/skills: `.claude-plugin/`, `skills/`, `spec/`, `template/`, `.gitignore`, `README.md` and `THIRD_PARTY_NOTICES.md`. The one addition is `skills-for-any-chatbot/`, the download folder for people who use Gemini, Copilot or another chatbot. Add nothing else there.

## Git

- Check `git config user.name` and `git config user.email` before the first commit. The author is `wmgmm`.
- Add no co-author trailers.
- Push only when Matt asks.
