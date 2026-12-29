# How the app looks, and why

One person uses this every day to put thoughts in, find them again, and see what the AI agents need. Every rule serves that.

## The marker

Yellow (`--marker`) means one thing: **this is waiting for you**. It marks what an agent needs, and the count beside Agents in the menu. Never use it for decoration, selection, search hits or new features. If it's on screen, there's something to do.

## Colour

- A deep green frame holds the menu. Content sits on plain paper, with no cards around lists.
- One accent, the same green, for links, the main button and focus.
- Kinds of note have colours **on the graph only**, where colour carries the meaning. Everywhere else a small line icon says the kind.
- Use the names in `styles.css`, never a raw colour in a component. Check light and dark.

## Type

- Atkinson Hyperlegible Next throughout. It was drawn so similar letters and numbers can't be mistaken, which suits names and dates.
- Sizes: 15 for details, 16 for the interface, 17 for reading, 18 for section headings, 32 to 36 for the page title. Nothing under 13.
- Sentence case. No capitals for labels, no small label above a heading, no italics for emphasis.

## Layout

- Lists are rows on the page, and the whole row opens the note. Space separates groups; lines are only for the edge of a region.
- A box means you can type in it, or that it interrupts you. Never put a box in a box.
- Reading text stays under 68 characters a line.
- Phones get a bar of at most five items at the bottom. From 860px it becomes the side menu.
- Things you tap are at least 44px high on a phone, or 32px in the wide-screen menu.

## Behaviour

- Show a button when it can do something, rather than a faded one.
- Say a thing once on a screen. The note page leaves out a Relations list when Connections already shows it.
- Every list has words for when it's empty, and every failure says what to do next.
- Movement is limited to a short colour change on buttons, and none if the device asks for less motion.
- The curved branches beside a note are the app icon and the graph in miniature. They belong to Connections.

## Checked against

The review that led here used five public design skills: [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), [Taste](https://github.com/Leonxlnx/taste-skill), [Impeccable](https://github.com/pbakaus/impeccable), [Hallmark](https://github.com/Nutlope/hallmark) and [Unslop](https://github.com/heydamir/unslop) (CC BY 4.0). None of their code or text is in this repository.
