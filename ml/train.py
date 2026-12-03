"""
Train Noodle from scratch.  python3 ml/train.py --seed 0
Writes: public/brain/noodle.json (weights for the browser), ml/results/train_log.json,
        tests/fixtures/parity.json (inputs + Python outputs used by the TS parity test).
"""
import argparse
import json
import os
import time

import numpy as np

from brain import Adam, Brain, build_vocab, export, make_examples

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def load(name, data_dir):
    with open(os.path.join(data_dir, f"{name}.jsonl")) as f:
        return [json.loads(l) for l in f]


def train(seed=0, epochs=6, batch=512, lr=3e-3, ctx=6, emb=24, hidden=128, data_dir=None, limit=None, log_every=50, verbose=True):
    data_dir = data_dir or os.path.join(HERE, "data")
    tr, va = load("train", data_dir), load("val", data_dir)
    if limit:
        tr, va = tr[:limit], va[: max(50, limit // 8)]
    vocab = build_vocab(tr)
    stoi = {w: i for i, w in enumerate(vocab)}
    Xtr, Ytr = make_examples(tr, stoi, ctx)
    Xva, Yva = make_examples(va, stoi, ctx)
    brain = Brain(len(vocab), ctx, emb, hidden, seed)
    opt = Adam(brain.p, lr)
    rng = np.random.default_rng(seed)
    log = {"steps": [], "train_loss": [], "epochs": [], "val_loss": [], "config": dict(seed=seed, epochs=epochs, batch=batch, lr=lr, ctx=ctx, emb=emb, hidden=hidden),
           "sizes": {"train_rows": len(tr), "val_rows": len(va), "train_tokens": int(len(Ytr)), "val_tokens": int(len(Yva)), "vocab": len(vocab)}}
    best, best_p, step, run = 1e9, None, 0, []
    t0 = time.time()
    for ep in range(epochs):
        perm = rng.permutation(len(Xtr))
        for i in range(0, len(perm), batch):
            idx = perm[i:i + batch]
            loss, g = brain.loss_and_grads(Xtr[idx], Ytr[idx])
            opt.step(brain.p, g)
            run.append(loss)
            step += 1
            if step % log_every == 0:
                log["steps"].append(step)
                log["train_loss"].append(round(float(np.mean(run)), 5))
                run = []
        vl = brain.nll(Xva, Yva)
        log["epochs"].append(ep + 1)
        log["val_loss"].append(round(vl, 5))
        if verbose:
            print(f"epoch {ep + 1}: val nll {vl:.4f}  ppl {np.exp(vl):.3f}  ({time.time() - t0:.1f}s)")
        if vl < best:
            best, best_p = vl, {k: v.copy() for k, v in brain.p.items()}
    brain.p = best_p
    log["best_val_loss"] = round(best, 5)
    log["param_count"] = int(sum(v.size for v in brain.p.values()))
    log["train_seconds"] = round(time.time() - t0, 1)
    return brain, vocab, log


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--epochs", type=int, default=6)
    a = ap.parse_args()
    brain, vocab, log = train(seed=a.seed, epochs=a.epochs)
    os.makedirs(os.path.join(ROOT, "public", "brain"), exist_ok=True)
    meta = {"seed": a.seed, "best_val_loss": log["best_val_loss"], "param_count": log["param_count"], "sizes": log["sizes"]}
    export(brain, vocab, os.path.join(ROOT, "public", "brain", "noodle.json"), meta)
    with open(os.path.join(HERE, "results", "train_log.json"), "w") as f:
        json.dump(log, f)
    # also ship the curve to the browser for the Brain Lab window
    with open(os.path.join(ROOT, "public", "brain", "train_log.json"), "w") as f:
        json.dump(log, f)
    # parity fixture: a few fixed contexts and the Python probabilities
    stoi = {w: i for i, w in enumerate(vocab)}
    ctxs = [["<pad>", "<pad>", "<react>", "chip", "blackout", ":"],
            ["<pad>", "<bond>", "static", "chip", "flyer", ":"],
            ["<pad>", "<gossip>", "static", "chip", "sale", ":"],
            ["chip", "said", "the", "lights", "died", "at"],
            ["<pad>", "<pad>", "<pad>", "<pad>", "<pad>", "<gossip>"]]
    X = np.array([[stoi.get(t, 1) for t in c] for c in ctxs])
    P = brain.probs(X)
    os.makedirs(os.path.join(ROOT, "tests", "fixtures"), exist_ok=True)
    from relay import drift, retell
    rumors = ["chip said the lights died at the pager kiosk , not great .",
              "psst , static swears a box of holo stickers arrived and 12 tokens went missing !",
              "bea thinks the ledger did not add up at the token exchange ."]
    retells = []
    for i, r in enumerate(rumors):
        for temp in (0.5, 1.2):
            out = retell(brain, stoi, vocab, r, temp=temp, copy_bias=0.8, seed=42 + i)
            retells.append({"rumor": r, "temp": temp, "seed": 42 + i, "out": out, "drift": drift(r, out)})
    with open(os.path.join(ROOT, "tests", "fixtures", "parity.json"), "w") as f:
        json.dump({"contexts": ctxs, "probs": [[round(float(x), 7) for x in row] for row in P], "retells": retells}, f)
    print(json.dumps({k: log[k] for k in ("best_val_loss", "param_count", "train_seconds", "sizes")}))


if __name__ == "__main__":
    main()
