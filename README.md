> **Note:** This repository contains our own skills for Claude, laid out like Anthropic's public skills repository, [anthropics/skills](https://github.com/anthropics/skills/tree/main). For information about the Agent Skills standard, see [agentskills.io](https://agentskills.io).

# Skills

Skills are folders of instructions, scripts and resources that Claude loads on its own when your request calls for them. A skill teaches Claude to do one job the same way each time, such as writing in your house style, analysing data with your method or running a routine task.

Browse the [`skills/`](skills) folder above to see each one, or jump to [the list](#skills-in-this-repo).

For more information, check out:
- [What are skills?](https://support.claude.com/en/articles/12512176-what-are-skills)
- [Using skills in Claude](https://support.claude.com/en/articles/12512180-using-skills-in-claude)
- [How to create custom skills](https://support.claude.com/en/articles/12512198-creating-custom-skills)
- [Equipping agents for the real world with Agent Skills](https://anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)

## About this repository

This repository holds the skills we build and use ourselves, shared so that anyone can install them, read them and borrow the patterns.

Each skill sits in its own folder under `skills/` with a `SKILL.md` file holding the instructions and metadata Claude uses. Some skills add scripts Claude runs, reference documents Claude reads on demand, and assets used in the output.

## Disclaimer

These skills are provided for demonstration and educational purposes. Test a skill in your own environment before you rely on it for important work.

## Skill sets

| Path | Contents |
|---|---|
| [`skills/`](skills) | One folder per skill |
| [`template/`](template) | A starter skill to copy |
| [`spec/`](spec) | Pointer to the Agent Skills specification |
| [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json) | The plugin marketplace listing |

### Plugins

| Plugin | In plain words |
|---|---|
| `skill-tools` | Build your own Claude skills, test them on real requests and improve them until they work well. |

### Skills in this repo

| Skill | Plugin | It helps you | Try asking |
|---|---|---|---|
| [`skill-builder`](skills/skill-builder) | `skill-tools` | Build a new skill, test it and improve it until it works well | "Turn my weekly project update into a skill" |

## Try in Claude Code, Claude.ai and the API

### Claude Code

Add this repository as a marketplace, then install a plugin:

```
/plugin marketplace add wmgmm/myskills
/plugin install skill-tools@myskills
```

On Claude Code 2.1.275 or later, one line does both:

```
/plugin install skill-tools --marketplace wmgmm/myskills
```

After installing, ask for the job in your own words, for example "help me turn my weekly update into a skill". Claude picks the skill up from your request.

### Claude.ai and the Claude API

Package a skill folder with `python -m scripts.package_skill <path-to-skill>` (run from `skills/skill-builder`) and upload the resulting `.skill` file as a custom skill. Anthropic's README carries the current guides: [Try in Claude Code, Claude.ai, and the API](https://github.com/anthropics/skills/tree/main#try-in-claude-code-claudeai-and-the-api).

## Creating a basic skill

A skill needs one folder and one file. `SKILL.md` opens with two frontmatter fields, then the instructions Claude follows:

```
---
name: my-skill-name
description: One plain sentence on what the skill does for you. Use this when you ask to ...
---

# My Skill Name

Instructions, examples and guidelines go here.
```

- `name`: a unique identifier, lowercase with hyphens, matching the folder name.
- `description`: what the skill does and when to use it, written so a person browsing the marketplace understands it at a glance.

In this repo, let `skill-builder` do the work. Open the repo in Claude Code and ask it to create a skill. It scaffolds from `template/`, writes test prompts, compares results with and without the skill, and runs the validator:

```bash
python skills/skill-builder/scripts/new_skill.py <name> --plugin <plugin>
python skills/skill-builder/scripts/validate_skill.py --all
```

House rules sit in [`skills/skill-builder/references/repo-conventions.md`](skills/skill-builder/references/repo-conventions.md). The plan for this repo sits in [`docs/PRD.md`](docs/PRD.md).

## Licence

Apache License 2.0. See [`LICENSE`](LICENSE); each skill folder also holds its own `LICENSE.txt`. `skill-builder` derives from Anthropic's `skill-creator`; see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
