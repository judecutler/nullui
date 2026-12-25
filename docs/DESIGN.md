# Design and interaction

The look and the interaction model of the canvas. These are commitments, and the code in `packages/ui` follows them.

## Design system

1. **Direction.** Sumi ink on washi paper. Empty space is the main material.
2. **Type.** Shippori Mincho for anything the user reads as an answer or types as a prompt. Zen Kaku Gothic New for running text. IBM Plex Mono for hours and source labels. One modular scale, ratio 1.333.
3. **Colour.** Paper `#f3efe6`, surface `#e9e3d6`, ink `#1b1a17`, muted `#6f695e`, hairline `#d6cebd`, and one accent, seal vermilion `#b8381a`. The dark tone swaps paper and ink and keeps the same six roles.
4. **Depth.** None. No shadows and no cards. Alignment and space group things. A hairline appears only where something is being measured, such as the top of a day in a week.
5. **Signature.** The seal. A small vermilion square marks the single primary action of a view, the way a seal closes a letter. The caret is the same vermilion. Nothing else on the page uses it except the thing the user has chosen.

## Interaction model

1. **The object.** The page. There is no text box, window chrome, menu or sidebar. The user writes on the page and the page becomes the answer.
2. **Direct moves.**
   - Type anywhere, with no click. The words appear as ink. Enter sends them, Escape wipes them.
   - In a scheduling decision, pick a time on the week itself or on its label. The reply rewrites as you choose.
   - A proposed event is a dashed outline in the week. Press it to make it real.
   - A draft is editable where it stands.
3. **Shown, not told.** A forecast is a bar from each day's low to its high on one shared scale, so the warmest day is visibly the tallest. Free time is a gap in a week, not a list of times. The undo window is a line that burns down.
4. **Always visible, and in context.** Always: the answer, its one sealed action, and its source. In context: Undo appears only after an action, and only while it can still work.
5. **Safe to try.** Sending and creating happen at once and can be undone. Mail is held for the undo window before it leaves, so undo is real. Hovering a time lights its place in the week before you commit.

## Keys

| Key | Does |
|-----|------|
| any character | starts a prompt |
| Enter | sends the prompt. On an empty line, presses the seal |
| Escape | wipes the prompt, or leaves a draft |
| ← → | previous and next, while watching |
| Alt ← | back |
| Ctrl/Cmd Z | undo, while the window is open |

## Not built yet

Voice. Dragging an event to move it. Dragging across a week to propose a time. A reduced-width layout for phones.
