# Multi-style explainer video: a skill for Claude Code

Give Claude a topic, or a slide deck, PDF or document, and get back a short animated explainer
video (MP4) in which every idea is shown in a completely different visual style, with an AI
voiceover and captions. The video is built from HTML and code, not by an AI video generator, so
every word and label on screen is exact.

You stay in charge at four points: the storyboard, the script, the voice, and the finished
video. Claude does the work in between, and has each stage checked by a second, fresh reviewer
before showing it to you.

## Install

**From the marketplace (recommended).** In Claude Code:

1. Run this command:

   ```
   /plugin install multi-style-explainer-video --marketplace wmgmm/myskills
   ```

2. Press `y` when Claude Code asks to add the marketplace.
3. Ask for a video (see below).

**By hand, if you have the folder as a download or a zip.**

1. Make sure you have the folder `multi-style-explainer-video`, with `SKILL.md` inside it.
2. Move that folder into your Claude Code skills folder:
   - macOS and Linux: `~/.claude/skills/`
   - Windows: `%USERPROFILE%\.claude\skills\`
3. Start Claude Code and ask for a video (see below).

No other skill or plugin is needed.

## What your computer needs

Claude checks these for you the first time and tells you the exact command for anything missing.

- **Node.js 20 or newer** (https://nodejs.org).
- **ffmpeg** that can encode H.264. Ubuntu: `sudo apt install ffmpeg`. macOS: `brew install
  ffmpeg`. Windows: `winget install ffmpeg`.
- **Python 3** with the free local voice: `pip install kokoro-onnx soundfile`.
- **Internet on the first run.** The render engine (about 130 MB), a headless browser, and the
  voice and speech-check models download once and are then kept on your machine. Rendering also
  loads one animation library and the Inter font from the web.
- **Only for PowerPoint or Word sources:** LibreOffice and poppler (`pdftoppm`). Without them,
  export the file to PDF first, or paste the text.
- **Optional:** an ElevenLabs API key for a premium voice: a line `ELEVENLABS_API_KEY=...` in
  your `~/.bashrc` or `~/.zshrc`, or the same as an environment variable. Your script text is then sent to ElevenLabs and uses your credits. Without a
  key, the free local voice is used and nothing leaves your machine.

Tested on Ubuntu. macOS and Windows are expected to work but have not been tested.

## Ask for a video

Start from whatever you have. Say who it is for and roughly how long, or let Claude ask.

**You have a document.** A PDF, slide deck, Word file or notes.

> Make a one minute video of the key points in ~/Documents/new-policy.pdf, for staff who will
> not read the whole thing.

**You have some text.** Paste it straight into the chat.

> Turn this into a 45 second video for our newsletter: [paste your text]

**You have a web page.**

> Make a short video explaining this page to a new student: https://example.org/how-to-apply

**You have a folder of material.**

> Make a two minute video from what is in ~/Documents/induction-pack. Pick the three things a
> new starter most needs.

**You only have a topic.** Claude finds and saves sources first.

> Make a 45 second video explaining compound interest to teenagers.

**You want it in your brand.**

> Take the colours from https://example.org

**Ideas for what to make**

- A summary of a long report or policy for people who will not read it.
- A welcome or induction video for new starters.
- A "how to" for one task: book a room, claim expenses, report a concern.
- A teaser for a talk, a course or an event, from its slides.
- A plain-language version of a paper or a grant, for the public.
- A recap of a meeting or workshop, from the notes.

**You can also say**

- How it should feel: "keep it serious", "make it funny", "no jokes about X".
- What must be in or out: "must mention the deadline", "leave out the costs".
- Changes afterwards: "shorter", "swap scene 3", "use a different voice".

Claude will offer a few quick questions, then show you a storyboard to approve, then the script
line by line, then voice samples, then the video. Say what to change at any point. Each new
version is saved beside the last; nothing is overwritten.

## Good to know

- Music is optional and is not supplied. Give Claude a track you have the right to use.
- Facts in the video come from your source, or from pages Claude has actually read and saved in
  the project's `source/` folder. It is told never to invent a statistic, quote or name; still, check
  the script at the approval step, because you are the one who knows the subject.
