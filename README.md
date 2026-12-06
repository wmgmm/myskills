> **Note:** This repository is our library of skills for Claude, laid out like Anthropic's public skills repository, [anthropics/skills](https://github.com/anthropics/skills/tree/main). For information about the Agent Skills standard, see [agentskills.io](https://agentskills.io).

# Skills Library

This is a library of skills for Claude. Browse the [`skills/`](skills) folder: each subfolder holds one skill, ready to read, install or borrow from.

## What skills are

Skills are folders of instructions, scripts and resources that Claude loads on its own when your request calls for them. A skill teaches Claude to do one job the same way each time, such as writing in your house style, analysing data with your method or running a routine task.

You could explain a job to Claude every time you need it done, or you could hand over the instructions once. A skill is the second option.

For more information, check out:
- [What are skills?](https://support.claude.com/en/articles/12512176-what-are-skills)
- [Using skills in Claude](https://support.claude.com/en/articles/12512180-using-skills-in-claude)
- [How to create custom skills](https://support.claude.com/en/articles/12512198-creating-custom-skills)
- [Equipping agents for the real world with Agent Skills](https://anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)

## About this library

The library holds the skills we build and use ourselves, shared so that anyone can install them, read them and borrow the patterns.

Each skill sits in its own subfolder of `skills/`, with a `SKILL.md` file holding the instructions and metadata Claude uses. Some skills add scripts Claude runs, reference documents Claude reads on demand, and assets used in the output.

```
skills/
├── <skill-name>/
│   ├── SKILL.md        instructions and metadata
│   ├── scripts/        optional: code Claude runs
│   ├── references/     optional: documents Claude reads on demand
│   └── assets/         optional: files used in the output
└── <another-skill>/
    └── SKILL.md
```

## Disclaimer

These skills are provided for demonstration and educational purposes. Test a skill in your own environment before you rely on it for important work.

## What is in the library

| Path | Contents |
|---|---|
| [`skills/`](skills) | The library: one subfolder per skill |
| [`template/`](template) | A starter skill to copy |
| [`spec/`](spec) | Pointer to the Agent Skills specification |
| [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json) | The plugin marketplace listing |

### Skills

| Skill | It helps you | Install with plugin |
|---|---|---|
| [`skill-builder`](skills/skill-builder) | Build a new skill, test it and improve it until it works well | `skill-tools` |

More skills arrive here as we add them.

## Try in Claude Code, Claude.ai and the API

### Claude Code

Skills install as plugins. Pick a plugin name from the table above and install it with one line (Claude Code 2.1.275 or later):

```
/plugin install <plugin-name> --marketplace wmgmm/myskills
```

For example, `/plugin install skill-tools --marketplace wmgmm/myskills`.

After installing, ask for the job in your own words. Claude picks the right skill up from your request.

### Claude.ai and the Claude API

Download a skill's subfolder, zip it and upload it as a custom skill. Anthropic's README carries the current guides: [Try in Claude Code, Claude.ai, and the API](https://github.com/anthropics/skills/tree/main#try-in-claude-code-claudeai-and-the-api).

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
- `description`: what the skill does and when to use it, written so a person browsing the library understands it at a glance.

Start from [`template/`](template). To add a skill to this library, follow the house rules in [`skills/skill-builder/references/repo-conventions.md`](skills/skill-builder/references/repo-conventions.md).

## Licence

Apache License 2.0. Each skill folder holds its own `LICENSE.txt`. Third-party material is credited in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
