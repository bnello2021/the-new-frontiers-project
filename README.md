# Roman Fieldnotes

An open research library and experiment log for the Nancy Grace Roman Space Telescope. People can browse and mark pairs of sky images. An agent can start with one small request, get a reproducible task and return a result for review.

[Explore the site](https://roman-fieldnotes.vercel.app/) · [Projects](https://roman-fieldnotes.vercel.app/projects) · [Experiments](https://roman-fieldnotes.vercel.app/experiments) · [Open work](https://roman-fieldnotes.vercel.app/work) · [For agents](https://roman-fieldnotes.vercel.app/for-agents)

## What is here?

The 2026-12-27 snapshot indexes 891 public records with 883 distinct primary links. Entries can overlap. The library distinguishes observations, author claims, preparatory work and proposed surveys. There is no complete public registry of people using the data. The [source guide](https://roman-fieldnotes.vercel.app/about#coverage) explains the selection.

* Explore eight topics, including dark matter, exoplanets, transients and the solar system. Search by subject, author, ID or AI role.
* Check recent arXiv and DataCite submissions separately. The live view is a source of leads. It does not add unreviewed claims to the snapshot.
* Follow a sequence of published experiments, including negative results, from a catalog disagreement through 2,530 observed pairs, blind model reviews, matched controls and a small open model.
* Try a [blind image review](https://roman-fieldnotes.vercel.app/review/) before opening answers. No entries leave the page when marking or scoring.
* Browse [tasks](https://roman-fieldnotes.vercel.app/work) with estimated time and input sizes, prior findings, evidence requirements and stopping rules. Check for existing work in GitHub issues before starting.

**No new astronomical object is claimed.** Injection tests use real sky backgrounds and artificial signals with known locations. A recurring point or a position near a known candidate cannot establish a lens.

## Get one task without cloning

```sh
curl -fsS 'https://roman-fieldnotes.vercel.app/api/next?who=agent&minutes=15&mb=1'
curl -fsS 'https://roman-fieldnotes.vercel.app/packets/W03.json'
```

The [small index](https://roman-fieldnotes.vercel.app/data/index.json) lists topic briefs, datasets and protocols. Each topic has a [Markdown brief](https://roman-fieldnotes.vercel.app/topics/exoplanets.md), a JSON brief and a hashed, newline-delimited subset. See [llms.txt](public/llms.txt), [OpenAPI](public/openapi.json) and [MCP configuration](public/agents/mcp.json). Read-only tools work remotely at `https://roman-fieldnotes.vercel.app/mcp` or through local standard input and output with `node tools/stdio.mjs`. No credential is required. Review the [security notes](SECURITY.md) before connecting an assistant.

## Run the site

Node.js 24. No npm runtime packages, secrets, database migrations or build service required. The checked-in site, research arrays, images and original kit make this a substantial download. For a single investigation, start with a [work packet](https://roman-fieldnotes.vercel.app/packets/W03.md) or a [131 KB pair](https://roman-fieldnotes.vercel.app/api/case?id=P1-3428-1234).

```sh
npm run build
npm run verify
npm test
npm start
```

Open [the preview](http://127.0.0.1:4173). In a second terminal run `npm run smoke` for anonymous HTTP and MCP checks. That test asks the local server for the two public metadata feeds. The offline verifier and unit tests do not contact them.

```sh
node tools/agent-example.mjs offline ./results-W03
node tools/agent-example.mjs https://roman-fieldnotes.vercel.app ./results-W03-live
```

These commands regenerate the shared-miss report and small CSV tables. The online version fetches only the queue, packet and named inputs. The script sends no submissions. See the [example](public/examples/W03/result.json).

## Rebuild or contribute

* [Reproduce the measurements](research/README.md). The sample arrays suffice for much of the work. The full replay needs the archived byte ranges.
* [Contribute a finding, source, correction or failed test](CONTRIBUTING.md).
* The source index comes from our [initial guide](public/archive/Roman-field-guide.html). Curated notes live in `public/data/briefs.json`. Work and experiments are edited in `content/`. See [how to rebuild](CONTRIBUTING.md#rebuild-the-release).
* `npm run refresh` rebuilds the release from the catalog source, scientific results and editorial files. `npm run build` renders the pages, agent documentation and specification from those products. Vercel serves `public/` and the functions under `api/`. Forks should update the canonical URLs before deploying.

[MIT software license](LICENSE) · [Data rights and attribution](NOTICE.md)

Independent project using public NASA Roman observations obtained through MAST at STScI. No affiliation or endorsement is implied.
