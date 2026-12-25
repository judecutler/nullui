# Roadmap and standing review

Each work session starts here. Ask the four questions, do the top unblocked item, update this file, commit.

## The four questions

1. What can I do now to bring this product into reality?
2. How close is it?
3. What is missing?
4. What is too much?

## Review, 26 Dec 2026, end of the first night

**How close.** Everything that can be built and checked without the outside world is in place and tested: the page, eight patterns, tiered resolution, learning, undo, the profile, the design system, recipes as data, the site protocol reader, and the browser connection. None of it has met the outside world. No recipe has run against its live site, no real account has been read, and no real model has answered. So it is still a convincing demo. The distance to the prototype in `PLAN.md` is now mostly contact with reality, not missing code. I would put it at about half.

**What is missing, in order.**

1. `npm run live` on a machine with normal internet, then fixing whatever it reports stale. Expect at least one recipe to need work, since the fixtures were written from memory.
2. The extension loaded in the owner's own Chrome, then one mail and one calendar recipe for their provider. This is the step that makes it theirs.
3. A model connected and scored on the eval set. The rules stop at 75% on unseen prompts.
4. Comparison tables, recipe learning for unknown sites, and generated tools. All three wait on item 3.
5. Onboarding and packaging. Worth doing only after 1 to 3 work.
6. Input on phones. The no-text-box page needs its own answer there.

**What is too much.**

- `PLAN.md`, `EXPERIENCE.md`, `PROTOCOL.md` and `MODELS.md` were written before any code and now overlap `DESIGN.md`, `README.md` and this file. `EXPERIENCE.md` still describes the first, paper-and-ink look in places. Fold them down once the owner has reacted to the running product.
- The site manifest reader has no real site to read. Leave it alone.
- The sample mailbox should move into tests the day real accounts work.
- The stack of sheets behind each slab is decoration that also means something. If it ever gets in the way of reading, it goes first.

**One thing I would change in the plan.** The plan puts the model at the centre. After a night of building, the rules, recipes and patterns carry most everyday prompts with no model at all, in a few milliseconds. The model should be treated as the fallback and the teacher (it writes recipes and fills gaps), and the product should be judged by how rarely it is needed.

## Queue

Unblocked, no owner needed:

- [x] Eval set: 50 dev and 20 held-out prompts, scored by `npm run eval`. Rules alone went from 70% to 100% on dev after tuning, and from 55% to 75% on the held-out prompts, which were never used for tuning. The held-out number is the honest one. The remaining quarter is the model's job.
- [x] Widen the rule parser where the dev set shows misses. It now emits `compare` and `find`, which get an honest miss until research views exist.
- [x] Results view for `compare`, `find` and anything the rules cannot place: real web results, each linked, and a cited summary when a model is connected. A hostile result cannot trigger an action, add a link, or get an uncited sentence shown. Tested with a fixture page that tries. This is not yet a comparison table.
- [ ] Comparison table: have the model extract the same attributes from each result into a `compare` pattern. Needs a working model to be worth building.
- [x] Short events in the week grid carry their title beneath the block.
- [ ] Drag a ghost event to move it. Drag across a day to propose a time.
- [x] Phone-width layout, checked from screenshots at 390px. Not tried on a real phone. The no-text-box input probably will not raise an on-screen keyboard, which needs its own design.
- [x] `npm run live`: runs every recipe against the real sites, reports each as works, stale or unreachable, and records the raw responses. This is the one-minute step that unblocks live verification.
- [x] Sums and unit conversions answered on the device as one line. A converter does not need an interface, so it is an answer, not a capsule.
- [x] `status` shows what is connected and what is sample data.
- [x] A fresh clone installs, builds, starts and answers a prompt. Checked once by hand.
- [ ] Capsules: sandboxed generated functions for things that do need an interface, starting with a timer written by hand as the reference.
- [x] Profile inspector: `what do you know about me` lists what was learned. Each row can be forgotten, or everything at once, with undo.
- [ ] Onboarding page and first-run flow in the desktop shell.
- [ ] Fold the planning documents together.

Blocked on network access (see `README.md` for the host list):

- [ ] Run `npm run live`, replace the hand-written fixtures with what it records, fix any recipe it reports stale.
- [ ] Download an open-weight model and score it on the eval set.

Blocked on the owner being present:

- [ ] Load the extension in their own browser and run the recipes through real sessions.
- [ ] Mail and calendar recipes for their provider.
- [ ] Decide which model adapter to make the default.

## Rules for unattended sessions

- Keep every test green. Commit small. Push to `main`.
- Never claim a piece works beyond how it was checked. Update the table in `README.md`.
- Do not touch real accounts, send anything, or sign in anywhere.
- If the queue's unblocked items are done, review the product against the four questions and write what you find here. Do not invent work to fill time.
