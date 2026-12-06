---
version: alpha
name: <VIDEO TITLE>, a new visual world per scene
description: >
  Each scene is a radically different visual world (its own ground, type and drawing style),
  held together by a shared through-line palette on the open and close, and one caption style.
unit: the frame, <FORMAT>
principle: every scene looks different; the hard rules below never change

colors:
  ground: "<GROUND>"
  ink: "<INK>"
  accent: "<ACCENT>"
  accent2: "<ACCENT2>"
  danger-red: "<DANGER>"

typography:
  display: { fontFamily: "Inter", weight: 800, tracking: "-0.02em" }
  body:    { fontFamily: "Inter", weight: 500 }
  scene fonts (local files in assets/fonts/): <SCENE FONTS>. A scene may use one for its own world.
  minimum on-screen text: <MIN PX>px.
---

# Hard rules (every scene)

<HARD RULES>

Full-bleed backgrounds go on their own full-duration `class="clip"` layer, not on #root.

# Scene worlds (one per frame; no two alike)

<WORLDS>
