# Roadmap and standing review

Each work session starts here. Ask the four questions, do the top unblocked item, update this file, commit.

## The four questions

1. What can I do now to bring this product into reality?
2. How close is it?
3. What is missing?
4. What is too much?

## Review, 26 Dec 2026

**How close.** The product loop is real: an empty page, a typed prompt, a designed answer, an action with undo, and learning from use. The connection to the user's own browser works against a test site. What stands between this and a product someone could use daily is real data. Nothing has yet touched a live site or a real account. I would put it at a convincing demo and roughly a third of the way to the prototype defined in `PLAN.md`.

**What is missing, in order of how much it blocks.**

1. Live verification of the four recipes. Blocked on network access to the sites.
2. Real mail and calendar through the browser connection. Needs recipes for one mail and one calendar provider, and the owner at their machine.
3. A model in the loop: intent parsing measured on an eval set, then recipe writing for unknown sites. Blocked on a working model adapter.
4. Research and comparison views with cited sources and quarantined extraction.
5. The eval set of fifty prompts, so every change is scored.
6. Onboarding: installer, extension install prompt, first run.
7. Voice.

**What is too much.**

- Four planning documents overlap. Fold `EXPERIENCE.md` craft rules into `DESIGN.md` once the design settles.
- The sample mailbox is doing the job real accounts should. It stays only until item 2 lands, then moves to tests.
- The manifest protocol is ahead of need. No real site publishes one. Keep the reader, add nothing to it until a real site is interested.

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
