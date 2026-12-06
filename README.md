# Skills Library

This is a library of skills for Claude that also work in Gemini and Copilot. Pick a skill from the table, then follow the steps for the AI you use.

## Skills

| Skill | It helps you | All chatbots | Copilot Agent |
|---|---|---|---|
| [`roleplay-difficultconvo`](skills/roleplay-difficultconvo) | Practise a difficult conversation with Mrs. Grudge, a neighbour who is cross about your cats | [✓ Get file](skills-for-any-chatbot/roleplay-difficultconvo-SKILL.md) | [✓ Get zip](https://github.com/wmgmm/myskills/releases/latest/download/roleplay-difficultconvo.zip) |
| [`skill-builder`](skills/skill-builder) | Build a new skill, test it and improve it until it works well | | |

## Use a skill

| You use | Do this |
|---|---|
| Copilot, Gemini or another chatbot | [Attach the skill file to a chat](#any-chatbot) |
| Claude on the web | [Add this library under Plugins](#claude-on-the-web) |
| Claude Code | [Run one install command](#claude-code) |
| Copilot Agent | [Add the zip to an agent](#copilot-agent) |

### Any chatbot

1. In the Skills table, click **✓ Get file** beside the skill. On the page that opens, click the download arrow at the top right. The file saves to your Downloads folder.
2. Open Copilot or Gemini and start a new chat.
3. Click **+** beside the message box and attach the file.
4. Send: `Use the attached skill`

The skill starts straight away. To finish, close the chat.

### Claude on the web

1. In the sidebar, click **Plugins**.
2. Click **Add**, then **Add marketplace**, then **Add from a repository**.
3. Type `wmgmm/myskills`, select it and click **Sync**.
4. Under **From your marketplaces**, click the **+** beside the plugin you want, for example `roleplay`.
5. Start a new chat, type `/` and pick the skill, for example `roleplay-difficultconvo`.

If Claude says the skill is not installed, refresh the page and start another new chat.

### Claude Code

1. Run the command below. The plugins are `roleplay` and `skill-tools`:

   ```
   /plugin install roleplay --marketplace wmgmm/myskills
   ```

2. The first time, press `y` when asked "Add marketplace?".
3. Ask for the job in your own words.

### Copilot Agent

1. In the Skills table, click **✓ Get zip** beside the skill. The zip saves to your Downloads folder.
2. Create a new agent.
3. Under **Skills**, click **Add** and choose the zip.
4. In **Instructions**, type `use the attached skill`.
5. Save, then chat with the agent.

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

The skills follow the Agent Skills standard, described at [agentskills.io](https://agentskills.io).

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
