---
name: multi-style-explainer-video
description: Make a short, witty, fast-moving animated explainer video (about 30 seconds to 3 minutes) from a topic or from source material (slide deck, PDF, Word document, notes, web page), where every concept is shown in a radically different visual style (8-bit game, film noir, recipe card, weather map, and so on), with an AI voiceover and captions. The video is built from HTML and code, then rendered to MP4. Use this when you ask to make an explainer video, an animated video about a topic, a video version of a deck or document, a "video with different visual styles", a short pitch or training video, or another video in this format, even if you do not name the skill. Self-contained - needs no other video skill.
---

# Multi-style explainer video

One idea per scene, and every scene in its own visual world. The constant change of style is
the point: it keeps a non-specialist audience alert and makes each idea easy to remember. A
single voice, one caption style and a small shared palette keep it feeling like one film.

The prompt this format grew from:

> create a video explaining the key concepts shown in the slide deck [...] where every
> explanation has a radically different video style, make this [...] clever & fast moving

**The user decides; you do the work between decisions.** There are four gates where the user
approves something. Before every gate a fresh-eyes subagent reviews the work, so the user only
ever sees reviewed work. Act on the review, then show the user the work itself with a line or
two on what the review changed, not the reviewer's full report. Between gates, run without
asking.

Fixed defaults unless the user says otherwise: UK English, no em dashes or en dashes anywhere,
captions on, output stays on the local machine (give the user file paths, publish nothing).

Throughout, `S` means this skill's folder: the folder that holds this file (Claude Code states it as the
skill's base directory when the skill loads). Scripts are run as `python3 S/scripts/<name>.py`
from inside the video project folder, except `preflight.py` and `new_project.py`, which run
from anywhere because the project does not exist yet.

## Step 0: Preflight

Run `python3 S/scripts/preflight.py` (add `--sources` if the user gave a pptx or docx). It
installs the render engine once, from a lockfile shipped in this skill, and tests the voice and
speech check. If it prints `NOT READY`, show the user each failing line with its `fix:` command
and stop. Do not work around a failed check. Commands that need administrator rights are for the
user to run.

## Step 1: Intake

