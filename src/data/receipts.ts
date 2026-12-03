/**
 * "Show me the receipts": every claim the UI makes, linked to the test or eval that backs it.
 * tests/receipts.test.ts fails if a referenced file or test title does not exist.
 */
export interface Receipt {
  id: string;
  claim: string;
  where: string; // which window shows it
  evidence: { file: string; test?: string }[];
  /** id of a live check the page can re-run right now */
  live?: 'guard' | 'repair' | 'noodle' | 'gradients' | 'drift' | 'failover';
  caveat?: string;
}

export const RECEIPTS: Receipt[] = [
  {
    id: 'scratch',
    claim: 'Noodle is a language model trained from scratch (no pretrained weights, no ML library) with hand-written gradients.',
    where: 'Brain Lab, Training Gym',
    evidence: [{ file: 'ml/brain.py' }, { file: 'ml/test_ml.py', test: 'test_gradients_match_finite_differences' }, { file: 'tests/trainer.test.ts', test: 'analytic gradients match finite differences' }],
    live: 'gradients',
  },
  {
    id: 'live-train',
    claim: 'The Training Gym really trains in your browser: loss falls from about ln(vocab) as steps tick by.',
    where: 'Training Gym',
    evidence: [{ file: 'tests/trainer.test.ts', test: 'learns: validation loss falls well below the uniform baseline' }, { file: 'src/brain/train.worker.ts' }],
  },
  {
    id: 'parity',
    claim: 'The TypeScript model gives the same probabilities as the Python one it was trained in.',
    where: 'Brain Lab',
    evidence: [{ file: 'tests/brain.test.ts', test: 'next-token probabilities match the numpy model' }, { file: 'tests/fixtures/parity.json' }],
  },
  {
    id: 'beats-baselines',
    claim: 'Noodle beats a majority-class baseline and an n-gram LM; it roughly ties a lookup table on in-distribution reactions.',
    where: 'Evals, Brain Lab',
    evidence: [{ file: 'docs/EVALS.md' }, { file: 'ml/evaluate.py' }, { file: 'tests/stats.test.ts', test: 'baselines reproduce ml/evaluate.py exactly' }],
    live: 'noodle',
    caveat: 'Synthetic data. The lookup table is a strong baseline here by construction.',
  },
  {
    id: 'ci',
    claim: 'Intervals in the eval runner are bootstrap (items) or t-intervals (training seeds), computed in the page.',
    where: 'Evals',
    evidence: [{ file: 'src/core/stats.ts' }, { file: 'tests/stats.test.ts', test: 'bootstrap interval brackets the mean and shrinks with n' }],
  },
  {
    id: 'drift',
    claim: 'Rumor drift is measured (word edit distance + fact retention), and hotter sampling really does drift more.',
    where: 'Rumor Relay',
    evidence: [{ file: 'src/core/drift.ts' }, { file: 'ml/test_ml.py', test: 'test_drift_metric' }, { file: 'tests/stats.test.ts', test: 'drift sweep is deterministic and higher at high temperature' }],
    live: 'drift',
  },
  {
    id: 'order',
    claim: 'Changing the order of the relay chain changes the measured result, deterministically per seed.',
    where: 'Rumor Relay',
    evidence: [{ file: 'tests/town.test.ts', test: 'rumor relay: chain order changes the outcome (same seed, same rumor)' }],
  },
  {
    id: 'failover',
    claim: 'On an outage the router retries with backoff, opens a circuit breaker and fails over to another resident.',
    where: 'Router',
    evidence: [{ file: 'tests/router.test.ts', test: 'fails over to the next resident after retries are exhausted' }, { file: 'tests/router.test.ts', test: 'circuit breaker opens after repeated failures, skips the resident, then half-opens' }, { file: 'tests/town.test.ts', test: 'router trace records every attempt with the breaker state at that moment' }],
    live: 'failover',
    caveat: 'Outages are simulated; the retry, breaker and failover code is the real code path that also serves live API calls.',
  },
  {
    id: 'guard',
    claim: 'The injection guard flags planted instructions with measured precision and recall; held-out numbers are lower than tuning numbers.',
    where: 'Injection Arena, Evals',
    evidence: [{ file: 'tests/guard.test.ts', test: 'meets a minimum bar on the hand-labeled corpus (recall >= 0.85, precision >= 0.85)' }, { file: 'evals/corpora.ts' }],
    live: 'guard',
    caveat: 'Rule-based and tuned on the first corpus; it will miss novel phrasing. That is why the arena exists.',
  },
  {
    id: 'arena',
    claim: 'In the arena, strict mode removes the flagged lines so the simulated intern no longer obeys your flyer.',
    where: 'Injection Arena',
    evidence: [{ file: 'tests/town.test.ts', test: 'arena: your own flyer fools the scripted intern with the guard off, strict mode stops it' }],
    caveat: 'The victim is a scripted (SIM) intern, not a live model.',
  },
  {
    id: 'repair',
    claim: 'Malformed JSON from a model is repaired (or honestly refused) by deterministic code before any re-ask.',
    where: 'Mall (Release Glitch), Evals',
    evidence: [{ file: 'tests/schema.test.ts', test: 'repairs at least 80% of the hand-built malformed corpus correctly' }, { file: 'tests/schema.test.ts', test: 'gives up honestly when there is no JSON at all' }],
    live: 'repair',
  },
  {
    id: 'cost',
    claim: 'Token and cost accounting is per resident, and marks estimated vs simulated usage.',
    where: 'Token Exchange',
    evidence: [{ file: 'tests/cost.test.ts', test: 'ledger aggregates per resident and tracks estimated/simulated calls' }],
  },
  {
    id: 'labels',
    claim: 'Every resident is labelled LIVE, SIM, PASTE-IN, LOCAL BRAIN or CODE; nothing simulated is passed off as real.',
    where: 'everywhere',
    evidence: [{ file: 'tests/town.test.ts', test: 'labels residents honestly' }],
  },
];
