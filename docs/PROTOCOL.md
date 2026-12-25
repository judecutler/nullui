# The Nullui protocol and the Commons

Two things make Nullui better over time without more model calls: a protocol that sites can adopt, and a shared library that grows from use.

## Part 1. The cooperation ladder

Every site sits on one rung. Nullui uses the highest rung available and falls to the next.

| Rung | What the site offers | What Nullui does |
|------|----------------------|------------------|
| 4 | A Nullui manifest | Uses declared data and actions directly. Fastest and most reliable |
| 3 | An agent interface (WebMCP capabilities, an MCP server, a documented API) | Maps its tools to Resources and Actions |
| 2 | Structured data (schema.org, Open Graph, oEmbed, feeds) | Reads it into Resources |
| 1 | Only pages | Uses a recipe through the user's own session |
| 0 | Walls around a plain function | Generates the function |

### Rung 4: the manifest

A site publishes `/.well-known/nullui.json`. Draft shape:

```json
{
  "protocol": "nullui/0.1",
  "site": { "name": "Example Video", "brand": { "mark": "/mark.svg", "accent": "#e11" } },
  "resources": [
    { "kind": "video", "intents": ["watch", "find"],
      "search": "/nullui/search?q={query}&cursor={cursor}",
      "item": "/nullui/video/{id}",
      "embed": { "type": "iframe", "src": "/embed/{id}" } }
  ],
  "actions": [
    { "kind": "subscribe", "endpoint": "/nullui/subscribe", "auth": "session", "confirm": "required" }
  ],
  "terms": {
    "attribution": "required",
    "embedOnly": ["video"],
    "sponsored": { "allowed": true, "label": "required" },
    "settlement": { "model": "per-view", "endpoint": "/nullui/settle" }
  }
}
```

Points that matter:

- **Typed Resources.** Responses use the same Resource kinds Nullui uses internally, so there is nothing to extract.
- **Declared Actions.** Each names its auth and whether it needs confirmation. Nullui always confirms side effects regardless.
- **Terms.** The site states what it requires in return: attribution, its own player for media, labelled sponsored slots, or payment per use. This is the hook for reimbursing site owners later.
- **Brand.** A mark and accent, so a source is recognisable inside a generated view.

### Build on what exists

The web is already converging on agent standards, so the manifest should extend them and not compete. WebMCP is a browser-level proposal from Google and Microsoft with a Chrome preview, and W3C is drafting a working group charter around it. Nullui should read WebMCP capabilities and MCP servers natively at rung 3. The manifest then only adds what those lack for this product: typed presentation Resources, brand, and terms.

### Rung 0: generate the function

When a site hides a plain function behind sign-up walls, ad gates or dark patterns, Nullui generates the function. A unit converter, an image resizer, a timer, a PDF merger, a generic puzzle game.

The line: generate functions, never content or identity. Nullui does not recreate a paywalled article, a site's catalogue, or a specific branded game. It builds the generic capability the user asked for.

## Part 2. The Commons

The Commons is the shared library every Nullui draws from. It has four kinds of entry.

| Entry | What it is | Example |
|-------|-----------|---------|
| Pattern | A hand-designed layout for one kind of intent | `decide` with three options and one action |
| Recipe | How to get typed Resources from one site | Search results from a video site |
| Capsule | A generated, self-contained function | A working sudoku, a currency converter |
| Intent map | Phrases to intents, by locale | "goofy ahh" means absurd humour, short video |

Every entry is declarative data. Recipes are selectors, URL templates and field maps. They contain no arbitrary code, because a recipe runs against logged-in sessions. Capsules do contain code and run only in the sandbox with no network and no session.

### How it grows

1. **Local first.** When a user's Nullui writes a recipe, builds a capsule, or the user corrects a view, the result is saved locally and used at once.
2. **Proposal.** If sharing is on, the structural part is proposed to the Commons. The client strips it to structure before it leaves the device: no page content, no account identifiers, no prompts, no URLs with personal parameters.
3. **Automatic checks.** The registry replays a recipe against the public site, runs a capsule's tests in a sandbox, and runs the design gate on patterns.
4. **Independent confirmation.** An entry becomes a candidate only after several unrelated clients arrive at an equivalent result, or use it successfully.
5. **Staged release.** Candidates go to a small share of users. Success is measured by behaviour: the user stayed, did not rephrase, did not correct.
6. **Promotion and decay.** Entries that hold up become defaults. Entries whose success rate drops are demoted and regenerated.

The user who spent twenty minutes correcting a generated game produces a capsule plus a list of corrections. The capsule goes through the steps above. The corrections also become test cases, so the next generation of that kind of capsule starts from a passing state.

### Trust

- Entries are content-addressed, versioned and signed by the registry.
- A recipe can only read. Any entry that triggers an Action goes through the confirm gate like everything else.
- Sites can claim their own entries by publishing a manifest, which then outranks community recipes.
- Sharing is a visible setting. Local learning works fully with sharing off.

### Seeding

The Commons starts with entries built by the team: the eight patterns, recipes for the sites in the prototype script, a dozen capsules for common walled functions, and intent maps for English.
