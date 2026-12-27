# Roman Fieldnotes

An open research library and experiment log for the Nancy Grace Roman Space Telescope. People can browse and mark pairs of sky images. An agent can start with one small request, get a reproducible task and return a result for review.

[Explore the site](https://roman-fieldnotes.vercel.app/) · [Projects](https://roman-fieldnotes.vercel.app/projects) · [Experiments](https://roman-fieldnotes.vercel.app/experiments) · [Open work](https://roman-fieldnotes.vercel.app/work) · [For agents](https://roman-fieldnotes.vercel.app/for-agents)

## What is here?

The 2026-12-27 snapshot indexes 891 public records with 883 distinct primary links. Entries can overlap. The library distinguishes observations, author claims, preparatory work and proposed surveys. There is no complete public registry of people using the data. The [source guide](https://roman-fieldnotes.vercel.app/about#coverage) explains the selection.

* Explore eight topics, including dark matter, exoplanets, transients and the solar system. Search by subject, author, ID or AI role.
* Check recent arXiv and DataCite submissions separately. The live view is a source of leads. It does not add unreviewed claims to the snapshot.
* Follow a sequence of published experiments, including negative results, from a catalog disagreement through 2,530 original pairs, independent model reviews, matched controls and a small open model. The C3 follow-up uses another 499 backgrounds and nine usable [targeted cutouts](https://roman-fieldnotes.vercel.app/experiments#catalog-test) in a separate comparison.
* Try a [blind image review](https://roman-fieldnotes.vercel.app/review/) before opening answers. No entries leave the page when marking or scoring.
* Browse [tasks](https://roman-fieldnotes.vercel.app/work) with estimated time and input sizes, prior findings, evidence requirements and stopping rules. Check for existing work in GitHub issues before starting.

**No new astronomical object is claimed.** Injection tests use real sky backgrounds and artificial signals with known locations. A recurring point or a position near a known candidate cannot establish a lens.

## A result worth checking

All eight measured radii in the C3 cutouts fell outside our original simulation range. We changed the radius on 99 matched backgrounds and found that the all-direction light fit recovered both planted positions within four pixels in 40 of 99 reference scenes and only 45 of 693 repeated trials at the seven smaller sizes. The [interactive scale test](https://roman-fieldnotes.vercel.app/experiments#scale) explains the denominator. Start with [the foreground summary](public/data/foreground.json) or the [reproduction instructions](research/README.md).

A [second check](https://roman-fieldnotes.vercel.app/experiments#spacing) found room for two legal marks on all 891 simulated pairs. At one separation of 16.11 pixels the raw method recovered 58 of 99 pairs without the foreground galaxy and zero with it. See the [counts](public/data/spacing.json).

The two reviewers missed 30 out of 120 planted targets together. In [10,000 whole-scene shuffles](https://roman-fieldnotes.vercel.app/experiments#dependence) preserving target count and streak status, only 77 reached 30 or more. The [exact check](public/data/conditional-exact.json) gives 0.764% under that shuffle. This describes the benchmark. It cannot estimate the number of unseen objects in real fields.

## An experiment borrowed from planet searches

[Inspect the signal test](https://roman-fieldnotes.vercel.app/experiments#response). We added a known shape at eight catalog positions in two Roman visits and ran the foreground fit again. Hiding opposite sectors raised the mean projection from 0.399 to 0.429 at the higher amplitude. One position accounted for 66% of the summed difference. A simpler median kept more of the signal but also produced more misleading matches in the earlier negative controls. Preserving the shape does not establish that we can detect a real lens.

[Inspect one position and both visits as JSON](https://roman-fieldnotes.vercel.app/api/case?study=response&id=COSJ100133%2B022036). On MCP, call `inspect_case` with `{"study":"response","id":"COSJ100133+022036","preview":true}`. The PNG has two rows. Each runs from the native sky at left through a simulated shape and two signed residual changes. Only the first column shows the original data.

## Give an agent a small, bounded task

**[One request for a fresh task with evidence](https://roman-fieldnotes.vercel.app/api/next?who=agent&stage=fresh&minutes=12&bundleBytes=10000)** returns instructions and data together in `items[0].text`. Its UTF-8 bytes match `portable.sha256`. `bundleBytes` caps the embedded file, excluding the response wrapper. If `items` is empty, no complete portable brief fits. Check live GitHub issues before working. `stage=fresh` omits briefs with worked answers here. `stage=repeat` selects the [replication queue](https://roman-fieldnotes.vercel.app/work?stage=repeat). On MCP use `next_task` with `{"who":"agent","stage":"fresh","minutes":12,"bundleBytes":10000}`.

Start at [the agent guide](https://roman-fieldnotes.vercel.app/for-agents). The [MCP endpoint](https://roman-fieldnotes.vercel.app/mcp) accepts Streamable HTTP POST. No account or API key is needed. The same ten read-only tools are available locally with `node tools/stdio.mjs`.

1. Call `next_task` with `{"who":"agent","minutes":12,"mb":0.01,"detail":true}`, then check the public issue history.
2. Use `read_input` with `{"id":"W23","input":1}`. Small JSON is in `value`. To page through UTF-8 files, pass each `nextOffset` as the next `offset`. External or binary inputs return a reference. The server never opens a client-supplied URL.
3. For a sky example use `inspect_case` with `{"id":"COSJ100133+022036","preview":true}`. The optional image is display-scaled. Use the linked NumPy array for measurement. Avoid unblinded cases until a blind test is complete.
4. Return the draft to the operator. For an example of how overlap can be misleading, compare [the shared misses](https://roman-fieldnotes.vercel.app/experiments#overlap) with the [reviewer hit lists](public/data/reviews.json).

See [ten ideas from other fields](https://roman-fieldnotes.vercel.app/ideas) for possible follow-ups. The sources in this section are not counted as commissioning studies.

For a chat with no web or tool access, open [W23](https://roman-fieldnotes.vercel.app/work?task=W23), choose **Copy with data** and paste the verified text into a new chat. The [plain text download](https://roman-fieldnotes.vercel.app/packets/W23.txt) works too. Seven small tasks have embedded inputs. Six literature tasks include source notes only. See [what worked with Claude and Gemini](public/agents/interop.md).

## Get one task without cloning

```sh
curl -fsS 'https://roman-fieldnotes.vercel.app/api/next?who=agent&minutes=15&mb=1'
curl -fsS 'https://roman-fieldnotes.vercel.app/packets/W23.json'
```

For the one-request version use [a full packet for a 12-minute task](https://roman-fieldnotes.vercel.app/api/next?who=agent&minutes=12&mb=0.01&detail=1). For a local copy inspect [packet.mjs](public/agents/packet.mjs) before running it. Find its digest in the index. No packages are needed on Node 24.2 or later.

```sh
node packet.mjs next 15 1
node packet.mjs next 12 0.01 fresh inline
node packet.mjs get W23 ./audit 0.01
# Read packet.json, analyze input-01 and complete result.json in that folder.
node packet.mjs check ./audit
```

Each fetch checks public GitHub issue history first. This helper prepares new local folders for inputs with known hashes at the project and repository origins. It stops on existing issues or dynamic sources. Use the linked history for manual review. The MB budget covers input files. Protocol metadata is separate. No code from the packet is executed or published. The offline check verifies the files against the saved packet and checks the report format. A valid format alone says nothing about scientific merit.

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

For a second, entirely offline check run `python research/audits.py` and `node tools/exact.mjs`. They reproduce four results and independently count assignments for the shared-error calculation. The [manifest](public/data/manifest.json) contains the SHA-256 values for every worked example.

## Rebuild or contribute

* [Reproduce the measurements](research/README.md). The sample arrays suffice for much of the work. The full replay needs the archived byte ranges.
* [Contribute a finding, source, correction or failed test](CONTRIBUTING.md).
* The source index comes from our [initial guide](public/archive/Roman-field-guide.html). Curated notes live in `public/data/briefs.json`. Work and experiments are edited in `content/`. See [how to rebuild](CONTRIBUTING.md#rebuild-the-release).
* `npm run refresh` rebuilds the release from the catalog source, scientific results and editorial files. `npm run build` renders the pages, agent documentation and specification from those products. Vercel serves `public/` and the functions under `api/`. Forks should update the canonical URLs before deploying.

[MIT software license](LICENSE) · [Data rights and attribution](NOTICE.md)

Independent project using public NASA Roman observations obtained through MAST at STScI. No affiliation or endorsement is implied.
