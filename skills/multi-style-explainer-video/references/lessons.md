# Lessons learnt

Each of these cost at least one rebuilt video. They are grouped by step. Add new ones at the
end of the right group, dated, with the cause.

## Sources

- **Read slides as pictures.** Text extraction misses most of a deck's meaning: one key slide
  was only a title and a cartoon; another was a diagram; the contact address was on the title
  slide's artwork. Look at every page image before drafting.
- **Check before "correcting" the user.** A name, address or spelling the user typed is checked
  against the source before it is changed.
- **Speaker notes and embedded media are sources too.** Notes often say where a claim came from
  or that a line is the presenter's own framing. `extract_source.py` writes them to `notes.txt`
  and lists any audio or video it cannot show.
- **A web fetch can return a summary, not the page.** For exact wording, save the page itself.
- **Say where a fact came from.** For a public video, word attributions exactly: "a survey
  reported in <publication>", not "a <publication> survey"; "a judge in England", not a court
  that may not exist under that name.

- **News comes from pages read today, never from memory**, and a "top 3" needs a stated rule.
  See `current-events.md` (2026-12-06).

## Storyboard and script

- **Approve the script line by line before building anything.** Wording changes after the build
  move every word cue and cost a rebuild of the scene.
- **Low reading age.** Cut any word a listener might not know on first hearing.
- **Name the concept, show it, then explain it.**
- **No invented numbers, names or quotes.** Keep claims qualitative unless the source gives the
  figure. If something *measures* a problem, do not say it *fixes* it.
- **No twist unless asked.** A self-referential joke ("an AI made this video") suits very few
  topics. Witty suits most topics, but not a scene about death, serious crime or grief.
- **Length is a guide.** Shorter and faster has always been preferred to complete. Cutting two
  scenes improved the first video.
- **Do not promise a length on screen** unless the final render keeps it.
- **A fresh reviewer finds what the writer cannot.** Every script gets the script review before
  the user reads it.

## Visual

- **Each world must differ from the others**, and from the user's earlier videos.
- **Different places in one drawing style are one world.** A trial video had a lighthouse, a
  kitchen and a train set, all as tidy flat cartoons; only the cross-stitch scene looked like
  another film. Name a treatment for every scene and let none repeat (2026-12-06).
- **A scene that must match another is built after it**, with the first scene's file to copy
  from. Built in parallel, the "same car" came back as a different car (2026-12-06).
- **A caption that wraps to two lines grows upwards over the picture.** Captions are now split
  to one line each (2026-12-06).
- **Ban the generic AI look in the builder prompt.** Left alone, builders add sparkle icons on
  anything labelled "AI" and small boxy robots. Replace with something native to the world.
- **Builders invent plausible detail.** Fake case names, fake headlines, fake statistics. Quote
  every label in the world text, and ask for obviously anonymous placeholders.
- **The picture must not run ahead of the voice.** One scene showed the tidy result while the
  voice was still describing the mess.
- **Minimum text size is for the back of the room.** 28px on a 1920x1080 frame is the floor.
- **Avoid a palette that reads as someone else's brand.** If the user rejects a colour, add it
  to `palette.banned` so the audit enforces it.
- **No real logos or brand names** used to dress a world.
- **Captions: one sentence at a time, held briefly, plain.** Word-by-word highlighting was
  rejected as distracting. No caption over the closing card's own text.
- **Pad the close.** The last card needs time to be read.

## Voice and audio

- **Very short lines make the voice stumble.** Merge them.
- **Check every voiced line against the script.** Recheck a doubtful one with a larger model
  before redoing it; the first word is the one most often misheard.
- **One transcription at a time.**
- **Look before removing.** Three versions were spent removing the wrong sound effect when a
  spectrogram would have shown the real one.
- **No sound effects under the voice**, and keep music well below it.
- **ElevenLabs free plans can use only premade voices** through the API (2026-12-06).
- **"I don't think it's ElevenLabs."** It was, but the audio had been cut to 24 kHz (losing the
  top of the voice) and the voice picked from names was a newsreader much like the free one.
  The audio now stays at 48 kHz, `measure.py` prints the voice used, and the voice is chosen by
  ear from contrasting samples. Always name the engine and voice when handing over a render
  (2026-12-06).
- **Regenerating an unchanged line moves its words** (up to 1.1 s with ElevenLabs before the
  fixed seed). Regenerate only lines whose words changed, then rebuild those scenes (2026-12-06).
- **A key "in my bashrc" is often not exported**, so the environment does not have it. The
  scripts read the start-up file themselves; do not ask the user to move it (2026-12-06).

## Build

- **Font paths are relative to the project root**: `url("assets/fonts/Name.ttf")`. A `../../`
  path falls back to a default serif with no error.
- **Scene ids begin with a digit**, so `#01-open-title` is not a valid CSS selector, and
  `[id="01-open-title"]` selectors draw dozens of warnings that bury real errors. Builders
  prefix their ids and classes with `s` (`s01-open-title`).
- **Overlays hide text from the check.** A vignette or film grain over labels is reported as
  `text_occluded`. Mark the text with `data-layout-allow-occlusion` when it is intended.
- **Numbers confuse word timing.** "One two three" can be heard as "123", leaving those words
  with estimated times. `build_voice.py` says which words; do not hang a reveal on them.
- **A caption shows its whole sentence at once**, so a still can look as if the picture is
  behind the voice when it is not. Judge timing from `snapshots/stills.md`.
- **`data-layout-allow-overlap` is an HTML attribute.** Writing it into a CSS selector
  invalidates the whole rule and the text renders unstyled.
- **The caption skin must be in the project** (`.hyperframes/caption-skin.html`), or captions
  come out dark on dark. `new_project.py` puts it there; do not scaffold by hand.
- **Generated files are regenerated, never edited**: `STORYBOARD.md`, `frame.md`, the packets,
  `index.html`, the captions.
- **Trust the measured check over the preview.** A browser tab can show an old build, and a
  background tab throttles animation.
- **The render needs an ffmpeg that can encode H.264.** Some bundled builds cannot; `hf.py`
  picks a working one. Do not call the engine directly.
- **Parallel builders: at most 20 at once.**
- **A texture made only from feTurbulence leaks.** It kept painting while its scene was hidden
  and laid streaks over five other scenes; both checks passed and only the stills showed it.
  The filter must end with `<feComposite in2="SourceGraphic" operator="in"/>`. `audit.py` now
  fails a filter without it (2026-12-06).
- **Numbers on screen imply a ranking.** Panels numbered 1, 2, 3 beside "most common" claimed an order
  the source did not give; every measured check passed and only the visual review caught it. Number
  items only when the source ranks them (2026-12-06).
- **`content_overlap` can be false on text with a displacement filter.** Take a still at that
  time; if the text is clear, add `data-layout-allow-overlap` to it (2026-12-06).

## Versions

- **Never overwrite a render.** `_v1`, `_v2`, then `_final` as a copy.
- **A final video is frozen.** Changes are a new version beside it, with the old sources kept
  in `versions/vN/`.
- **Log each version with the user's reason in their own words.**
