"""
Copy-or-mutate retelling with Noodle, plus the drift metric. Mirrors src/brain/relay.ts
and src/core/drift.ts exactly (same PRNG, same scoring) so outputs can be compared.
"""
import re

import numpy as np

from lexicon import EVENTS, RESIDENTS

STOP = set("a an the and or but at of to in on is was were be been it that this with for as by i you he she they we me my your our their its so like just not no yes".split())
SPECIAL = {"<pad>", "<unk>", "<eos>", "<gossip>", "<react>", "<bond>"}


def mulberry32(seed):
    state = [seed & 0xFFFFFFFF]

    def nxt():
        state[0] = (state[0] + 0x6D2B79F5) & 0xFFFFFFFF
        t = state[0]
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296

    return nxt


def tokenize(text):
    return re.findall(r"[a-z0-9']+|[!?.,:]", text.lower())


def words_only(text):
    return re.findall(r"[a-z0-9']+", text.lower())


def detect_prefix(words):
    target = next((w for w in words if w in RESIDENTS and w != "noodle"), "bea")
    event = "sale"
    best = 0
    for e, (_, _, phrases) in EVENTS.items():
        vocab = set(" ".join(phrases).split()) - STOP
        hits = sum(1 for w in words if w in vocab) + (3 if e in words else 0)
        if hits > best:
            best, event = hits, e
    return ["<gossip>", "noodle", target, event, ":"]


def retell(model, stoi, vocab, text, temp=0.9, copy_bias=0.8, seed=1, k=8):
    rng = mulberry32(seed)
    words = tokenize(text)
    ctx = detect_prefix(words)
    out = []
    unk = stoi["<unk>"]
    allowed = np.array([w not in SPECIAL for w in vocab])
    for w in words:
        ids = [stoi.get(t, unk) for t in ctx[-model.ctx:]]
        ids = [stoi["<pad>"]] * (model.ctx - len(ids)) + ids
        p = model.probs(np.array([ids]))[0].astype(np.float64)
        p = np.where(allowed, p, 0.0)
        order = sorted(range(len(vocab)), key=lambda i: (-p[i], i))[:k]
        cands, scores = [], []
        wid = stoi.get(w)
        cands.append(w)
        scores.append(copy_bias + (1 - copy_bias) * (p[wid] if wid is not None else 0.0))
        for i in order:
            if vocab[i] == w:
                continue
            cands.append(vocab[i])
            scores.append((1 - copy_bias) * p[i])
        s = np.array(scores) ** (1.0 / max(temp, 1e-3))
        s = s / s.sum()
        r = rng()
        acc, pick = 0.0, cands[-1]
        for c, q in zip(cands, s):
            acc += q
            if r <= acc:
                pick = c
                break
        out.append(pick)
        ctx.append(pick)
    return " ".join(out)


def levenshtein(a, b):
    prev = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        cur = [i] + [0] * len(b)
        for j in range(1, len(b) + 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] != b[j - 1]))
        prev = cur
    return prev[-1]


def facts(text):
    return sorted({w for w in words_only(text) if w not in STOP and len(w) > 1})


def drift(original, retold):
    a, b = words_only(original), words_only(retold)
    edit = levenshtein(a, b) / max(1, len(a), len(b))
    f = facts(original)
    present = set(b)
    kept = [x for x in f if x in present]
    retention = len(kept) / len(f) if f else 1.0
    return {"edit": edit, "retention": retention, "drift": 0.5 * edit + 0.5 * (1 - retention), "lost": [x for x in f if x not in present]}
