# SentinelAI · web interface

Public web interface of **SentinelAI**, an explainable, privacy-preserving CCTV safety monitor
(Final Year Design Project, Department of CSE, Daffodil International University, 2026).

**Live site:** deployed on Vercel from this repository.

## What is here
| Page | What it shows |
|---|---|
| Home | What SentinelAI does, key results, the four-step pipeline, the three alert levels |
| Live demo | Dashboard of a real SentinelAI run (UBI-Fights test video F_176, first 60 s): verdict, timeline, score chart, window details, event log. Alert thresholds can be changed and every window is re-scored in the browser with the same rule as the SentinelAI software. An events CSV from the local app can be loaded (it never leaves the browser). |
| How it works | The five detectors, the alert rule, where it runs |
| Privacy | Privacy by design, accuracy cost of hiding people, lessons learned |
| Results | Accuracy step by step, unseen-camera results, honest findings |
| About | Team and ethics |

## Why the AI does not run on this website
The violence model (MViT-v2-S, three seeds) needs a GPU and reads raw CCTV frames. For privacy it runs
offline on the site's own computer. This website shows results computed offline by the SentinelAI models
and re-applies the alert rule in the browser. Dataset videos are not published (research-use licences, real people).

## Run locally
Static site, no build step:
```
python -m http.server 8000
```
then open http://localhost:8000

## Deploy
Vercel → Add New Project → import this repository → Framework preset **Other** → Deploy.