The user gives a topic, source material, or both. They may only point at a folder ("make a video
from what is in here"): that is enough to start.

1. Look at what you were given (list the folder, read any short note in it) so you can name the
   video. Create the project: `python3 S/scripts/new_project.py <folder>/<short-name>-video "<Title>"`,
   then work inside it. Put the user's request, word for word, under Intent in `BRIEF.md`.
2. For each source file or folder: `python3 S/scripts/extract_source.py <file or folder>`. A
   folder is read with its subfolders, and `source/INDEX.md` lists what was read and what was
   skipped as unreadable. Tell the user about anything skipped. Never write into the user's
   folder: the project goes beside it or wherever they say. If the folder holds more than the
   video can cover, or files on unrelated subjects, say in two lines what you found and which
   you propose to use, then carry on. A note or brief found in the folder counts as the user's
   instructions for audience, length and tone. Then **read every page
   image**, not only the extracted text. The meaning of a slide is often in a cartoon or diagram.
   Read `notes.txt` too if the script reports speaker notes. If small print is unreadable,
   rerun with `--dpi 150`.
3. Topic only, no source: say what you know and what you would need to check. Any fact that will
   be stated in the video must be traceable: to the user's source, or to a web page you actually
   read. Save what you rely on into `source/notes.md` (the passage and its address), because the
   reviewers check the script against the files in `source/`. A fetch tool often returns a
   summary or a cut-off quote: when exact wording matters, save the page itself with
   `python3 S/scripts/extract_source.py <web address>` and read its text. Never invent a
   statistic, a quote or a case.
4. News, anything happening now, a "top N" list, or real named people: read
   `references/current-events.md` first. It covers what the rest of this file does not: using
   nothing from memory, the rule behind a ranking, dates, attribution, and stories that must be
   told straight, not wittily.

## Step 2: Interview (offer once; the user may skip)

Ask: "Shall I ask a few quick questions first, or go straight to a storyboard?" If they
choose questions, ask them in one batch, and leave out any the request has already answered:

- Who is it for, and where will they watch it?
- Roughly how long? (A guide, not a limit. Shorter and faster usually wins.)
- What is the one thing a viewer should remember?
- Tone: how witty? Any twist or running joke? (Default: witty, no twist.)
- Brand colours: is there a website or brand document to take them from? (Preferred.) Or name a
  background and two accent colours. Any colours to avoid?
- Anything that must be included, or must not be?

If they skip, choose sensible answers yourself and state them in one short list with the
storyboard. Record all answers in `BRIEF.md` and in `video.json`: `audience`, `message`,
`length_s`, `twist`, and `palette`:

- `ground` is the background of the open and close; `ink` is the main text colour on it (near
  white on a dark ground, near black on a light one); `accent` and `accent2` are the user's two
  accent colours. If one of their accents is white or black, use it as `ink` and pick a second
  accent that suits the brand.
- `danger` marks an error or warning inside a scene. If the user wants a colour avoided, do not
  leave `danger` as that colour.
- `banned` is a list of hex values (`"#CC785C"`) that must not appear anywhere in a scene. It
  matches exact values only, so also name the colour to avoid in each scene's world text.

**Where brand colours come from, in order of preference:**

1. A brand source the user points to: a website, a brand guide or a branded document. Run
   `python3 S/scripts/brand_colours.py <web address or file>` for a website, a stylesheet or a text
   brand guide; it lists the colours the source uses and any it names itself. For a PDF, deck or
   logo, run `extract_source.py` and read the colours from the page images. Use a source the user
   gave for content as the brand source only if they say it carries their brand.
2. Colours the user states, as names or hex codes.
3. Neither: keep the defaults already in `video.json` (charcoal ground, blue and gold accents).

Colours taken from a source are candidates, not a decision: a much-used colour can belong to a
cookie banner or a widget, and a colour read from a picture is an estimate. At gate 1, show the
four hex codes you chose (ground, ink, two accents) and where each came from, and ask the user
to confirm or correct them. Record the source in `BRIEF.md`.

Brand colours bookend the film (open, close, captions); the scenes in between each use their
own world's colours. Tell the user this at gate 1, because some expect their colours throughout.

## Step 3: Storyboard (gate 1)

Pick the concepts: the core ideas only, in the order that teaches best, not the order of the
source. Add a short open and a close. Open on the strongest hook, in a world of its own, not on
a title card.

Size it to the length asked for. The voice runs at roughly 2.5 words a second including pauses,
and a scene needs about 6 to 10 seconds to land (over about 12, split it or cut words):

| Length | Scenes (including open and close) | Script |
|---|---|---|
| 30 s | 4 | about 70 words |
| 45 s | 5 or 6 | about 105 words |
| 60 s | 6 or 7 | about 150 words |
| 2 min | 10 to 12 | about 300 words |

The film also ends on about 2.5 seconds of held closing card; count that in. If the source has
more ideas than fit, choose, and tell the user what was left out. If two sources disagree (two
versions of a slide), use the newer or fuller one and say which.

Give every scene its own **visual world**. Read `references/visual-worlds.md` first. A world
changes the medium, the genre, the craft or the decade; a colour swap is not a new world, and
neither is a new place drawn in the same style, nor a row of scenes that are all lettering on
a surface (at most half the scenes may be mainly text). So give every scene a **treatment** as well
(how the picture is made: pixel art, chalk, cut paper, blueprint line, newsprint, stitches) and
let no treatment repeat. Five places all drawn as tidy flat cartoons is the commonest way this
format fails. The world should carry the concept's meaning (a storm of pop-up windows for alarm fatigue), and no
two scenes may feel alike. To avoid repeating a world across a user's videos, the folder that
contains the video project folders holds a list, `worlds-used.md`: read it if it exists.

Write the storyboard as a table: scene number, concept in one line, the world and its
treatment, and the one-line gist of what will be said. No script yet. Keep the table in
`BRIEF.md` under Concepts, and update it there when it changes.

**Review before the user sees it:** run the storyboard review in `references/reviews.md`. Fix
what it finds.

**Gate 1:** show the table and ask the user to approve or change it. Loop until approved. A
change the user asks for does not need a second review unless it replaces most of the scenes.

## Step 4: Script (gate 2)

Write the voiceover, about one sentence per beat. Rules that have each cost a re-render:

- Low reading age. Plain words. Short sentences. It will be heard once, at speed.
- Name each concept first, then explain it, so the viewer knows what the scene is about. Do it
  inside a full sentence ("Not all chatbots are secure"), not as a label, and without a
  "First... Next... Then... Last" scaffold.
- Concrete over abstract: name a real thing or action, not a principle.
- Quote source wording exactly where it matters ("should" and "must" differ). No invented
  numbers. Keep an analogy clearly an analogy.
- Describe people by their situation, not by name, so no pronouns are needed (unless the
  person is the subject: see `references/current-events.md`).
- Never promise a length the video may not keep ("in about a minute", not "in one minute").
- Wit comes from the concept, not bolted on. No moral tacked onto every line. No wit at all
  in a scene about death, serious crime or grief: tell it straight, in a plain world.
- Very short lines make the voice stumble. A "line" here is one entry in `segments.json`, voiced
  as one audio file: keep each to five words or more by joining a short sentence to the one
  beside it. Several sentences in one entry are fine.
- Write numbers as words the way they should be said ("twenty six minutes").
- The very last line is not captioned, because the closing card shows it as text. End on one
  short, clear sentence that works as that card.

**Review before the user sees it:** run the script review in `references/reviews.md`.

If the review moved or merged scenes, update the storyboard table to match and say so at the
gate.

**Gate 2:** show the script as a numbered list, one line per number, grouped by scene, with the
word count and the length it implies. Mention anything in it that is not from the source (an
analogy of yours, for instance). The user approves or rewords line by line; the wording is
theirs to decide. Only after approval, save it to `tools/segments.json`:

```json
{"1": [["body", "First line of scene 1.", 0.3], ["body", "Second line.", 0.3]],
 "2": [["body", "First line of scene 2.", 0.3]]}
```

The key is the scene number. Each entry is a label (always `"body"`), the spoken line, and the
pause in seconds after it: 0.3 normally, 0.5 to 0.8 after a line that needs a beat to land.

## Step 5: Voice (gate 3)

Read `references/voice.md`. In short: the free local voice (Kokoro) is the default. Offer
ElevenLabs only if preflight reported it available (it finds the key in the environment or the
user's shell start-up file), and tell the user that it sends the script text to an outside
service and uses their paid credits.

**Gate 3 (first video only, or when asked):** run
`python3 S/scripts/voice.py samples "<a line from the script>" [elevenlabs voice ids]`, give the
user the sample file paths, and let them pick. You cannot hear them: do not choose for the user from a voice's name.
Set the choice in `video.json` under `voice` (with `"name"` for ElevenLabs).

Then:

```bash
python3 S/scripts/voice.py gen          # one audio file per script line
python3 S/scripts/verify.py             # checks each line says what the script says; must end with bad: []
python3 S/scripts/build_voice.py        # joins lines per scene, measures when each word is spoken
```

## Step 6: Build the scenes

Read `references/build.md` and follow it. In outline:

1. Write each scene's full world description into `video.json` under `frames` (id, title,
   world). The world text names the ground colour, fonts, **every on-screen label in quotes**,
   and what happens **on which spoken words**.
2. `python3 S/scripts/make_storyboard.py` writes `STORYBOARD.md`, `frame.md` and one packet per
   scene.
3. Dispatch one subagent per scene, in parallel, using the prompt in `references/build.md`.
4. `python3 S/scripts/assemble.py` builds captions, assembles the video, and runs the measured
   checks. It must exit 0. Fix the named scene and rerun until it does.

## Step 7: Look at it before the user does

1. `python3 S/scripts/stills.py` takes three stills per scene and prints the paths of the
   contact sheet or sheets and `snapshots/stills.md`. Open every sheet and look yourself: broken
   layout, missing fonts and blank scenes show here. Blur your eyes: if several scenes share
   one drawing style, the core rule has failed; rebuild the look-alikes with a stated treatment.
2. **Review before the user sees it:** run the visual review in `references/reviews.md` on the
   contact sheet. Fix, rerun `assemble.py` and `stills.py`.

## Step 8: Render (gate 4)

```bash
python3 S/scripts/hf.py render --quality high --output renders/<name>_v1.mp4
```

Then `python3 S/scripts/measure.py renders/<name>_v1.mp4` and report its numbers (duration,
codecs, loudness), not an impression. You cannot hear the audio: say so, and say that
`verify.py` checked the words.

**Gate 4:** give the user the file path, the measured duration and the voice used (engine and
voice name, as `measure.py` prints them), and ask what to change.
Each round of feedback becomes `_v2`, `_v3`. **Never overwrite an earlier render.** When the
user approves, copy it to `renders/<name>_final.mp4`. Log every version in `BRIEF.md`: date,
file, what changed, and the user's reason in their own words. Add this video's scene worlds to
`worlds-used.md` in the folder that contains the project folder (create it if missing). Once a video is final, change it
only when the user asks, and as a new version beside it.

## When something goes wrong

Read `references/lessons.md` before the voice and build steps of a first video, and whenever a
step fails. It lists the faults that have already cost whole re-renders, each with its cause.
When a new video teaches something new, add a dated line there; if the skill folder is shared
or read-only, put the line in the project's `BRIEF.md` instead and tell the user.

## What is in this skill

- `scripts/`: preflight, project scaffold, source extraction, voice, checks, assembly. Each
  script has its usage at the top.
- `references/`: visual worlds, the three reviews, voice, build, current events, lessons, and the frame-worker
  delta that is sent to scene builders.
- `vendor/hyperframes/`: a copy of the HyperFrames helper scripts and worker contract this skill
  relies on (Apache-2.0; see its `NOTICE.md`). `engine/` holds the lockfile for the render
  engine. Do not call any other video skill; everything needed is here.
