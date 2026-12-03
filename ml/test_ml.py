"""python3 -m unittest ml/test_ml.py  (run from the repo root or ml/)"""
import os
import sys
import unittest

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from brain import Brain  # noqa: E402
from generate import generate  # noqa: E402
from relay import drift, mulberry32  # noqa: E402
from train import train  # noqa: E402


class TestBrain(unittest.TestCase):
    def test_generator_is_deterministic(self):
        a = generate(seed=3, n_gossip=50, n_react=50, n_bond=50)
        b = generate(seed=3, n_gossip=50, n_react=50, n_bond=50)
        self.assertEqual(a, b)

    def test_training_reproducible_with_fixed_seed(self):
        _, _, l1 = train(seed=5, epochs=1, limit=1500, log_every=5, verbose=False)
        _, _, l2 = train(seed=5, epochs=1, limit=1500, log_every=5, verbose=False)
        self.assertEqual(l1["train_loss"], l2["train_loss"])
        self.assertEqual(l1["val_loss"], l2["val_loss"])

    def test_training_lowers_loss(self):
        _, _, log = train(seed=0, epochs=2, limit=3000, log_every=5, verbose=False)
        self.assertLess(log["train_loss"][-1], log["train_loss"][0])

    def test_gradients_match_finite_differences(self):
        b = Brain(12, ctx=3, emb=4, hidden=5, seed=1)
        for k in b.p:
            b.p[k] = b.p[k].astype(np.float64)
        X = np.array([[1, 2, 3], [4, 5, 6]])
        Y = np.array([7, 8])
        _, g = b.loss_and_grads(X, Y)
        for k in ("W1", "W2", "E"):
            idx = tuple(np.unravel_index(np.argmax(np.abs(g[k])), g[k].shape))
            old = b.p[k][idx]
            b.p[k][idx] = old + 1e-5
            lp, _ = b.loss_and_grads(X, Y)
            b.p[k][idx] = old - 1e-5
            lm, _ = b.loss_and_grads(X, Y)
            b.p[k][idx] = old
            self.assertAlmostEqual((lp - lm) / 2e-5, g[k][idx], places=5)

    def test_mulberry32_known_values(self):
        r = mulberry32(42)
        self.assertEqual([round(r(), 10) for _ in range(3)], [0.6011037519, 0.4482905590, 0.8524657935])

    def test_drift_metric(self):
        d = drift("chip said 12 pagers vanished", "chip said 12 pagers vanished")
        self.assertEqual(d["drift"], 0.0)
        d = drift("chip said 12 pagers vanished", "static said 99 stickers vanished")
        self.assertGreater(d["drift"], 0.4)
        self.assertIn("12", d["lost"])


if __name__ == "__main__":
    unittest.main()
