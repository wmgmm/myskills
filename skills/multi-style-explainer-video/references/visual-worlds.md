# Visual worlds

Every scene gets its own world: its own ground, type, drawing style, way of moving, and wit.
This is the heart of the format.

## What counts as a different world

A world changes at least one of these, and the best change two:

- **the medium**: a game, a printed page, a broadcast, a craft object, a piece of software, a
  physical place;
- **the genre**: noir, game show, nature documentary, silent film, sports replay;
- **the decade**: 1950s textbook, 1980s arcade, 1990s desktop, teletext;
- **the material**: paper, clay, felt, chalk, neon, pixels, ink, wood.

**A new setting is not a new world either.** A lighthouse, a kitchen and a train set all drawn
as tidy flat cartoons with rounded shapes are one style with three backdrops, and the film looks
like a single illustrator's slide deck. This is the commonest way the format fails. Each world
must also change the **treatment**, meaning how the picture is made:

- chunky pixel art on a visible grid, moving in steps;
- cross-stitch or knitting, built stitch by stitch;
- a blueprint or patent drawing: thin white line on blue, no fills, lines that draw themselves;
- chalk on a blackboard, rough-edged (an SVG turbulence filter does this);
- cut paper or felt, layered with soft shadows;
- newspaper print: halftone dots, black ink and one spot colour;
- a typewritten or rubber-stamped document;
- a green or amber text terminal, or teletext blocks;
- neon tube on a dark wall;
- woodcut or linocut: heavy black, rough edges, two colours;
- black-and-white film with grain, a vignette and title cards;
- a board game seen from above; a map with contour lines; a museum label and case.

Test: blur your eyes so the objects vanish. If two scenes would still look alike (same flat
fills, same rounded outlines, same kind of movement), they are the same world. Allow the plain
flat-cartoon treatment once per video at most, usually for the open and close.

A colour swap is not a new world. Neither is a second "screen" scene: a terminal, a code editor,
a dashboard and a phone app read as one world to a viewer. Allow yourself at most one
screen-based world per video unless the screens are from clearly different eras.

## Choosing the world for a concept

Ask what the concept *feels* like, then find a world where that feeling is native:

- Too many warnings to notice the real one: a storm of desktop pop-up windows.
- Who is actually in control: an 8-bit driving game where the car steers itself.
- Something missed because nobody was looking: black-and-white film noir, a detective's desk.
- A rule with three parts: a handwritten recipe card.
- Data left open to everyone: a lighthouse beam sweeping across open crates on a quay.
- Small savings adding up: a coin jar filling.
- Clearing out old material: a library shelf being weeded.

Tests for a good choice:

1. Could the scene be understood with the sound off? The world should do some of the explaining.
2. Is there a natural *action* in that world for each beat of the line (a stamp thumps, a card
   flips, a needle swings)? Worlds with no native action become static slides.
3. Is it different in medium or era from the scenes either side of it?
4. Can it be made convincingly from SVG, CSS and type? Photographic or painterly realism cannot.
   Strong graphic treatments can, and texture is available: SVG filters give grain, chalk and
   paper; patterns give halftone, stitches and scanlines; stepped easing gives pixel movement.
5. Is its treatment different from every other scene's (see above)?

Open on the strongest hook, not a title card. Close on the shared palette with one clear line,
often calling back to the opening world.

## A catalogue to pick from

All of these have been built successfully in this format. Use them as a menu and as a measure
of how far apart worlds should be. Within one user's series, do not reuse a world: keep a
`worlds-used.md` list in the folder that holds their videos and add to it after every video.

**Games and toys:** 8-bit top-down driving game; pixel-art map with a radar sweep; board game
with counters; trading cards; pinball; arcade claw machine; jigsaw puzzle; drawing toy shaken
clean; table tennis rally; fridge word magnets; choose-your-own-adventure book; puzzle book
page; escape room.

**Broadcast and film:** black-and-white film noir with blind shadows; silent film intertitles;
loud TV game show with a spinning wheel; retro quiz show; nature documentary; TV sports action
replay; weather forecast map; cookery show; VHS rewind; teletext page; valve radio being tuned;
magic show stage; theatre, backstage to spotlight.

**Print and paper:** vintage newspaper front page; halftone comic strip; 1950s science textbook;
field notebook; marker on lined paper; handwriting copybook; recipe card; flat-pack assembly
instructions; origami instruction sheet; knitting pattern; tear-off desk calendar; till receipt;
wanted poster; passport stamps; multiple-choice answer sheet; sheet music; library card index;
blueprint; courtroom sketch; subway map; seed packet and garden plan.

**Screens (use sparingly):** build-log terminal; dark code editor with a red squiggle; retro
desktop pop-up storm; bouncing screensaver; green vector cockpit display; phone text thread;
glossy corporate keynote with stat cards; three-panel split screen.

**Places and objects:** airport departures board; airport security scanner; baggage carousel;
air-traffic control tower; bank vault; hotel corridor and key card; post office sorting room;
lighthouse over a harbour; frozen pond with a thin-ice sign; garage; museum exhibit; office
vending machine; hat shop window; tailor's workshop; library shelf; coin jar; vinyl record,
side A and side B; lanyard ID card; detective pinboard with string; mechanical tally counter;
semaphore on a harbour wall; gold panning in a stream; leaky rowing boat; nodding dog on a
parcel shelf.

**Craft and material:** claymation; stop-motion sticky notes; paper craft; oil-paint texture;
cookie cutters on dough; soft 3D shapes passed hand to hand; stained glass; shadow puppets;
embroidered tapestry; snow globe; message in a bottle; photo booth strip; beehive; jukebox;
space mission control.

**Type-led (good for an open or close):** kinetic type with a rubber stamp; scrambled letters
settling into a word; a calm dark card with one line and an underline.

## Writing the world into the storyboard

At gate 1 a few words are enough ("film noir detective desk"). For the build, expand each into
the full `world` text described in `build.md`: ground colour, fonts, every label in quotes, and
which spoken words trigger which action.
