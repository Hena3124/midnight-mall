# Video script: OpenSesame AI Internship (5 minutes or less)

Target length is about 4:40 at a relaxed pace (about 640 spoken words plus short demo pauses). If you run long, cut the Finance workflow line first. Upload to YouTube as unlisted. **[Brackets]** are on-screen cues, not lines to read. Before recording, open the app (`npm run dev`), keep Demo mode on, do one dry run of each event so the intercom has some gossip in it, and open the Training Gym once so the 2.6 MB corpus is already loaded.

---

## 0:00 to 0:30 · Hello and career fit

**[Face to camera, the Midnight Mall desktop behind you or ready to share]**

Hi, I'm Hena Patel. I'm doing my MS in Computer Science at NYU Tandon, graduating in May 2028. I want to work on applied AI: taking models and turning them into workflows people actually trust. Your team builds Claude workflows and automations for Sales, Marketing and Finance, and that's exactly the kind of work I want to learn and contribute to this summer.

## 0:30 to 1:15 · Strengths

**[Still on camera]**

Three things I'd bring.

First, I ship. At Tech Tunes I built production ML data pipelines, so I care about the boring parts: data that's correct, jobs that don't silently fail.

Second, I'm honest about results. I built a long/short momentum strategy backtest, found a compounding bug in my own code, fixed it, and reported that the real result wasn't statistically significant: a Sharpe of 0.27 with a p-value of 0.55. I'd rather know that than ship a pretty chart.

Third, I like building with people. I ran operations for Temple's OwlHacks hackathon from 2022 to 2025, and I co-founded a healthcare venture called CureOn. So an intern AI hackathon sounds like my kind of week.

## 1:15 to 3:30 · What I built with AI: Midnight Mall

**[Share screen: the mall desktop]**

This is Midnight Mall. The problem: I use ChatGPT, Claude, Grok, Instinct, Broadly AI, Muse and Happenstance, all in separate tabs, and I couldn't see which one is good at what, what it costs, or how it fails. So each AI became a character who runs a shop. Chip is ChatGPT, the overconfident intern. Old Fountaine is Claude. Tools with no public API join by paste-in, and the app labels what's simulated.

**[Open Workflow Cartridges, run Finance, 10 seconds]**

The useful part is workflows: one resident plans, one drafts, one reviews. The math is done in code, and the auditor flags any number that isn't in the data.

**[Open Training Gym, press Start, let the loss curve fall for about 15 seconds, drag the learning-rate slider once]**

I wanted real ML in here, not just API calls. This is Noodle, a tiny language model I trained from scratch, and it trains right here in the browser. I wrote the forward pass, the backprop and the optimizer by hand, and a test checks my gradients against finite differences. Watch the loss fall from random-guess level while its sample sentences go from word salad to English. One click plugs this brand-new brain into the whole mall.

**[Open Evals, press Score]**

Then I evaluate it honestly, with confidence intervals. On reactions for pairs it never saw, it gets 52.7 percent versus 39.9 for a lookup table, and the paired interval on that gap excludes zero. On pairs it did see, it only ties the table, and I say so.

**[Open Rumor Relay: drag a chip to reorder the chain, then press the 20-seed sweep]**

My favorite part: a rumor passes from model to model and I measure how much it drifts. Reorder the chain, and it re-measures. The sweep gives a mean and interval across twenty seeds.

**[Open Router: cut power on Chip, send four requests. Then open Injection Arena: Polite ask, slip it under the door]**

Reliability is interactive too. Cut power on Chip and watch the retries, the circuit breaker opening, and failover. In the arena I write a flyer, and the guard explains its decision line by line. My rule-based guard catches 94 percent of attacks it was tuned on but only 20 percent on a held-out set, and the arena helped me find a real bypass, which I documented.

**[Open Receipts, press Re-run all]**

And every claim in the app links to the test behind it. One button recomputes six of them live.

## 3:30 to 4:20 · What excites me about AI in learning and work

**[Back to camera]**

I co-authored a paper on shame and guilt in how students use AI in computing education. What stuck with me is that people often use AI quietly, and they aren't sure if they're "allowed" to. What excites me is making AI something you can see through: you can see the steps, the cost and the mistakes, so people learn with it instead of hiding it. At work it's the same. A workflow is only useful if the team can trust it and check it.

## 4:20 to 4:40 · Close

Thanks for watching. The code, tests and every number I mentioned are in the repo. I'd love to bring this mix of building, honesty and curiosity to your team this summer.

---

### Facts used (do not add others)
MS CS at NYU Tandon, graduating May 2028 · production ML data pipelines at Tech Tunes · momentum backtest: found and fixed a compounding bug, Sharpe 0.27, p = 0.55, not significant · co-authored paper on shame and guilt in students' AI use in computing education · OwlHacks operations 2022 to 2025 · co-founder of CureOn · also built: PRLens (ML pull-request risk analyzer) and contributions to the aac-voice-api npm package, which you can mention if there's time.

### Numbers in the demo (all from docs/EVALS.md)
55,433 parameters (shipped checkpoint) · unseen-pair reaction accuracy 52.7% (Noodle and the Bayes ceiling) vs 39.9% (count table); paired bootstrap difference 12.8 points, 95% CI [8.4, 17.3] (section 4) · injection guard recall 93.8% tuning vs 20.0% held-out · six receipts recompute live. The Training Gym's own numbers vary by run; don't quote them. If you retrain, re-read docs/EVALS.md before recording.
