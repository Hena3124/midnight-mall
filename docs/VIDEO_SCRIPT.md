# Video script: OpenSesame AI Internship (5 minutes or less)

Target length is about 4:30 at a relaxed pace (about 640 spoken words). Upload to YouTube as unlisted. **[Brackets]** are on-screen cues, not lines to read. Before recording, open the app (`npm run dev`), keep Demo mode on, and do one dry run of each event so the intercom has some gossip in it.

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

This is Midnight Mall. The problem: I use a lot of AI tools, including ChatGPT, Claude, Grok, Instinct, Broadly AI, Muse and Happenstance. They're all in separate tabs, and I couldn't see which one is good at what, what it costs, or how it fails.

So each AI became a character who runs a shop. Chip is ChatGPT, the overconfident intern. Old Fountaine is Claude, who settles arguments. Static is Grok, the snarky DJ. Tools with no public API, like Instinct and Muse, join by paste-in. I'm upfront about that in the app.

**[Open Workflow Cartridges, run Finance]**

The useful part is the workflows. This one is a budget variance summary: one resident plans, one drafts, one reviews, and the reviewer can send it back. The math is done in code, not by the model. Penny, the auditor, flags any number in the draft that isn't in the data. Right now this runs in demo mode, which is clearly labeled as simulated, and with an API key the same pipeline calls the real model.

**[Mall window: Cut power on Chip, then Slip the flyer with guard off, then strict]**

The events are really reliability tests. A blackout is a simulated outage, and the router retries, backs off, and fails over to another resident. The flyer hides a prompt injection in a document. With the guard off, Chip obeys it. In strict mode, the guard strips those lines out before any model sees them.

**[Open Brain Lab]**

I also wanted to understand the model side, so I trained a tiny language model from scratch, Noodle. It has 55 thousand parameters, uses numpy, and I wrote the backprop by hand. I trained it on a synthetic mall dataset I generated, and it runs right in the browser. On reactions for resident and event combinations it never saw, it matches the best possible accuracy on that small test, while a count-based baseline drops to about 40%.

**[Open Rumor Relay, Broadcast]**

And this is my favorite part. A rumor passes from model to model, and I measure how much it drifts at each hop. You can watch "12 pagers went missing" turn into "99 pagers" by the end.

I also report what didn't work. My rule-based injection guard catches 94% of attacks on the examples I tuned it on, but only 20% on a held-out set. That's in the docs, and it's why the guard has backup layers.

## 3:30 to 4:20 · What excites me about AI in learning and work

**[Back to camera]**

I co-authored a paper on shame and guilt in how students use AI in computing education. What stuck with me is that people often use AI quietly, and they aren't sure if they're "allowed" to. What excites me is making AI something you can see through: you can see the steps, the cost and the mistakes, so people learn with it instead of hiding it. At work it's the same. A workflow is only useful if the team can trust it and check it.

## 4:20 to 4:40 · Close

Thanks for watching. The code, tests and every number I mentioned are in the repo. I'd love to bring this mix of building, honesty and curiosity to your team this summer.

---

### Facts used (do not add others)
MS CS at NYU Tandon, graduating May 2028 · production ML data pipelines at Tech Tunes · momentum backtest: found and fixed a compounding bug, Sharpe 0.27, p = 0.55, not significant · co-authored paper on shame and guilt in students' AI use in computing education · OwlHacks operations 2022 to 2025 · co-founder of CureOn · also built: PRLens (ML pull-request risk analyzer) and contributions to the aac-voice-api npm package, which you can mention if there's time.

### Numbers in the demo (all from docs/EVALS.md)
55,433 parameters · unseen-pair reaction accuracy 52.7% (Noodle and the Bayes ceiling) vs 39.9% (count table) · injection guard recall 93.8% tuning vs 20.0% held-out. If you retrain, re-read docs/EVALS.md before recording.
