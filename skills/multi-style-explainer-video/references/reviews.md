# The three fresh-eyes reviews

You wrote the draft, so you cannot see where it blurs. Each review is done by a subagent that
has not seen the drafting. Give it only what is listed under "Give it", ask for the output
listed, then fix or consciously keep each point before the user sees anything, and tell the user in a line
what you kept against the reviewer's advice. A reviewer asked
to find faults will always find some: act on what affects accuracy, clarity or the format's core
rule, and treat the rest as optional.

A review takes a minute or two; wait for it before going to the gate. If subagents are not
available, do the review yourself as a separate pass, reading the work
cold from the file, and tell the user it was a self-review.

## 1. Storyboard review (before gate 1)

Give it: the storyboard table, the audience, the one-line message, the target length, what you
deliberately left out and why, which source is the authority if two disagree, and the path of
the project's `source/` folder (say if a file in it is the user's brief rather than content). Tell it to read the text and notes and to open the page images: key examples
are often only in a picture.

Ask it to answer:

- **Coverage:** does every core idea in the source appear? Is anything in the storyboard not
  supported by the source?
- **One idea per scene:** is any scene carrying two ideas, or any idea split across scenes for
  no reason?
- **Different worlds:** list any two scenes whose worlds would look or feel alike (same medium,
  same era, same kind of screen), **or that share a treatment**: several different places all
drawn as tidy flat cartoons count as alike, and that is the commonest failure. Each scene must
name how its picture is made (pixel art, chalk, cut paper, blueprint line, newsprint, stitches
and so on), and no treatment may appear twice. Screens-within-screens are the other usual offender: a terminal, a
  code editor and a dashboard are one world, not three. The open and the close are meant to
  share the through-line palette as bookends; do not count that against them, but the open
  should still be a world, not a title card.
- **World fits idea:** for each scene, does the world help explain the idea, or is it only
  decoration? Suggest a better one where it is decoration.
- **Order:** would a newcomer follow it start to finish?

Output: a verdict per scene (keep / change, with the reason) and the three weakest scenes.

## 2. Script review (before gate 2)

Give it: the numbered script, the audience, the path of the project's `source/` folder (text,
notes, saved web pages and page images; ask it to open the files themselves and to list which
it read), and one phrase per scene naming its world, so a line that leans on its
picture ("nothing leaves the kitchen") is not read as coming from nowhere. Ask it to flag such
a line only if it would confuse a listener, not to rewrite it. Not the rest of the storyboard
notes.

Ask it, line by line:

- **Understandable on one hearing?** Assume a busy non-specialist hearing it once at speed, with
  no rewind. Flag jargon, abstract nouns, long clauses, and any line that only makes sense with
  the one before it.
- **Concrete?** Each line should name a real thing, action or example. "Someone must be able to
  switch it off" beats "ensure appropriate oversight".
- **True to the source?** Flag any number, quote, name or claim that the source does not
  support, and any place where the wording has drifted ("must" for "should").
- **Machine-written tells?** Stock openers ("in today's fast-paced world"), hype verbs
  ("unlock", "harness", "empower", "revolutionise", "delve", "leverage"), empty lists of three,
  reflexive "it's not X, it's Y" turns, slogans that would fit any topic, hedging filler, a moral
  on every line, every sentence the same length.
- **Would a person say this aloud?** Read it in the voice of a sharp colleague, not a brochure.
- **Does the wit land?** A joke should come out of the idea itself.

Output: a verdict per line, then the five weakest lines each with a plain rewrite. The user
still decides the final wording.

## 3. Visual review (before gate 4)

Give it: the contact sheet or sheets that `stills.py` printed (`snapshots/contact-sheet*.jpg`),
`snapshots/stills.md` (which lists, for each still, the idea the scene should carry, the last
words spoken by that moment, and the full-size still to open when the sheet is too small to
judge), each scene's world text from `video.json` (so it knows the intended treatment and
fonts), and the minimum text size. Tell it that a caption shows its whole sentence at once, so it must judge timing against
the "last words spoken" column, not against the caption.

Ask it to flag:

- **Generic AI-video tells:** glowing brains, blue circuit boards, robots, sparkle icons,
  floating gradient blobs, lens flares, "futuristic" HUD furniture with no meaning.
- **Scenes whose world does not carry the idea**, or that would be unreadable without the
  voiceover.
- **Look-alikes:** any two scenes that look alike. Apply the blur test: ignoring what the objects
  are, do two scenes share the same way of drawing (flat fills, rounded cartoon outlines)? The
  open and close may match each other; no other pair may.
- **Readability:** text that is small, low in contrast, cramped, cut off, or under the caption.
- **Wrong text:** a label that is misspelt, invented (a plausible fake name or statistic), or
  not in the language variant asked for. Give it the `source/` path and have it check every
  number, name and quotation on screen against the source.
- **Timing sense:** a still that shows an outcome the voice has not reached yet.
- **Broken build:** blank scenes, default serif type where a display font was meant, elements
  piled in a corner.

Output: a verdict per scene (pass / fix, with the reason). Fix each "fix" or consciously keep
it, rerun `assemble.py`, take new stills, and check the fixed scenes again yourself. A second
subagent review is not needed for small fixes, or for a small change the user asks for after
seeing a render; it is needed if a scene was rebuilt in a new world.

The measured checks (`audit.py` and the engine check inside `assemble.py`) come before this
review and are not replaced by it: text size, contrast and overflow are measured, not judged
by eye.
