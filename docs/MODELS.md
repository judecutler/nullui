# Models: build our own, plug in others, or both

Short answer: both, in a specific split. Nullui should own small specialised models for the fast, frequent work, and let users plug in a frontier model for the hard, rare work. Training a general model that competes with frontier models is not feasible for this project.

All cost and quality figures here are estimates from general knowledge, not measurements.

## The work, by difficulty

| Job | Frequency | Needs | Best served by |
|-----|-----------|-------|----------------|
| Parse a prompt into an Intent | Every prompt | Under 100 ms, private, cheap | Own small model, on device |
| Rank and personalise results | Every prompt | Under 50 ms, uses the local profile | Own classical ranker, on device |
| Fill a known pattern with Resources | Most prompts | Under 500 ms, valid ViewSpec every time | Own fine-tuned mid-size model with schema-constrained output |
| Extract Resources from a page with a recipe | Frequent | No model at all | Code |
| Write a new recipe for an unknown site | Rare | Reasoning over messy pages | Frontier model |
| Plan a multi-step task or research question | Rare | Breadth, judgment | Frontier model |
| Generate a capsule | Rare | Strong code generation | Frontier model |

## Option A: train a general model from scratch

Not feasible. It needs research staff, very large compute budgets and years, and the result would trail the models users can already plug in.

## Option B: fine-tune open-weight models for narrow jobs

Feasible, and the right long-term core.

- **Intent parser.** A small open model fine-tuned on prompt-to-Intent pairs. Small enough to ship inside the app and run on a laptop.
- **Composer.** A mid-size open model fine-tuned to emit ViewSpecs, with decoding constrained to the schema so output is always valid. Runs on a capable laptop or a hosted endpoint.
- **Cost.** A fine-tuning run of this kind costs from tens to a few thousand dollars in compute. The real cost is data and evaluation, not training.
- **Data.** Tens of thousands of good examples per job. Sources: the eval set, synthetic prompts, and opted-in traces from real use. User corrections are the most valuable signal.
- **Quality.** On these narrow jobs a tuned small model can match a frontier model, and it wins clearly on latency, cost and privacy. On open-ended reasoning it loses.

One constraint to check before starting: major providers' terms restrict using their models' outputs to train competing models. Training data should come from user corrections, open-weight teacher models, and human-written examples, unless a provider's terms clearly allow otherwise.

## Option C: plug-in frontier models only

Works on day one and is how the prototype runs. Its limits are the reason for Option B: every prompt costs the user plan usage, latency has a floor of about a second, and Nullui depends on terms that can change.

## Open-weight models now

The prototype has an adapter for any server that speaks the OpenAI chat API, which covers Ollama, llama.cpp, LM Studio and vLLM. That makes Qwen, Llama, DeepSeek and Kimi models usable today as the intent parser, with no fine-tuning, by setting two environment variables. Which model is best for this job is a measurement, not a choice: run the eval prompts through each candidate and compare accuracy and latency. That run has not happened yet, because the build workspace could not download model weights.

## Recommendation

1. **Prototype.** Plug-in models for everything. Log every model call as a training-ready record from day one: input, output, whether the user accepted or corrected it.
2. **After a few thousand real traces.** Train the intent parser. Ship it in the app. Measure it against the plug-in model on the eval set, and switch the default only if it matches.
3. **After that holds.** Train the composer. Now most prompts need no external model.
4. **Always.** Keep the plug-in slot for recipe writing, planning, research and capsules. Users with no subscription get a working Nullui from the owned models, and a hosted frontier option can be sold later.

The end state: Nullui works out of the box on its own models, and gets more capable when the user connects a stronger one.
