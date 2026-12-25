# Nullui: plan from zero to working prototype

Nullui is a browser shell with no visible browser. The user types or speaks, and Nullui builds the interface for that request out of real web content, using the user's own logged-in sessions. The prompt is the only constant.

This plan covers the prototype: one user, one desktop machine, real accounts.

Build status is in `README.md`. Companion documents: `docs/DESIGN.md` (the look and the interaction model), `docs/EXPERIENCE.md` (the user's journey, the intent-first stance, craft rules), `docs/PROTOCOL.md` (the site protocol and the shared Commons), `docs/MODELS.md` (owned models against plug-in models).

## 1. What "working prototype" means

The prototype is done when this script runs end to end on a real machine, with no step faked.

| # | Prompt | Result | Time to first useful pixel |
|---|--------|--------|----------------------------|
| 1 | `cat video` | A video is playing | under 1 s warm, under 2.5 s cold |
| 2 | `next` | The next result plays | under 500 ms |
| 3 | `weather this weekend` | Forecast view for the user's location | under 1 s |
| 4 | `anything from mom?` | Mail view filtered to that sender | under 2 s |
| 5 | `reply that I'll be there sunday` | Draft shown, sent only after confirm | under 2 s to draft |
| 6 | `what's on this week` | Calendar view | under 2 s |
| 7 | `dentist tuesday 3pm` | Event preview, created only after confirm | under 2 s |
| 8 | `compare the three best e-ink tablets` | Research view with cited sources | first content under 3 s, complete under 30 s |
| 9 | `show me goofy skibidi toilet memes` | A media wall in the format this user prefers | under 2 s |
| 10 | `make it darker and bigger` | The current view restyles and the change persists | under 1 s |
| 11 | `order more of the coffee I bought last time` | Cart prepared, then handed to the real checkout page | n/a |
| 12 | A prompt nothing supports | An honest generated view or the original site, never invented data | under 3 s |

Time targets are goals to measure against, not measurements.

## 2. Design rules

0. **Answer the intent, not the app.** Resolve each request at the lowest rung of the answer ladder in `docs/EXPERIENCE.md`: say it, offer the decision, show a working surface, hand over the real page.
1. **Real data, generated presentation.** The model chooses and arranges. It never invents content, numbers or results.
2. **The model is the slow path.** Every request first tries routes that need no model call.
3. **Pay for each site once.** Anything the model works out about a site is saved as a recipe and reused.
4. **The same intent gives the same view.** Generated views are cached, and user edits stick.
5. **Side effects need a gesture, and get an undo.** Nothing is sent, created or bought unless the user presses it on the artifact itself. Reversible actions then run at once with Undo, and mail is held for the undo window. Irreversible ones, such as a purchase, hand over to the real page.
6. **Web content is data, never instructions.** Text from a page cannot steer the model that holds the user's accounts.
7. **Every view links to its source.**
8. **The model selects, it does not design.** Views are hand-designed patterns filled by the model and checked by a design gate in code.

## 3. Architecture

Electron, TypeScript throughout. Electron gives Chromium webviews with persistent sessions, network interception, and first-class Playwright testing. Tauri was the alternative. It was rejected for the prototype because the system webview gives less control over hidden pages.

```
 ┌──────────────── renderer (the canvas) ────────────────┐
 │  prompt bar  ·  view renderer  ·  component registry  │
 └───────────────▲───────────────────────┬───────────────┘
        ViewSpec stream                 events, prompts
 ┌───────────────┴───────────────────────▼───────────────┐
 │ core (main process)                                   │
 │  router → resolvers → composer        predictor       │
 │  recipe store · view cache · event log · profile      │
 └───────┬───────────────────┬───────────────────┬───────┘
   harvester pool        model providers      SQLite
   (hidden webviews,     (pluggable)          (local)
    user's sessions)
```

### Packages

| Package | Job |
|---------|-----|
| `packages/schema` | The shared types below, with runtime validators |
| `packages/core` | Router, resolvers, composer, predictor, stores. No Electron imports, so it can run on a server later |
| `packages/harvest` | Hidden webview pool, recipes, extraction |
| `packages/models` | Model provider interface and adapters |
| `packages/ui` | Component registry and view renderer (React) |
| `apps/desktop` | Electron shell |
| `apps/web` | Thin web client that talks to a remote core. Later milestone |
| `evals/` | Prompt set, fixtures, latency and quality harness |

### Core data shapes

Everything in the system is one of these six.

- **Intent**: what the user wants. `{ verb, object, constraints, target?, refersToView? }`. Verbs come from a closed set: `watch, listen, read, find, compare, message, schedule, buy, make, navigate, adjust`.
- **Plan**: an ordered list of resolver calls that can satisfy an Intent, with a fallback chain.
- **Resource**: typed real data with provenance. `{ kind, data, sourceUrl, fetchedAt, recipeId? }`. Kinds: `video, article, thread, message, event, product, place, image, table, answer`.
- **ViewSpec**: a tree of registry components bound to Resources, plus theme tokens. Declarative JSON, streamable, cacheable.
- **Action**: a side effect with a preview. `{ kind, target, payload, risk, confirm: required | none }`.
- **Event**: one row in the local log. Prompt, intent, view shown, dwell, clicks, corrections, abandonment. Every model call is also logged as a training-ready record.

## 4. Resolving a prompt

Each prompt walks down these tiers and stops at the first that answers.

| Tier | Budget | What runs | Model call |
|------|--------|-----------|------------|
| 0 | 50 ms | View cache hit on intent signature. Follow-ups on the current view (`next`, `bigger`) | none |
| 1 | 300 ms | Local intent classifier, then a known recipe (video search, weather, mail filter) | none |
| 2 | 1.5 s | Small model parses the intent, then recipes run in parallel | small |
| 3 | 3 s to first pixel | Large model plans and composes a new view from fetched Resources | large, streamed |
| 4 | 30 s, with progress shown | Agent drives a hidden webview on a site with no recipe, then writes the recipe | large, multi-step |
| 5 | n/a | Live tile: the real page, cropped and themed, when a surface cannot be rebuilt | none |

### How content is reached

1. **Public APIs and embeds** where they exist and are free.
2. **Harvesters.** Two kinds share one interface. The **browser connection** is a companion extension in the user's existing browser, which works inside the sessions the user already has and needs no new logins. It is the default, because some providers, Google among them, refuse sign-in inside embedded app frameworks. **In-app harvesters** are hidden webviews with a persistent session, used for public sites and when no browser is connected. Either kind loads the real site. Nullui reads the page's own JSON responses through network interception, and falls back to the DOM. Because the session is the user's, the site sees its own logged-in user.
3. **Recipes.** A recipe is a small saved program per site and task: URL template, which response or selector holds the data, and how to map it to a Resource. The model writes a recipe the first time, tests validate it, and later requests replay it with no model call. A recipe that fails validation is marked stale and regenerated.
4. **Live tiles.** Video players, checkout, DRM content and CAPTCHAs are never rebuilt. The real element is shown inside the generated view.

Logins happen in a visible real page that the user types into. Nullui never sees or stores a password.

## 5. Making it feel instant

- **Speculate while typing.** After each debounced keystroke, the predictor ranks likely intents. The top one or two start resolving before Enter. Wrong guesses are discarded.
- **Skeleton first.** The router picks a layout in tier 1, so a frame renders before any data arrives.
- **Stream the ViewSpec.** Components mount as their JSON arrives.
- **Warm pool.** Harvesters for the user's top sites stay loaded and logged in.
- **Two model sizes.** A small fast model for intent parsing, a large one only for new compositions.
- **View cache.** Keyed by intent signature. A repeat request re-binds fresh data to a stored ViewSpec.
- **Idle work.** Mail digest, calendar and frequent feeds refresh in the background.
- **Recipes over reasoning.** The share of prompts answered below tier 3 is the main number to push up.

## 6. Interface

- Boot shows an empty screen and a caret. Nothing else.
- The prompt bar is always reachable with one key. Voice uses the platform speech API first.
- A prompt acts on the current view when it refers to it. Otherwise it replaces the view. Back and forward work across views.
- Component registry, first set: `Player, MediaWall, Article, AnswerWithSources, List, Table, Compare, Thread, Compose, Agenda, EventCard, Map, ProductCard, Form, LiveTile, Confirm`.
- Theme tokens (density, scale, palette, type) are part of the ViewSpec. `make it darker` edits tokens and saves them against that intent.
- Long-tail requests the registry cannot express get a model-written component in a sandboxed frame with no network and no access to sessions.

## 7. Prediction

Prototype scope is one user, so everything below runs locally.

- **Event log** records every prompt and what the user did with the result.
- **Profile** is derived from the log: preferred sources per topic, preferred formats, vocabulary, time-of-day habits, frequent contacts.
- **Archetypes.** A small set of seeded priors (for example short-form video first, long-read first) gives a new user sensible defaults. The profile moves away from the prior as evidence arrives.
- **Uses.** Intent expansion (what this user means by a vague prompt), result ranking, layout choice, speculation targets.
- **Inspect and erase.** A `what do you know about me` prompt opens the profile. Any item can be deleted.

Cohort learning across users (regional trends, shared archetypes) is designed but not built. The intended shape is on-device aggregation that uploads only noised counts above a minimum cohort size. It needs a server and real users, so it is out of prototype scope.

## 8. Models

One interface, `ModelProvider { parseIntent, plan, compose, extract }`, with these adapters.

| Adapter | Who pays | Status |
|---------|----------|--------|
| `fixture` | nobody | Recorded responses for tests |
| `claude-code` | The user's Claude plan, through Claude Code installed on their machine (`claude -p`) | Works for a user running it on their own machine |
| `chatgpt` | The user's ChatGPT plan through Sign in with ChatGPT | Supported by OpenAI for participating apps. Needs a client ID from OpenAI |
| `api-key` | The user's API key (Anthropic, OpenAI, xAI, OpenRouter) | Always available |
| `local` | nobody | Ollama, for intent parsing |

Constraints found on 2026-12-26:

- Anthropic's terms do not allow a third-party product to offer Claude.ai login or to route requests through plan credentials for its users. A shipped Nullui therefore cannot have a "sign in with Claude" button. The `claude-code` adapter is the user running their own Claude Code, which is ordinary use of that tool. Check the terms again before distributing it.
- OpenAI runs an official programme that lets Plus and Pro subscribers spend their plan inside approved apps.
- Grok subscriptions were not checked. Assume API key only until verified.

## 9. Safety

- **Quarantined extraction.** Page text is processed by a model call with no tools and no account access. The planner only ever sees the structured Resource that comes out.
- **Confirm gate.** Actions are typed. Anything with `risk` above read-only renders a `Confirm` component, and only a real user click releases it. The gate is code, not a prompt instruction.
- **No credential handling.** Passwords, card numbers and verification codes are typed by the user into the real page.
- **No detection bypass.** Harvesters are the user's browser. Nullui does not solve CAPTCHAs, fake fingerprints or strip paywalls. When a site challenges, the live tile shows the challenge to the user.
- **Sandboxed generated code.** No network, no session, strict content security policy.

## 10. Milestones

Each milestone ends with a Playwright test driving the real Electron app, and a recorded demo.

| M | Deliverable | Exit test |
|---|-------------|-----------|
| 0 | Monorepo, schema package with validators, CI, Electron shell that boots to an empty prompt | App launches, prompt accepts input, schema tests pass |
| 1 | View renderer and first six components, driven by hand-written ViewSpecs | Each component renders from a fixture ViewSpec |
| 2 | Router tiers 0 and 1, video and weather recipes, `Player` with live tile | Script rows 1 to 3 pass |
| 3 | Harvester interface with both kinds: in-app pool and browser-connection extension. Network interception, recipe format, recipe validator | A recipe replays against a recorded site and yields valid Resources through each kind |
| 3b | Design system, the eight patterns, design gate | Every fixture ViewSpec passes the gate. A deliberately bad ViewSpec is repaired or rejected |
| 4 | Model provider interface, `fixture` and `claude-code` adapters, streaming composer | A new prompt produces a streamed, valid ViewSpec |
| 5 | Search and research flow with quarantined extraction and citations | Script row 8 passes. An injected instruction in a fixture page has no effect |
| 6 | Mail and calendar through harvesters, `Compose`, `Agenda`, confirm gate | Script rows 4 to 7 pass. No action fires without a confirm click |
| 7 | Event log, profile, archetype priors, speculation while typing, view cache, theme persistence | Script rows 9 and 10 pass. Repeat prompts hit tier 0 |
| 8 | Recipe learning: the agent explores an unknown site and saves a recipe. Capsules for walled functions. Local Commons store with seeded entries, manifest and WebMCP readers | A site with no recipe gets one, and the second request skips the model. A fixture site with a manifest is used without a recipe |
| 9 | Shopping handoff, voice input, profile inspector, `api-key` adapter | Script rows 11 and 12 pass |
| 9b | Onboarding: download page, installer, one-question setup, first-run canvas | A clean machine goes from installer to first answered prompt with one click of consent |
| 10 | Latency pass against the table in section 1, eval run, packaging | Full script passes on a clean machine. Latency report committed |

After the prototype: the hosted Commons registry with proposals and staged release, owned models per `docs/MODELS.md`, `chatgpt` adapter, web client against a hosted core, mobile, cohort learning, and a site-owner programme (a manifest a site can publish to hand Nullui clean data in exchange for attributed traffic or payment).

## 11. Testing and measurement

- **Fixtures.** Each recipe is tested against recorded network responses, so tests run offline and stay stable.
- **Live smoke tests.** A small set runs against real sites to catch drift. These need network access to those sites.
- **Eval set.** Fifty prompts across the eleven verbs. Each is scored on correct intent, real data, valid ViewSpec, and time per tier.
- **Latency.** Every request logs time per tier. The report states what limited each number.
- **Injection suite.** Fixture pages carry hostile instructions. The test fails if any Action results.

## 12. Risks

| Risk | Effect | Response |
|------|--------|----------|
| Sites change markup or block automation | Recipes break | Validation on every replay, automatic regeneration, live tile fallback |
| Model latency | Tier 3 feels slow | Push traffic down to tiers 0 to 2. Measure the share weekly |
| Mail and calendar DOMs are hostile to parse | Milestone 6 slips | Prefer intercepted JSON. Fall back to the official API with the user's own OAuth client |
| Subscription terms change | An adapter stops being allowed | The provider interface isolates this. `api-key` always works |
| Dynamic UI confuses users | People bounce | View cache, stable layouts per intent, visible source link |
| A wrong action on a real account | Loss of trust | Confirm gate in code, quarantined extraction, injection suite |

## 13. What the build needs from the owner

- Network access from the build workspace to the hosts listed in the hand-off message, for Electron binaries and live smoke tests.
- A decision on which model adapter to build first. Default: `claude-code`.
- For milestone 6, a live check on the owner's machine with the owner logged in to mail and calendar. This cannot be done from the build workspace.
