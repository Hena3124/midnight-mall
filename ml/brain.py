"""
Noodle: a tiny neural language model trained from scratch in pure numpy.

Architecture (Bengio-style fixed-window neural LM):
  6 previous tokens -> embeddings (24-d each) -> concat (144) -> tanh hidden (128) -> softmax over vocab
No pretrained weights, no external ML framework. Gradients are written by hand.
"""
import base64
import json

import numpy as np

PAD, UNK, EOS = "<pad>", "<unk>", "<eos>"


def build_vocab(rows):
    words = {}
    for r in rows:
        for t in r["tokens"]:
            words[t] = words.get(t, 0) + 1
    vocab = [PAD, UNK] + sorted(w for w in words if w not in (PAD, UNK))
    return vocab


def make_examples(rows, stoi, ctx):
    xs, ys = [], []
    pad = stoi[PAD]
    unk = stoi[UNK]
    for r in rows:
        ids = [stoi.get(t, unk) for t in r["tokens"]]
        for t in range(1, len(ids)):
            window = ids[max(0, t - ctx):t]
            xs.append([pad] * (ctx - len(window)) + window)
            ys.append(ids[t])
    return np.array(xs, dtype=np.int64), np.array(ys, dtype=np.int64)


class Brain:
    def __init__(self, vocab_size, ctx=6, emb=24, hidden=128, seed=0):
        rng = np.random.default_rng(seed)
        self.ctx, self.emb, self.hidden, self.V = ctx, emb, hidden, vocab_size
        self.p = {
            "E": (rng.standard_normal((vocab_size, emb)) * 0.1).astype(np.float32),
            "W1": (rng.standard_normal((ctx * emb, hidden)) * (1.0 / np.sqrt(ctx * emb))).astype(np.float32),
            "b1": np.zeros(hidden, dtype=np.float32),
            "W2": (rng.standard_normal((hidden, vocab_size)) * (1.0 / np.sqrt(hidden))).astype(np.float32),
            "b2": np.zeros(vocab_size, dtype=np.float32),
        }

    def logits(self, X):
        p = self.p
        x = p["E"][X].reshape(X.shape[0], -1)
        h = np.tanh(x @ p["W1"] + p["b1"])
        return h @ p["W2"] + p["b2"], (x, h)

    def loss_and_grads(self, X, Y):
        p = self.p
        z, (x, h) = self.logits(X)
        z = z - z.max(axis=1, keepdims=True)
        ez = np.exp(z)
        probs = ez / ez.sum(axis=1, keepdims=True)
        B = X.shape[0]
        loss = float(-np.log(probs[np.arange(B), Y] + 1e-12).mean())
        dz = probs
        dz[np.arange(B), Y] -= 1
        dz /= B
        g = {"W2": h.T @ dz, "b2": dz.sum(0)}
        dh = dz @ p["W2"].T * (1 - h * h)
        g["W1"] = x.T @ dh
        g["b1"] = dh.sum(0)
        dx = (dh @ p["W1"].T).reshape(B, self.ctx, self.emb)
        dE = np.zeros_like(p["E"])
        np.add.at(dE, X, dx)
        g["E"] = dE
        return loss, g

    def nll(self, X, Y, batch=4096):
        tot = 0.0
        for i in range(0, len(X), batch):
            z, _ = self.logits(X[i:i + batch])
            z = z - z.max(axis=1, keepdims=True)
            lp = z - np.log(np.exp(z).sum(axis=1, keepdims=True))
            tot += float(-lp[np.arange(len(z)), Y[i:i + batch]].sum())
        return tot / len(X)

    def probs(self, X):
        z, _ = self.logits(X)
        z = z - z.max(axis=1, keepdims=True)
        e = np.exp(z)
        return e / e.sum(axis=1, keepdims=True)


class Adam:
    def __init__(self, params, lr=3e-3, b1=0.9, b2=0.999, eps=1e-8):
        self.lr, self.b1, self.b2, self.eps, self.t = lr, b1, b2, eps, 0
        self.m = {k: np.zeros_like(v) for k, v in params.items()}
        self.v = {k: np.zeros_like(v) for k, v in params.items()}

    def step(self, params, grads):
        self.t += 1
        for k in params:
            self.m[k] = self.b1 * self.m[k] + (1 - self.b1) * grads[k]
            self.v[k] = self.b2 * self.v[k] + (1 - self.b2) * grads[k] ** 2
            mh = self.m[k] / (1 - self.b1 ** self.t)
            vh = self.v[k] / (1 - self.b2 ** self.t)
            params[k] -= (self.lr * mh / (np.sqrt(vh) + self.eps)).astype(np.float32)


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a, dtype="<f4").tobytes()).decode()


def export(brain, vocab, path, meta):
    out = {"format": "noodle-mlp-lm-v1", "vocab": vocab, "ctx": brain.ctx, "emb": brain.emb,
           "hidden": brain.hidden, "meta": meta,
           "tensors": {k: {"shape": list(v.shape), "b64": b64(v)} for k, v in brain.p.items()}}
    with open(path, "w") as f:
        json.dump(out, f)
