# Voice

The voiceover is made one script line at a time, so each line can be checked against the script
and redone on its own. The voice is set in `video.json`:

```json
"voice": {"engine": "kokoro", "id": "bm_george", "speed": 1.2, "tempo": 1.0}
```

## Kokoro (default: free, local, nothing leaves the machine)

Voices: `bm_george`, `bf_emma`, `bm_lewis` and `bf_isabella` (British; these four are the samples
`voice.py samples` makes), `am_michael`, `am_adam`, `af_heart`, `af_nova`,
`af_sky` (American). For UK English use a `b` voice. Speed 1.2 suits this fast format; 1.0 is
calmer. The first use downloads the voice model.

## ElevenLabs (optional: paid, higher quality, online)

Offer it when `preflight.py` reports the ElevenLabs voice as available. The scripts find
`ELEVENLABS_API_KEY` in the environment, in the project's `.env`, or on a line in the user's
shell start-up file (`~/.bashrc`, `~/.zshrc`, `~/.profile`), so a key that is "in my bashrc" works
even when it is not exported. Do not read, print or copy the key yourself, and never write it
into a project file. Before the first call, tell the user plainly: the script text is sent to
elevenlabs.io and it uses their credits.

```json
"voice": {"engine": "elevenlabs", "id": "<voice_id>", "model": "eleven_multilingual_v2", "tempo": 1.0}
```

`python3 S/scripts/voice.py voices` lists the voice ids and names on the user's account (this
call sends no script text), with each voice's category, accent, gender and use. **On a free
plan only `premade` voices work through the API**; the others return an error 402, and
`samples` skips them with a note. Shortlist two or three that suit the brief, British ones for UK
English, rather than showing the user the whole list. The model defaults to `eleven_multilingual_v2`; the user may name another their account offers.

What makes it sound premium is the voice chosen, more than the engine. A premade "newsreader"
voice sounds much like the free British voice. When shortlisting, pick voices that differ from
each other and from Kokoro (one warm and conversational, one characterful, one calm), and let
the user choose by ear at gate 3. On a free plan the choice is narrow: tell the user so.
Optional `"settings": {"stability": 0.4, "style": 0.3}` in `voice` is passed to ElevenLabs as
`voice_settings` (lower stability is more expressive); `"name"` records the voice's name.

The audio is kept at full quality (48 kHz) from ElevenLabs to the finished video. Calls carry a
fixed seed, so voicing the same line again gives the same timing. Even so, **once scenes are
built, never regenerate a line whose words have not changed**: without the seed, the same
sentence came back with words up to 1.1 seconds later, which puts every reveal out of step.

ElevenLabs voices usually speak more slowly than Kokoro at speed 1.2 (roughly 2.3 to 2.6 against 2.7
words a second, depending on the voice), so a script sized for one may run 10 to 15 per cent long or short in the
other. If the user is likely to choose ElevenLabs, say so when quoting the length at gate 2;
the real length is known only after `build_voice.py`.

## Choosing (gate 3)

`python3 S/scripts/voice.py samples "<one line from the script>"` writes a short sample of four
Kokoro voices to `tools/samples/`. If ElevenLabs is available and the user has agreed to its
use, add the shortlisted voice ids to the end of the command to sample those as well. Give the
user the file paths and let them choose by ear. Do this for a user's first video and whenever
they ask; afterwards reuse their choice.

## Generate, check, build

```bash
python3 S/scripts/voice.py gen       # tools/seg/NN_i.wav, one per script line; skips lines already voiced
python3 S/scripts/verify.py          # transcribes each line and compares it with the script
python3 S/scripts/build_voice.py     # assets/voice/NN.wav, audio_meta.json, tools/cues.json
```

`verify.py` must finish with `bad: []`. Lines it prints as `close` pass; glance at them, since
a one-word difference ("and AI" for "an AI") is nearly always the transcriber. For a bad line:

1. Read the "heard" text. If it differs only in a name, brand or number, it is a transcription
   quirk: listen-check is not possible for you, so tell the user which line and why you judge
   it fine, and move on.
2. Otherwise the voice really did stumble. Very short lines are the usual cause: merge the line
   with its neighbour in `tools/segments.json` (same words, one entry). Odd spellings and
   abbreviations are the next: spell it the way it should be said ("A I" stays "AI", but
   "e.g." becomes "for example").
3. Regenerate just that line: `python3 S/scripts/voice.py gen 03_1`, then `verify.py 03_1`.

`build_voice.py` prints a note for any line where some word timings had to be estimated
(`part-estimated`, naming the words, or `EVEN-SPREAD` for the whole line), and `SUSPECT` where
the measured times are bunched too tightly to be real. Numbers are the usual cause. Do not tie a reveal to an estimated word; use a measured word beside it. The measured
words are in `tools/trseg/NN_i/transcript.json`.

The last line of the last scene is automatically followed by at least 2.5 seconds of hold, so
the closing card can be read.

## Faults already paid for

- **Never run two transcriptions at once**, and never transcribe a whole scene in one go: word
  timings come back lost or collapsed. The scripts do one line at a time; do not parallelise them.
- **"Static" or "weird noise" reported by the user:** find the moment, and look at a spectrogram
  of it (`ffmpeg -i in.mp4 -ss <t> -t 3 -lavfi showspectrumpic=s=1200x400 out.png`) before
  removing anything. The cause has been a sound effect under the voice, not the voice.
- **Voice changed after scenes were built:** every word cue has moved. Rebuild the timings and
  re-dispatch the scenes; do not stretch the old animation to fit.
- **Speed:** change `speed` (Kokoro) rather than speeding the audio afterwards. If the audio
  must be sped up, `tempo` in `video.json` does it with pitch preserved.
