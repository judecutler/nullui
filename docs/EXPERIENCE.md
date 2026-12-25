# The Nullui experience

This document describes what a user lives through, and the rules that keep generated interfaces good. `PLAN.md` describes how it gets built.

## The stance: answer the intent, not the app

An app is a means. When Bob gets an email asking for a call and goes looking for his calendar, the calendar is not what he wants. He wants to know when he can take the call. A week grid is often the clearest way to show that, and Nullui draws one whenever it is. It draws it because it answers the question, never because that is what the original site looks like.

Every request is resolved by walking up this ladder and stopping at the first rung that satisfies the intent.

1. **Do it or say it.** One line. "You're free Tuesday 2 to 4 and Wednesday morning."
2. **Offer the decision.** The smallest thing Bob must choose, with the action attached. Three time chips and a Send button.
3. **Show the working surface.** A week view, an inbox, a comparison table. Only when the task is exploratory or the answer needs inspection.
4. **Hand over the real thing.** The original page, when Bob needs the site itself.

The model must justify each rung it climbs. Nullui never renders rung 3 because that is what the original site looks like.

## Bob's first ten minutes

**0:00. He hears about it.** A LinkedIn post links to nullui.com. The page is the product: an empty screen and a caret. He types a prompt there and it works for public content. A single button below says Download.

**0:40. Install.** The site detected his system, so there is one download. He opens it. No account creation, no email, no tour.

**1:10. One question.** Nullui found his default browser and asks one thing: "Use the accounts you're already signed in to in Chrome?" He clicks Connect. His browser shows its own extension permission prompt, and he accepts.

That is the whole setup. Nullui now works through the browser Bob already uses, so every site he is signed in to there is already signed in for Nullui. Nothing was copied and no password was typed.

**1:30. The canvas.** The window clears to an empty page and a blinking caret. There is no text box and no hint. Any key he presses lands on the page.

**1:35. `cat video`.** A video is playing before he finishes reading the title.

**2:00. `anything important today?`** Three lines. An email from Dana asking for a call next week. A package arriving. A meeting moved to 3. No inbox is drawn.

**2:20. He clicks the Dana line.** Nullui shows her two sentences, a small strip of next week with his meetings as blocks and three open times outlined in it, the same three times as words, and a draft reply. He picks Tuesday. The draft fills in, and he sends. One line confirms the mail and the calendar hold, with Undo beside it. He saw his week because it explained the three options, and nothing more of it than that.

**3:00. `find me a standing desk under 400`.** A comparison of four desks with the two attributes he has cared about in past purchases first. Sources are linked on each.

**Day 3.** He opens Nullui at 8:50. Before he types, the caret sits above one quiet line: his 9:00 call, with a Join button. Nullui learned that this is what he asks for at this hour.

**Day 10.** He types `mom`. Nullui opens a reply to her last message, because that is what `mom` has meant six times out of seven.

### When setup cannot be that clean

- **No supported browser, or Bob declines.** Nullui still works for everything public. The first time a request needs an account, the real sign-in page appears once, Bob signs in, and the session persists.
- **Sites that refuse sign-in inside embedded apps.** Google does this. These go through the browser connection, or through the provider's official sign-in in the system browser. Both are one-time.
- **Expired sessions.** The real sign-in page appears in place, once, then the original request completes.

## Craft rules

The model does not design. It selects and fills. Design quality comes from a system that people built and that code enforces.

1. **A fixed design system.** One type scale, one spacing scale, one grid, a small palette, one motion curve. The model can choose tokens. It cannot invent values.
2. **Patterns, not pixels.** The model picks from a library of patterns that were each designed by hand for one kind of intent: `answer`, `decide`, `compare`, `compose`, `browse`, `watch`, `read`, `track`. A pattern defines hierarchy, density and where the primary action sits.
3. **A budget per view.** One primary action. At most three levels of hierarchy. No element without a job. Every element must trace to a part of the intent, and the validator removes any that do not.
4. **Never cut what people need.** Each pattern lists required affordances that cannot be dropped: source link, undo, back, a way to see more, a way to reach the original.
5. **A design gate in code.** Every ViewSpec passes automated checks before it renders: contrast, hit target size, text length per line, element count, hierarchy depth, overflow. A failing view is repaired or replaced with the pattern default. The user never sees a view that failed.
6. **Stillness.** No spinners where a skeleton fits. No layout shift after first paint. Content arrives into reserved space.
7. **Content is the interface.** Chrome stays out of the way. Real media and real words carry the view.

## Learning from everything

Every prompt, click, dwell, correction, rephrase and abandonment is a signal. A rephrase within ten seconds means the first answer was wrong. An edit to a draft is a lesson in the user's voice. A restyle is a standing preference.

All of it stays on the device and feeds the profile. Section 7 of `PLAN.md` covers the model. `docs/PROTOCOL.md` covers what may be shared, which is structure and never personal content.
