# Building the scenes

Everything here runs from the video project folder. `S` is this skill's folder.

## 1. Write the worlds into video.json

`video.json` holds one entry per scene under `frames`, in order, matching the scenes in
`tools/segments.json` one to one:

```json
{"id": "02-recipe", "title": "The 3-2-1 rule: three copies, two kinds of storage, one elsewhere",
 "world": "Handwritten recipe card on a kitchen worktop: pale wood ground (#D9C3A3), a cream card with blue ruled lines, title 'THE 3-2-1 RULE' (Permanent Marker 64px, navy). On 'Three copies' a line writes itself: '3 copies' (Caveat 72px). On 'two kinds of storage' a second line: '2 kinds of storage'. On 'one somewhere else' a third line and a tick. Labels as quoted."}
```

- `id`: two-digit number, a hyphen, a short slug. It becomes the file name.
- `title`: the concept in one line. Never shown on screen.
- `world`: the build spec the scene builder works from. A good one states:
  - the world in its first few words (it is also used as the scene's name in lists);
  - **the treatment**: how the picture is made (chunky pixel art on a grid; white chalk line on
    a blackboard; cut paper with soft shadows) and how it moves (in steps; drawn on; slid in).
    No two scenes share a treatment. Without this line every builder draws the same tidy flat
    cartoon and the video loses its point;
  - the ground colour as a hex value, and the fonts by name and size;
  - **every on-screen label, in quotes**. Builders may show nothing else, so anything unquoted
    will not appear and anything vague will be invented;
  - **which spoken words trigger which reveal**, taken from `tools/cues.json` (read it first: it
    lists every word of each scene with its time) ("On 'drive dies' the disk flashes red"). If
    `build_voice.py` reported a line as `part-estimated` or `EVEN-SPREAD`, the cues for the
    words it names are estimates; where a reveal hangs on one of them, tie it to a nearby
    measured word instead;
  - for the last scene, the closing line as a quoted label (the last spoken line gets no
    caption, so the card must show it), and that the card holds still to the end.
- The open and close normally sit on the through-line palette (`palette.ground`, `ink`,
  `accent`, `accent2` in `video.json`) so the film has bookends. Every other scene uses its own
  world's colours.
- Scene fonts available as files: see `assets/fonts/` in the project. Inter is loaded from
  Google Fonts. Any other font must be added to `assets/fonts/` as a file first.

Music is optional. If the user supplies a track they have the right to use, copy it to
`assets/bgm/`, trim and fade it to the video's length with ffmpeg, and set `music.path` (for
example `assets/bgm/track.wav`) and `music.volume` (0.18 sits well under a voice) in
`video.json`, then rerun `build_voice.py`. No sound effects under the voice: they have been
mistaken for static.

## 2. Generate the storyboard and packets

```bash
python3 S/scripts/make_storyboard.py
```

