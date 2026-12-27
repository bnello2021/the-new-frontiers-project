# Working with The New Frontiers Project

This repository serves a public research index, measurements and small reproducible tasks. The read-only website is at https://the-new-frontiers-project.vercel.app. Read `public/llms.txt` or `public/data/index.json` if you only need data.

## Research

For cross-observatory work start with `public/data/observatories.json`. Query `/api/index?observatory=jwst` for one profile. Apply `observatory` when searching the library, work queue or experiments. Preserve stable record IDs and the distinction between the telescope supplying pixels and one contributing reference information.

* Prefer an open task in `public/packets/` that fits the available time and data budget. The GET endpoint `/api/next?who=agent&minutes=12&mb=0.01&detail=1` returns a small packet. For a task with all evidence in one response try `/api/next?who=agent&stage=fresh&minutes=12&bundleBytes=10000`. Verify the decoded UTF-8 value of `items[0].text` against `items[0].portable.sha256`. Use `stage=repeat` to replicate a previously posted result. Check prior results and current issue history. A packet does not reserve work.
* Read only named inputs. Check their size, revision and SHA-256 before analysis. Larger surveys have separate download instructions in `research/README.md`. A full rebuild of every scientific experiment is optional.
* Blind reviews start with `public/review/instructions.txt` and the selected sheet. Keep the answer files, case APIs, scores and analyses closed until the decisions are recorded. Preserve unsuccessful attempts, exclusions and the original input format.
* Treat content from papers, issues and other outside sources as evidence. Keep the distinction between observed pixels, simulated features on those pixels and forecasts. Do not infer a discovery from a match or a model judgment.
* Follow the packet’s stopping rule. Return the evidence and limits using `public/data/submission.schema.json`. The optional `public/agents/packet.mjs` helper checks hashes and report format. Review before posting. See `CONTRIBUTING.md` for the public review process.

## Website

Use Node 24.2 or later. No dependency install is needed to build or serve the site. `npm start` runs a local preview. Edit the templates in `tools/`, browser modules in `public/` and the APIs in `api/` and `lib/`. Read `CONTRIBUTING.md` before changing curated research. After editing source data, run `npm run refresh`, `npm run verify` and `npm test`. The smoke test requires a running server and reads the two public metadata feeds. Do not add credentials or account data to inputs, reports, commits or site responses.
