# Noodle: the mall's homegrown brain

A 55k-parameter neural language model trained from scratch with numpy. It has no ML framework and no pretrained weights.

- `lexicon.py`: the world (residents, shops, events, hidden temperaments).
- `generate.py`: documented, seeded generator for three line types: gossip text, reactions (`<react> resident event : label`), and friendship changes (`<bond> a b event : up|down|same`). Reaction and bond labels are sampled from known probability rules, so the Bayes-optimal ceiling can be computed. 8 (resident, event) pairs are held out of training entirely.
- `brain.py`: model (6-token window → 24-d embeddings → 128 tanh → softmax), hand-written backprop, Adam, and export to base64 float32 JSON.
- `train.py`: trains, keeps the best epoch by validation loss, and writes `public/brain/noodle.json`, the training log, and the Python/TS parity fixture.
- `relay.py`: copy-or-mutate retelling and the drift metric, with the same PRNG (mulberry32) as the TypeScript side.
- `evaluate.py`: 3 seeds vs unigram/bigram/trigram (interpolated absolute discounting), majority class, a count-table baseline, and the Bayes ceiling. Also measures rumor drift by temperature.
- `export_corpus.py`: ships the (shuffled) synthetic corpus to `public/brain/corpus.json` for the browser Training Gym and Evals window.
- `test_ml.py`: generator determinism, bit-identical training with a fixed seed, loss decreasing, finite-difference gradient check, PRNG known values, and the drift metric.

Results: `docs/EVALS.md`.
