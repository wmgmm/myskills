# Frame worker: multi-style explainer delta

Read this with the core contract above as one role. You build exactly one scene.

## Where this delta overrides the core contract

- **Caption keep-out:** use the y value in your dispatch, not the core contract's 83% or 900.
- **Fonts:** this project ships `.ttf` files in `assets/fonts/`, not `.woff2`.
- **No recipes, no cut catalogue:** `RULES_DIR`, `references/cut-catalog.md` and
  `sub-agents/frame-worker.md` do not exist here. Nothing is missing; compose from the World text.
- **You do send a final message** (see the end of this file), despite "you do not report back".
- **Looking is allowed:** you may list and read files in the project (for example to see which
  fonts exist). You may not run the render engine, a checker, or anything that writes other files.
- **Exits:** build an exit only if the World text asks for one. Otherwise hold the last state.

## The file you write

The root element, both builds agree on this:

```html
<template>
  <div id="root" data-composition-id="FRAME_ID" data-start="0" data-duration="DURATION" data-width="1920" data-height="1080">
    <!-- style, scene, GSAP script tag, then your one paused timeline -->
  </div>
</template>
```

`DURATION` is the duration in your packet. Style the root through `#root`, never a class. The
full-frame ground is its own full-duration `class="clip"` layer, not a background on `#root`.
Everything else follows the core contract.

## What your packet holds in this workflow

- `World:` is your build spec. It names the visual world for this scene (a medium, a genre, a
  craft or a decade), its ground colour, its fonts, the exact on-screen labels in quotes, and
  what happens on which spoken words. There are no separate Scene lines and no blueprint
  (`blueprint: compose`): sequence the shot straight from the World text.
- `Word cues:` gives every spoken word with its time in frame-local seconds (`word@1.23`). Start
  each reveal on the cue of the word the World text ties it to. A reveal that lands half a second
  late reads as broken.
- `Segments:` gives each spoken sentence's window. Never show an outcome before the voice reaches
  it (no tidy "after" picture while the voice still describes the "before").

## The world is the point

Every scene in this video looks like it came from a different film. Commit to your world fully:
its drawing style, its texture, its type, its way of moving (a game sprite steps, a rubber stamp
thumps, paper slides). The World text names a **treatment** (pixel art, chalk, cut paper,
blueprint line, newsprint and so on). Deliver that treatment in every element. Do not fall back
to tidy flat cartoon shapes with rounded corners unless the World text asks for exactly that:
another scene is already using it. Texture is available without fetching anything: SVG
`feTurbulence` and `feDisplacementMap` for chalk, grain and paper (every filter that uses
`feTurbulence` must end with `<feComposite in2="SourceGraphic" operator="in"/>`, or the texture
keeps painting while your scene is hidden and streaks the other scenes); `<pattern>` for halftone,
stitches and scanlines; `steps()` easing for pixel movement. The world's own palette and fonts override the through-line palette in
`frame.md`, but every hard rule in `frame.md` still applies. Build everything in SVG, CSS and
type. Nothing is fetched.

It must look hand-made for its idea. Never add: sparkle icons, robots, glowing brains, circuit
boards, gradient blobs, lens flares, or decorative HUD furniture with no meaning. If the idea
involves "AI", show it as something native to your world (a knitting machine, an instruction
sheet, a sorting clerk), not as a robot.

If the World text says to match an earlier scene and gives its file, read that file and reuse
its drawing (same shapes, colours and proportions), changing only what the World text says.

## Text

- Use exactly the labels quoted in the World text. Do not add other sentences, and do not render
  the narration: captions already carry it.
- Placeholder detail must be obviously anonymous ("A v B", "Team 1", grey bars for body copy).
  Never invent plausible names, case titles, statistics or brands.
- Respect the minimum text size in `frame.md`. No em dashes or en dashes.
- The `danger` colour rule is about text and warning marks. Things that are red in life (a tail
  light, a stop button, a tomato) may be red.
- Fonts: Inter through a Google Fonts `@import`, or a scene font through `@font-face` with
  `url("assets/fonts/<Name>.ttf")`. That path is relative to the project root. `../../assets/...`
  silently falls back to a default serif.

## Layout and motion

- Captions sit in the bottom band. Keep all key content above the y value given in your dispatch.
- Your frame id begins with a digit, so ids and classes built from it are not valid CSS
  selectors. This overrides the core contract's prefix rule: prefix every id and class you
  author with `s<frame_id>-` (for example `s03-recipe-title`) and select them normally
  (`#s03-recipe-title`). Do not use `[id="..."]` selectors. The composition id and the
  `window.__timelines` key stay exactly `<frame_id>`.
- A full-frame overlay that suits the world (vignette, film grain, scanlines, flicker) sits over
  the text on purpose. Mark every text element beneath it with the HTML attribute
  `data-layout-allow-occlusion`, or the check reports the text as hidden. Keep such overlays
  light enough that the text stays easy to read.
- Give every element that carries `data-start` an id.
- `data-layout-allow-overlap` is an HTML attribute for text elements that overlap on purpose.
  Never write it inside a CSS selector: that invalidates the whole rule.
- Deterministic only: no `Math.random`, no clock time, no CSS transitions, no infinite repeats.
  Something that turns or pulses does so a fixed number of times within the scene's duration.
- If you are the final scene, hold the closing card still for at least the last 2 seconds so it
  can be read.

## Your final message

The file path you wrote, then three lines saying what appears on which cue.