This writes `STORYBOARD.md`, `frame.md` and `.hyperframes/frame-packets/` (one packet per scene
plus `_role.md`, the builder's full instructions). All three are generated. To change a scene,
edit `video.json` or the script and rerun; never edit them by hand.

## 3. Dispatch one builder per scene

One subagent per scene, all in parallel (at most 20 at once; send the rest as slots free).
The exception is a scene that must match another (a close that returns to the opening picture):
builders cannot see each other, so build the earlier scene first, then dispatch the later one
with "match the drawing in compositions/frames/<earlier id>.html" in its world text. Use
ordinary subagents, not a multi-agent workflow tool. Fill in the three capitals and send:

> You are a HyperFrames frame worker. First read, in full, these files and follow them exactly:
> (1) PROJECT_DIR/.hyperframes/frame-packets/_role.md (your complete role) and
> (2) PROJECT_DIR/.hyperframes/frame-packets/FRAME_ID.md (your frame). Then read
> PROJECT_DIR/frame.md (design tokens and hard rules).
> Dispatch context: PROJECT_DIR=... ; frame_id=FRAME_ID ; canvas 1920x1080 ; captions ENABLED:
> keep all key content above y 880. [This is the FINAL frame.] No confirmed sketch exists. Local
> fonts are in assets/fonts/ and load via @font-face with url("assets/fonts/<Name>.ttf")
> (relative to the project root); Inter loads by Google Fonts @import. Load GSAP inside the
> template with
> <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>.
> Write ONLY compositions/frames/FRAME_ID.html inside PROJECT_DIR. Do not use any Skill tool, do
> not run the render engine or any checker, never edit other files (listing and reading files
> in the project is fine). Your final message: the file path, then three lines
> saying what appears on which cue.

If subagents are not available, build each scene yourself, one at a time, reading `_role.md`
and the scene's packet before each.

## 4. Assemble and check

```bash
python3 S/scripts/assemble.py
```

It builds the captions (one line at a time, a long sentence shown in parts, held briefly,
plain text on a pill), writes
`index.html`, adds the cuts between scenes, then runs two measured checks:

- `audit.py`: text under the minimum size, banned colours, dashes, anything non-repeatable,
  wrong font paths, low-contrast captions;
- the engine's `check`: layout overflow, on-screen contrast (WCAG AA), content in the caption
  band, runtime errors, all measured in a real browser.

Exit 0 means ready. On a failure, fix the scene it names (the cheapest safe edit to that one
file, or re-dispatch its builder with the finding quoted) and rerun.

**Any hand edit to a scene file must also go into that scene's world text in `video.json`**
("closing text 116px"), or the next time the scene is re-dispatched the fix is lost.

The check prints many warnings. What decides is the summary line (`N error(s)`) and the exit
code: act on what is counted as an error and on anything `audit.py` prints. A `✗` beside a
contrast figure under "warnings" is worth a look in the stills but does not fail the build.
Look at any `canvas_overflow` on a scene's own text: it may be cut off at the edge. These
warnings are known and harmless:

- overflow of 1 to 4 px on caption words (`#caption-word-*`, `.caption-line`): the pill is
  deliberately snug;
- `captions: frame.md names font "Inter" but no matching ... was found`: Inter is loaded from
  Google Fonts, so captions still render in it (confirm in the stills);
- `--describe: GEMINI_API_KEY not set, skipping` from `stills.py`: an optional engine feature this skill
  does not use; no key is needed;
- `caption_track_kind_missing`, `studio_missing_editable_id`, `composition_file_too_large`:
  advice for an editor this skill does not use;
- a line about fetching "EB Garamond": the caption skin's unused default font.

`content_overlap` on text that has a displacement or roughening filter can be false: take a
still at the time it names (`hf.py snapshot --at <t>`); if the text is clear of its neighbours,
add the attribute `data-layout-allow-overlap` to it.

A common real error is `text_occluded`: text under an overlay such as a vignette or film grain.
If the overlay is intended, add the attribute `data-layout-allow-occlusion` to the text elements
it names; if not, raise the text above the covering element.

## 5. Stills, then render

```bash
python3 S/scripts/stills.py                      # three stills per scene, contact sheet(s), stills.md
python3 S/scripts/hf.py render --quality high --output renders/<name>_v1.mp4
python3 S/scripts/measure.py renders/<name>_v1.mp4
```

For a still at a particular moment: `python3 S/scripts/hf.py snapshot --at 12.4 --output snapshots`.
`hf.py` runs the render engine with a working environment; do not call the engine any other way.

Expect h264 and aac, a duration close to the storyboard total, and a mean volume near -20 dB
(`build_voice.py` levels every scene to that, whichever voice made it).

## Changing a built video

- **Look changed, words unchanged** (bigger text, a different colour, an object moved): write
  the change into that scene's world text in `video.json` first. For one or two properties,
  edit the scene file by hand; for anything larger, rerun `make_storyboard.py` and re-dispatch
  that scene's builder. Then `assemble.py`, `stills.py`, look at the changed scene's stills
  yourself, and render the next version. No voice step and no new subagent review are needed.
- **Wording changed in a scene:** edit `tools/segments.json`, then `voice.py gen <keys>` for the
  changed lines only, `verify.py`, `build_voice.py`, `make_storyboard.py`, and re-dispatch that
  scene's builder so its reveals follow the new word cues. Then `assemble.py`.
- **Voice changed for the whole video:** delete `tools/seg/`, regenerate, and re-dispatch every
  scene: all word cues have moved.
- **A scene added or removed:** renumber `segments.json` and `frames` together; ids keep their
  two-digit order. Regenerate the storyboard; existing scene files whose words did not change
  can stay.
- Before any change to a version the user has seen, copy what could change to `versions/vN/`:
  `video.json`, `tools/segments.json`, `tools/cues.json`, `audio_meta.json`, `compositions/`
  and `assets/voice/`. Not the rest of `tools/` (working audio and transcripts, large and
  reproducible).
