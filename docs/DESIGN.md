# Design and interaction

The look and the interaction model of the canvas. These are commitments, and the code in `packages/ui` follows them.

## Design system

1. **Direction.** White concrete, black type, one signal. Brutalist blocks with the precision of a developer tool.
2. **Type.** Archivo at weights 800 and 900 for anything the user types or reads as an answer, set tight and large. Zen Kaku Gothic New for running text and for Japanese at every weight. IBM Plex Mono, small and uppercase, for hours, sources and other machine facts.
3. **Colour.** True white `#ffffff`, ink `#0a0a0a`, surface `#efefef`, muted `#5a5a5a`, hairline `#dcdcdc`, and one signal, orange `#ff4a14`. The single gradient runs from that orange to amber `#ffb000` and appears only on the thing that is live: the current mark, a chosen time, today, the undo fuse, the wait bar. The dark tone swaps white and ink.
4. **Depth.** Built, never blurred. Things have thickness and cast hard-edged offsets. There are no soft shadows and no rounded corners. One strategy everywhere: the offset.
5. **Signature.** The block. The caret is a block. The one primary action of a view is a solid black block. Events are blocks, a forecast is blocks, and each answer leaves a block behind in the marks.

## Depth and containers

- **The slab.** Every answer arrives in one container with a 2px edge and a solid offset. It swings in from behind the page and leans a couple of degrees toward the pointer, so it reads as an object.
- **Sheets.** The answers before the current one stay stacked beneath it as outlined sheets, up to four deep. Depth is history.
- **Keys.** The primary action and the time choices are raised keys. Pressing one pushes it flat against the slab, and a chosen one stays down.
- **Prisms.** Forecast bars are solid blocks with a lit top face and a shaded side.
- **Lift.** A time under the pointer, or chosen, lifts off the week grid.
- **Width.** Each pattern sets the width of its own slab, and the content fills it. Lists run edge to edge inside. A video fills its slab with no padding.

## Aliveness

The page starts with nothing on it but a caret, and gathers life as it is used.

- **Marks.** Each answer adds one block to a row along the top. Its height shows how far Nullui went for it: short for the cache, taller for rules, tallest for a model. The current one burns orange. Pressing any mark returns to that answer, so the decoration is also the history.
- **Arrival.** A new view lays itself down piece by piece in reading order. Forecast blocks grow from the ground. Rules draw from the left.
- **Response.** A line that leads somewhere inverts to black under the pointer. The action block lifts. A chosen time fills with heat.
- **Waiting.** A bar of heat runs along the bottom edge. No spinner.

Motion respects the reduced-motion setting.

## Interaction model

1. **The object.** The page. There is no text box, window chrome, menu or sidebar. The user writes on the page and the page becomes the answer.
2. **Direct moves.**
   - Type anywhere, with no click. The words appear large and black behind a block caret. Enter sends them, Escape wipes them.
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
| click a mark | return to that answer |

## Not built yet

Voice. Dragging an event to move it. Dragging across a week to propose a time. A reduced-width layout for phones.
