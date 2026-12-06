# PRD: Our Claude Skills Repository (wmgmm/myskills)

| | |
|---|---|
| **Status** | v0.4: phases 1 to 3 built locally for `wmgmm/myskills`; waiting for the repository to exist before the first push |
| **Date** | 6 December 2026 |
| **Template** | https://github.com/anthropics/skills/tree/main |
| **Standard** | https://agentskills.io (Agent Skills specification) |

## 1. Summary

We build a dedicated repository, `wmgmm/myskills`, that holds our own Claude skills. It starts blank, so no workshop website or other project feels any effect. Each skill lives in one folder and contains a `SKILL.md` file, plus optional code and assets. The repository copies the layout of Anthropic's public skills repository and reuses much of its README text, adapted to our context.

The first skill in the repository is `skill-builder`. Claude uses it to create, test and refine every later skill, so the repository can grow itself.

## 2. Reference: the template website

Source: https://github.com/anthropics/skills/tree/main

Layout of the template at the time of writing:

| Path | Purpose | We adopt it? |
|---|---|---|
| `README.md` | Explains skills, repository contents, disclaimer, install steps, basic skill authoring | Yes, adapted text |
| `skills/` | One folder per skill, each with `SKILL.md` | Yes |
| `template/SKILL.md` | Minimal starter skill: `name`, `description`, instruction heading | Yes |
| `spec/` | Pointer to the Agent Skills specification | Yes, as a link to agentskills.io |
| `.claude-plugin/marketplace.json` | Registers the repo as a Claude Code plugin marketplace and groups skills into plugins | Yes |
| `THIRD_PARTY_NOTICES.md` | Licence notices for bundled third-party material | Yes, once we bundle any |
| `.gitignore` | Standard ignores | Yes |

README sections in the template, which ours will mirror: Skills, About This Repository, Disclaimer, Skill Sets, Try in Claude Code / Claude.ai / the API, Creating a Basic Skill, Partner Skills.

The template's own authoring skill sits at https://github.com/anthropics/skills/tree/main/skills/skill-creator and contains `SKILL.md`, `agents/`, `assets/`, `eval-viewer/`, `references/`, `scripts/` and `LICENSE.txt` (Apache 2.0). Our `skill-builder` takes its workflow from that skill.

## 3. Goals

1. One repository holds all our skills, with code and assets versioned beside the instructions.
2. Anyone installs our skills from our Claude Code plugin marketplace with two commands. The repository is public so the marketplace works for people outside the team.
3. Claude builds and refines new skills in this repository by following `skill-builder`.
4. Every skill passes the same structure checks before merge.

## 4. Out of scope for v1

- Listing our skills in third-party marketplaces or directories. Our own marketplace is in scope (R4).
- Automated upload to Claude.ai or the Claude API. Authors upload by hand in v1.
- A hosted eval dashboard. Evals run on the author's machine.

## 5. Users

| User | Need |
|---|---|
| Skill author (us) | Start a new skill from a template, test it, refine it |
| Claude | Clear instructions and scripts for building skills in this repository's conventions |
| Team member or member of the public | Browse the marketplace, read a plain-language description, install and use a skill with no knowledge of the internals |

## 6. Target repository structure

```
.
├── README.md                      # mirrors the template README
├── CLAUDE.md                      # guidance for Claude Code in this repo
├── LICENSE                        # Apache 2.0
├── THIRD_PARTY_NOTICES.md
├── docs/PRD.md                    # this document
├── .claude-plugin/
│   └── marketplace.json           # marketplace myskills, plugin skill-tools
├── .claude/skills/
│   └── skill-builder -> ../../skills/skill-builder
├── .github/workflows/
│   └── validate-skills.yml        # runs the validator
├── spec/agent-skills-spec.md      # link to agentskills.io
├── template/
│   ├── SKILL.md                   # starter skill
│   └── LICENSE.txt                # Apache 2.0
└── skills/
    └── skill-builder/             # first skill, forked from skill-creator
        ├── SKILL.md
        ├── LICENSE.txt, NOTICE.md
        ├── references/            # repo-conventions.md, schemas.md
        ├── scripts/               # new_skill.py, validate_skill.py, upstream eval scripts
        ├── agents/                # grader, comparator, analyzer prompts
        ├── assets/, eval-viewer/  # review pages for eval results
        └── evals/evals.json
```

Anatomy of every skill folder:

