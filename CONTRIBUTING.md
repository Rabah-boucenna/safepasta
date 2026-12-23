# Add a detector

The most useful contribution is a rule for your country, your bank or an API we don't know yet.

1. Add the rule to `src/detectors.js`. The top of that file explains the format.
2. If the value has a checksum, check it in `src/validators.js`. It prevents false alarms.
3. Add a sample to `mustHide` in `bench/corpus.js`, and a harmless lookalike to `mustKeep`. Use made-up values only, never a real key or a real person's data.
4. Run `npm test`, `npm run bench` and `npm run build:web`.

New here? Look for issues labelled [good first issue](https://github.com/Rabah-boucenna/safepasta/labels/good%20first%20issue).

Rules must stay fast on hostile input: avoid nested repetition such as `(a+)+`. The tests check this.

SafePasta has no dependencies and makes no network requests. Please keep it that way.
