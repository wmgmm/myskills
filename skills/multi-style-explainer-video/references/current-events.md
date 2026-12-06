# News, current events and "top N" requests

Read this when the video is about something happening now ("today's top stories", "this
week in...", a breaking event), or about real named people. The usual rules still apply; these
are added.

## Facts

- **Nothing from memory, not even background.** Who holds an office, what a law says, how a
  case ended: all of it may have changed. Every fact comes from a page read today.
- **Fetch with the script**, so the page and the time are saved:
  `python3 S/scripts/extract_source.py <web address> [more addresses]`. It writes the page and
  its readable text into `source/`, and `source/INDEX.md` records when it was fetched and the
  date the page gives for itself. A page "dated UNKNOWN" must be opened and its date found: a
  search result months old can read like today's story.
- **Two outlets for each story** where possible, and prefer the outlet's own report to a
  summary of it. If a site refuses the download, use another outlet. Do not work around a
  paywall or a refusal.
- In `source/notes.md`, for each line of the script that states a fact: the passage it rests
  on, the file it is in, the web address, the page's date and when you fetched it.
- **Just before the final render of a developing story, fetch the pages again** and compare.
  If something changed, tell the user before rendering.

## Choosing ("top 3", "the biggest", "the latest")

A ranking needs a rule, and the rule is the user's to accept. Pick one that can be checked,
state it at gate 1, and show it on screen. For example: "the first three stories on the BBC News
front page at 14:58". Say what the rule left out ("most read would have given a different
third story"). Numbering the items on screen and aloud is right for a list request, despite the
general advice against "first, next, last".

## Wording

- **Say the day and date**, not "today" or "this morning": the video will be watched later. Put
  an "as it stood on <date and time>" line and the sources on the closing card.
- **Attribute.** "Reports say", "the BBC reports", "the minister told the programme". Keep the
  source's own verb: "could" is not "will", "is investigating" is not "has found".
- **Convictions, charges and allegations use the source's exact terms.** Leave out links the
  source does not confirm. Never add your own inference ("so the convictions stand").
- **Politics:** give each side in its own words, labelled as theirs, and do not let a joke take
  a side.
- **Names:** name a person only when they are the story or hold public office in it. Otherwise
  describe the role ("the committee chair").

## Tone

The format is witty by default, and some stories must not be. Where a story involves death,
serious crime, abuse, disaster or grief:

- tell it straight: no joke, no pun, no playful world;
- give it a plain, quiet world (a typed page, a plain card) and slow, simple movement;
- say at gate 1 which scenes are told straight and why. A film may mix light and plain scenes;
  put a beat of stillness between them.

If every story is of this kind, say so and offer a plain bulletin in place of the witty format.

## Reviews

Tell the storyboard and script reviewers to open the saved pages in `source/`, not only
`notes.md`, to check each stated fact against them, and to list the files they read. Ask the
script reviewer two more questions: is anything stated more firmly than the source states it,
and is any line unfair to a named person? Give the visual reviewer the `source/` path as well
and have it check every number, name and quotation on screen.