| Item | Required | Rule |
|---|---|---|
| `SKILL.md` | Yes | YAML frontmatter with `name` and `description`, then Markdown instructions |
| `name` | Yes | Lowercase, hyphens, matches the folder name |
| `description` | Yes | States the task the skill performs and the situations that should trigger it |
| `scripts/` | No | Executable code Claude runs |
| `references/` | No | Longer documents Claude reads on demand |
| `assets/` | No | Files used in output: templates, images, fonts |
| `evals/evals.json` | Yes for our skills | Test prompts with expected outcomes |

## 7. Requirements

### R1. Repository scaffold
Create the structure in section 6 in the blank repository `wmgmm/myskills`.

### R2. README
Mirror the template's section order. Reuse its explanatory text on skills, the disclaimer and the basic authoring guide, reworded to name our repository and our marketplace. Credit the source with a link to https://github.com/anthropics/skills. Add a table listing each skill with a one-line purpose.

### R3. Template skill
`template/SKILL.md` contains frontmatter with a placeholder `name` and `description`, plus a heading for instructions. It matches the template repository's starter file.

### R4. Marketplace manifest
`.claude-plugin/marketplace.json` declares one public marketplace and one plugin to begin with. Install flow for anyone:

```
/plugin marketplace add wmgmm/myskills
/plugin install skill-tools@myskills
```

Each new skill adds its path to a plugin's `skills` array.

The README carries the same two commands under a heading "Install from the marketplace", plus a table of plugins with a friendly description of each. The marketplace `owner` field names `wmgmm`.

### R5. `skill-builder` skill
See section 8.

### R6. Validation
A script, `skills/skill-builder/scripts/validate_skill.py`, checks any skill folder:

- `SKILL.md` exists and its frontmatter parses.
- `name` is lowercase with hyphens and equals the folder name.
- `description` exists and stays under 1,024 characters.
- `SKILL.md` body stays under 500 lines, with longer material moved to `references/`.
- Every file path mentioned in `SKILL.md` exists.
- `marketplace.json` lists the skill.
- `LICENSE.txt` exists.
- The description contains "Use this when" (R7).

A GitHub Actions workflow runs the validator on every pull request.

### R7. User-friendly descriptions
People read descriptions in two places, and Claude reads one of them too.

| Text | Reader | Style |
|---|---|---|
| Plugin `description` in `marketplace.json` | A person browsing the marketplace | One plain sentence on the benefit. No jargon, no file formats, no trigger lists |
| README skill table | A person browsing GitHub | One plain sentence, plus one example request in quotes |
| Skill `description` in `SKILL.md` | Claude first, people second | Sentence one: the benefit in plain language. Sentence two: "Use this when you ask to ..." with everyday phrasings |

Example skill description: "Turns meeting notes into a tidy action list with owners and dates. Use this when you ask to summarise a meeting, pull out actions or write up minutes."

The second sentence keeps the trigger phrases Claude needs, written as requests a person would type. `skill-builder` drafts all three texts and step 7 of its workflow tests the skill description for both triggering accuracy and readability.

### R8. Commit identity
Every commit carries `wmgmm` as author and committer, using the identity on the repository's existing commits. Commits carry no co-author trailers. `skill-builder` instructs Claude to check `git config user.name` and `user.email` before its first commit.

### R9. Conventions
- UK English in all skill text.
- One skill per folder, one purpose per skill.
- Scripts run on Ubuntu with Python 3 and Bash, with no undeclared dependencies.
- No secrets, credentials or personal data in any skill.

## 8. The `skill-builder` skill

### Purpose
Guide Claude through creating a new skill in this repository, or improving one that exists, and prove with evals that the skill helps.

### Name
`skill-builder`. Anthropic ships a skill called `skill-creator`. Two installed skills with near-identical descriptions compete for the same requests, so ours carries a distinct name and a description scoped to this repository.

### Workflow the skill instructs

1. **Capture intent.** Ask the author for the task, the trigger situations, the expected output and two or three example requests.
2. **Scaffold.** Run `scripts/new_skill.py <name> --plugin <plugin>` to copy `template/` into `skills/<name>/` and register the skill in `marketplace.json`.
3. **Write `SKILL.md`.** Follow `references/writing-guide.md`: explain the reasoning behind each instruction, keep the body short, move detail into `references/`, put repeatable steps into `scripts/`.
4. **Write evals.** Save three to five realistic test prompts with expected outcomes in `evals/evals.json`.
5. **Run evals.** For each prompt, run one subagent with the skill and one baseline without it. Grade both with `agents/grader.md`.
6. **Review and refine.** Show the author the paired results. Revise the skill from their feedback. Repeat steps 5 and 6 until the skill beats the baseline on every prompt.
7. **Tune the description.** Test the description against a set of should-trigger and should-not-trigger queries and revise it.
8. **Validate and commit.** Run `scripts/validate_skill.py`, update the README skill table and the marketplace description, commit as `wmgmm` (R8).

