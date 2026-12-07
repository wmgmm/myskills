# Lab order: a skill for Claude Code

Give Claude a science shopping list and get back an Excel order sheet. Claude looks each item up on three UK school
suppliers (Better Equipped, Scientific Laboratory Supplies and Philip Harris), in your own Chrome so you can watch.
The skill's code then picks the cheapest sensible basket, delivery included, and writes the sheet.

It only looks things up. It never signs in, never adds to a basket and never orders.

## Install

**From the marketplace (recommended).** In Claude Code:

1. Run this command:

   ```
   /plugin install lab-order --marketplace wmgmm/myskills
   ```

2. Press `y` when Claude Code asks to add the marketplace.
3. Ask for an order (see below).

**By hand, if you have the folder as a download or a zip.**

1. Make sure you have the folder `lab-order`, with `SKILL.md` inside it.
2. Move that folder into your Claude Code skills folder: `~/.claude/skills/`
3. Start Claude Code and ask for an order (see below).

No other skill or plugin is needed.

## What your computer needs

- **Claude Code** with the **Claude in Chrome** extension connected.
- **Node.js 22 or newer** (https://nodejs.org).
- **Internet on the first run**, to install the skill's `lab` command. Claude does this for you.

Tested on Ubuntu. macOS and Windows have not been tested.

## Ask for an order

> Can you price these for me? 2 x copper sulfate 500 g, 30 x beaker 250 ml, universal indicator 500 ml

> Use your judgement and sort out the order in Spring order.xlsx in my Downloads

> Order again, same as the spring list, and also check Timstar (timstar.co.uk)

Claude asks at most three short questions at a time, shows one line per item as it goes, and finishes with the
path of the order sheet in `~/Documents/Lab orders`.

## Where your data is kept

Your lists, saved prices, preferences and supplier settings live in `~/lab-orders`, outside the skill, so an update
of the skill does not touch them. On the first order Claude asks for the name and delivery address to print on the
sheet. Edit `config/` and `suppliers/` in that folder to change the rules, the budget code or the suppliers.

## Good to know

- Prices are read from public web pages on the day and reused for 14 days. Check the sheet before you order.
- Regulated items, such as explosives precursors, are always held back for you to confirm. The starter list is in
  `config/restricted.yaml`; keep it in line with CLEAPSS guidance and your school's policy.
- A supplier that shows a "verify you are human" check is skipped, never worked around.
