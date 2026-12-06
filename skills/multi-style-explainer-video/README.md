# Multi-style explainer video: a skill for Claude Code

Give Claude a topic, or a slide deck, PDF or document, and get back a short animated explainer
video (MP4) in which every idea is shown in a completely different visual style, with an AI
voiceover and captions. The video is built from HTML and code, not by an AI video generator, so
every word and label on screen is exact.

You stay in charge at four points: the storyboard, the script, the voice, and the finished
video. Claude does the work in between, and has each stage checked by a second, fresh reviewer
before showing it to you.

## Install

1. Unzip so that you have the folder `multi-style-explainer-video` (containing `SKILL.md`).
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

> Make a one minute explainer video for new starters about how to report a safety concern, from
> this deck: ~/Documents/safety-induction.pptx

> Make a short video from what is in ~/Documents/induction-pack

> Make a one minute video of today's top three news stories

> Make a 45 second video explaining compound interest to teenagers. Every idea in a different
> visual style. Our colours are navy and orange.

Claude will offer a few quick questions, then show you a storyboard to approve, then the script
line by line, then voice samples, then the video. Say what to change at any point. Each new
version is saved beside the last; nothing is overwritten.

## Good to know

- Music is optional and is not supplied. Give Claude a track you have the right to use.
- Videos stay on your computer. Nothing is uploaded or published. The only text that leaves
  your machine is the script, and only if you choose the ElevenLabs voice.
- Facts in the video come from your source, or from pages Claude has actually read and saved in
  the project's `source/` folder. It is told never to invent a statistic, quote or name; still, check
  the script at the approval step, because you are the one who knows the subject.

## Licences

This skill includes helper files copied from HyperFrames (Copyright 2026 HeyGen, Inc.,
Apache-2.0; see `vendor/hyperframes/NOTICE.md` and `LICENSE`) and nine fonts under the SIL Open
Font License or Apache-2.0 (see `assets/fonts/FONTS.md`). This skill is not affiliated with or
endorsed by HeyGen.