### Contents

| File | Role |
|---|---|
| `SKILL.md` | Upstream `skill-creator` workflow plus a "Working in this repository" section |
| `references/repo-conventions.md` | R7, R8 and R9 rules and the repo workflow |
| `references/schemas.md` | JSON shape of `evals.json`, grading and benchmark output (upstream) |
| `scripts/new_skill.py` | Scaffold from `template/` and register in the marketplace (ours) |
| `scripts/validate_skill.py` | Structure checks from R6 (ours, builds on upstream `quick_validate.py`) |
| `scripts/package_skill.py` | Zip a skill into a `.skill` file for upload to Claude.ai (upstream) |
| `scripts/run_eval.py`, `run_loop.py`, `improve_description.py`, `aggregate_benchmark.py`, `generate_report.py` | Eval and description-tuning tooling (upstream) |
| `agents/grader.md`, `comparator.md`, `analyzer.md` | Prompts for grading and comparison subagents (upstream) |
| `eval-viewer/`, `assets/` | Browser review of eval results (upstream) |
| `evals/evals.json` | Three evals for `skill-builder` itself (ours) |
| `LICENSE.txt`, `NOTICE.md` | Apache 2.0 text and the list of our changes |

### LLM background that shapes this design

Skills rely on **progressive disclosure**, which protects the model's context window:

1. At session start Claude sees the `name` and `description` of each installed skill, roughly 100 tokens per skill.
2. Claude loads the `SKILL.md` body after it judges the description relevant to the request.
3. Claude reads `references/` files and runs `scripts/` at the point the instructions call for them.

Two consequences follow. The description does the work of a classifier prompt: Claude decides from that text alone to load the skill or pass over it, so step 7 of the workflow tests it like any other classifier, against positive and negative examples. A short `SKILL.md` body also costs fewer tokens on every use and leaves more context for the task, hence the 500-line limit in R6.

## 9. Delivery phases

| Phase | Deliverable | Done when |
|---|---|---|
| 1 | Scaffold, README, template, marketplace manifest, licence | `/plugin marketplace add` succeeds against the repo |
| 2 | `skill-builder` with scripts, references and its own evals | Claude creates a toy skill end to end by following it |
| 3 | Validator in CI | A pull request with a broken skill fails the check |
| 4 | First real skill, built with `skill-builder` | Skill beats its baseline on all evals and a team member installs it |

## 10. Acceptance criteria

- Repository layout matches section 6.
- README links to https://github.com/anthropics/skills and mirrors its section order.
- `validate_skill.py` passes on `skill-builder` and on `template/`.
- A person with no access rights to our account adds the marketplace and installs the plugin.
- Every plugin and skill description meets R7.
- `git log` shows `wmgmm` as author of every new commit.
- A fresh Claude Code session installs the plugin and triggers `skill-builder` from the prompt "create a new skill for this repo".
- The first real skill arrives through the `skill-builder` workflow with no manual scaffolding.

## 11. Risks

| Risk | Mitigation |
|---|---|
| Template repository changes structure | Record the commit we copied from in the README; review each quarter |
| Our skill and Anthropic's `skill-creator` both trigger | Distinct name, repo-scoped description, trigger evals in step 7 |
| Reused README text lacks a clear licence (the template has no top-level licence file; individual skills carry Apache 2.0) | Reword in our own voice, credit the source, keep any copied Apache 2.0 files with their `LICENSE.txt` and a notice entry |
| Skills grow long and waste context | 500-line limit enforced by the validator |

## 12. Decisions

| Question | Decision |
|---|---|
| Repository home | New blank repository `wmgmm/myskills`. `wmgmm/skills` hosts a workshop website and stays untouched |
| Visibility | Public, so anyone installs from the marketplace |
| Licence | Apache 2.0, top-level `LICENSE` plus one `LICENSE.txt` per skill folder |
| Fork or fresh build | Fork Anthropic's `skill-creator` at commit `c82f95b` and adapt it |
| Commit identity | `wmgmm`, no co-author trailers |

## 13. Open questions

1. **First real skill.** Matt will name the skill for phase 4.
2. **Copyright holder.** `LICENSE` and `template/LICENSE.txt` name `wmgmm`. Change the line to name the AI Community or Cardiff University, if preferred.
