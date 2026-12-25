# nullui

One empty page. Type what you want and the page becomes the answer, built from real content.

Read `PLAN.md` for the whole plan, and `docs/` for the experience, design, protocol and model strategy.

## Run it

```
npm install
NULLUI_FIXTURES=1 npm start     # sample web data, works offline
npm start                       # live web data
npm run desktop                 # the same thing in a desktop window
```

Then open http://127.0.0.1:4747 and type. Try `cat video`, `next`, `weather this weekend`, `anything important today?`, `dana`, `anything from mom?`, `reply that I'll be there sunday`, `what's on this week`, `dentist tuesday 3pm`, `what is wabi-sabi`, `compare the three best e-ink tablets`, `18% of 240`, `5 miles in km`, `make it darker and bigger`, `what do you know about me`, `status`, `back`.

To prefer sites that publish a manifest: `NULLUI_SITES=https://a.example,https://b.example npm start`.

To connect a model for prompts the rules cannot place:

```
NULLUI_MODEL=claude-code npm start                                         # your own Claude Code
NULLUI_MODEL_URL=http://localhost:11434/v1 NULLUI_MODEL=<name> npm start   # any open-weight model behind an OpenAI-style API
```

## Test it

```
npm test             # types, plus core unit tests
npm run e2e          # the demo script in a real browser, against fixtures
npm run e2e:desktop  # the Electron shell, and the browser extension in Chrome
npm run eval         # score the intent parser on the prompt set
npm run live         # run every recipe against the real sites and record what they return
```

## What works, and how far it was checked

| Piece | State |
|-------|-------|
| Empty page that takes keys with no click, IME-safe | Tested in Chrome and Electron |
| Tiered resolution: view and cache, then rules and recipes, then a model | Tested |
| Speculation while typing | Tested |
| Patterns: answer, decide, watch, track, agenda, compose, read, results | Tested, and checked by eye from screenshots |
| Web search results for anything else, with a cited summary when a model is connected | Tested against a hand-written fixture and a stub model. An injection test passes. **Never run against the live search site or a real model** |
| Design gate | Tested |
| Rule parser accuracy (`npm run eval`) | 50 of 50 on the prompts it was tuned on. 15 of 20 on held-out prompts it was never tuned on |
| Actions with undo, mail held for the undo window | Tested |
| Learning a rephrase after a miss | Tested |
| Restyle by prompt, kept across views | Tested |
| Profile inspector with forget and undo | Tested |
| Sums and unit conversions, computed on the device | Tested |
| `status` view: what is connected and what is sample data | Tested |
| Fresh clone to first answer | Checked once by hand |
| Phone-width layout | Checked by eye from screenshots at 390px. Not tried on a phone |
| Live recipe check (`npm run live`) | Its verdicts are tested. From the build workspace every site reads as unreachable, so **it has not yet reached a live site** |
| Arrival and pointer-lean motion | Checked by eye from frames captured mid-motion |
| Recipes as data (`commons/recipes`), with a validator that rejects code, plain http and unknown keys | Tested |
| Video, weather and reference recipes | Tested against hand-written fixtures only. **Never run against the live sites** |
| Site manifest reader (`/.well-known/nullui.json`), asked before any recipe | Tested over real http against a local fixture site, including a hostile manifest |
| Browser connection: extension in `apps/extension`, paired automatically, fetches pages inside the user's signed-in session | Tested in real Chrome against the fixture site's login-protected page. **Never run against a real account or a real site**, and not yet used for mail or calendar |
| Mail and calendar | **Sample data only.** Every such view says so in its footer |
| Open-weight model adapter | Tested against a stub. No real model run |
| Claude Code adapter | One live attempt in the build workspace returned nothing. Unverified |

## Not built

Mail and calendar through the browser connection. Recipe learning by a model. Comparison tables. Shopping. Voice. The shared library and site manifest reader. Onboarding and packaging. Milestones 5, 6 (real accounts), 8, 9 and 10 in `PLAN.md`.

## Layout

```
packages/schema   the shapes: Intent, ViewSpec, Action
packages/core     parser, router, recipes, design gate, store, model adapters
packages/ui       the canvas and the hand-designed patterns
apps/server       local server that streams views
apps/desktop      Electron shell
apps/extension    browser connection: load it unpacked in Chrome, then open the canvas there to pair
commons/recipes   site recipes as data
fixtures          hand-written site responses for tests
evals             the demo script as browser tests
```
