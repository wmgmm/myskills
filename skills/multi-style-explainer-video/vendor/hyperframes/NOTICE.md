# Notice: vendored HyperFrames files

This folder contains files copied from HyperFrames (https://github.com/heygen-com/hyperframes),
Copyright 2026 HeyGen, Inc., licensed under the Apache License, Version 2.0. The full licence
text is in `LICENSE` in this folder. This skill is not affiliated with or endorsed by HeyGen.

They are copied so that this skill works on its own, without the HyperFrames agent skills being
installed. The render engine itself (the `hyperframes` npm package, version 0.8.113) is not
copied here; it is installed from the lockfile in `../../engine/`.

## What was copied, and from where

| File here | Source |
|---|---|
| `scripts/assemble-index.mjs`, `scripts/captions.mjs`, `scripts/transitions.mjs`, `scripts/frame-packets.mjs`, `scripts/lib/*` | the `faceless-explainer` skill's `scripts/` |
| `frame-worker-core.md` | the `hyperframes` skill's `references/frame-worker-core.md` |
| `caption-skin.html` | the "code editorial" frame preset's caption skin |
| `storyboard-format.md` | the `hyperframes` skill's `references/storyboard-format.md` (release 0.8.113) |
| `../../engine/package-lock.json` | the dependency lock npm produced for `hyperframes@0.8.113` |

## Changes made to the copied files

- `scripts/frame-packets.mjs`: the three resource paths now point inside this folder and at this
  skill's own worker delta (`references/frame-worker-delta.md`). No other logic changed.
- `frame-worker-core.md`: two clauses added (the dispatch's caption keep-out value overrides the
  default figure; a short final message is allowed where the workflow delta asks for one).
  Otherwise unchanged. It mentions other HyperFrames skills and reference
  files that are not shipped here; the file states that everything a worker must enforce is
  restated within it.
- All other copied files are unmodified.

The fonts in `../../assets/fonts/` are separate works under their own licences; see
`../../assets/fonts/FONTS.md`.
