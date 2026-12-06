> **Note:** This repository is our library of skills for Claude, Gemini and Copilot. For information about the Agent Skills standard, see [agentskills.io](https://agentskills.io).

# Skills Library

This is a library of skills for Claude that also work in Gemini and Copilot. Browse the [`skills/`](skills) folder: each subfolder holds one skill, ready to read, install or borrow from.

## Skills

| Skill | It helps you | Download | Claude plugin |
|---|---|---|---|
| [`roleplay-difficultconvo`](skills/roleplay-difficultconvo) | Practise a difficult conversation with Mrs. Grudge, a neighbour who is cross about your cats | [Skill file](https://github.com/wmgmm/myskills/releases/latest/download/roleplay-difficultconvo-SKILL.md) · [Zip](https://github.com/wmgmm/myskills/releases/latest/download/roleplay-difficultconvo.zip) | `roleplay` |
| [`skill-builder`](skills/skill-builder) | Build a new skill, test it and improve it until it works well | Needs Claude Code | `skill-tools` |

## Use a skill

| You use | Do this |
|---|---|
| Gemini or Copilot | [Attach the skill file to a chat](#gemini-or-copilot) |
| Copilot Agent | [Add the zip to an agent](#copilot-agent) |
| Claude on the web | [Add this library under Plugins](#claude-on-the-web) |
| Claude Code | [Run one install command](#claude-code) |

### Gemini or Copilot

1. Download the skill file from the table above, or from [`skills-for-any-chatbot/`](skills-for-any-chatbot).
2. Start a temporary chat.
3. Attach the file with the **+** button. Use the skill file, not the zip.
4. Send: `Use the attached skill for the following conversation`

### Copilot Agent

1. Download the zip.
2. Create a new agent.
3. Under **Skills**, click **Add** and choose the zip.
4. In **Instructions**, type `use the attached skill`.
5. Save, then chat with the agent.

### Claude on the web

1. In the sidebar, click **Plugins**.
2. Click **Add**, then **Add marketplace**, then **Add from a repository**.
3. Type `wmgmm/myskills`, select it and click **Sync**.
4. Under **From your marketplaces**, click the **+** beside a plugin.
5. Start a new chat, type `/` and pick the skill.

If Claude says the skill is not installed, refresh the page and start another new chat.

### Claude Code

1. Run the command below, with any plugin name from the Skills table:

   ```
   /plugin install roleplay --marketplace wmgmm/myskills
   ```

2. The first time, press `y` when asked "Add marketplace?".
3. Ask for the job in your own words.

## What skills are

Skills are folders of instructions, scripts and resources that an AI loads on its own when your request calls for them. A skill teaches the AI to do one job the same way each time, such as writing in your house style, analysing data with your method or running a routine task.

You could explain a job to an AI every time you need it done, or you could hand over the instructions once. A skill is the second option.

For more information, check out:
- [What are skills?](https://support.claude.com/en/articles/12512176-what-are-skills)
- [Using skills in Claude](https://support.claude.com/en/articles/12512180-using-skills-in-claude)
- [How to create custom skills](https://support.claude.com/en/articles/12512198-creating-custom-skills)
- [Equipping agents for the real world with Agent Skills](https://anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)

## About this library

The library holds the skills we build and use ourselves, shared so that anyone can install them, read them and borrow the patterns.

Each skill sits in its own subfolder of `skills/`, with a `SKILL.md` file holding the instructions and metadata the AI uses. Some skills add scripts the AI runs, reference documents the AI reads on demand, and assets used in the output.

```
skills/
├── <skill-name>/
│   ├── SKILL.md        instructions and metadata
│   ├── scripts/        optional: code the AI runs
│   ├── references/     optional: documents the AI reads on demand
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
| [`skills-for-any-chatbot/`](skills-for-any-chatbot) | Copies of the skills that work as a single file, ready to download |
| [`template/`](template) | A starter skill to copy |
| [`spec/`](spec) | Pointer to the Agent Skills specification |
| [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json) | The plugin marketplace listing |

## Licence

Apache License 2.0. Each skill folder holds its own `LICENSE.txt`. Third-party material is credited in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
