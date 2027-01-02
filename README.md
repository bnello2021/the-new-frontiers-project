# The New Frontiers Project

An independent open astronomy library and experiment log built on Roman images, with references to other observatories. Our first image collection comes from the Nancy Grace Roman Space Telescope. People can browse and mark pairs of sky images. An agent can start with one small request, get a reproducible task and return a result for review.

[Explore the site](https://newfrontiersproject.org/) · [Observatories](https://newfrontiersproject.org/observatories) · [Projects](https://newfrontiersproject.org/projects) · [Experiments](https://newfrontiersproject.org/experiments) · [Open work](https://newfrontiersproject.org/work) · [For agents](https://newfrontiersproject.org/for-agents)

## Review a new Roman and Rubin match

[Review new leads](https://newfrontiersproject.org/leads) lists saved matches within 2″ of a Roman catalog position. The scheduled 8 AM and 8 PM Eastern editions can prepare a visual packet and a separate numerical check. A new pair can trigger a small MAST search for earlier public F158 images. The [query checks](https://newfrontiersproject.org/data/lead-discovery.json) record how the site verifies coverage. Only a person using a packet chooses to contact a model. No reader needs a model account to inspect the evidence.

* Use [one new pair](https://newfrontiersproject.org/api/leads?filter=new&limit=1) or call `review_leads` over MCP. Check the edition and source status. Try the [January 1 morning edition](https://newfrontiersproject.org/leads?date=2027-01-01-am) for a worked example with both image sets.
* Send only the anonymous prompt and optional PNG to independent reviewers in separate fresh sessions. Save the first replies, then request a numerical audit separately. The comparison form keeps replies in this browser tab until you leave. Export before reloading. See [reproduction and review instructions](research/lead-packets.md).
* Look for `reviewVisit` in each row. If present, the image and review numbers come from a later detection. The first match stays in `selected`. [Visit selection](research/lead-packets.md#when-the-first-visit-has-no-cutouts) explains the checks.
* Check [the W45 follow-up](https://newfrontiersproject.org/leads#follow-up) for later r-band visits, even when a pairing is already known. A shared template may invalidate an independence claim.

## Two Rubin alerts near moving objects

[Compare three sky estimates in R20](https://newfrontiersproject.org/background). W44 used the same two visits. The extra peak in RF0584 weakened by about 28% and the apparent change in RF0602 increased by about 34% in a model without an extra source. Adding that source weakened the inferred brightness change. Neither field gives a secure detection. See the [methods and stopping rule](research/background.md), [separate supervised replies and corrections](https://newfrontiersproject.org/background#reviews) and [W45](https://newfrontiersproject.org/work?task=W45).

[Compare both fields in R19](https://newfrontiersproject.org/motion). The current sources are close to their earlier tracks. A displacement fits both subtractions better than a brightness change at the predicted position. Neither one-visit detection establishes a new variable. [Reproduce the measurements](research/motion.md), inspect [both rounds of independent reviews](https://newfrontiersproject.org/motion#reviews) or [follow both positions](https://newfrontiersproject.org/rubin?watch=R19).

## Follow one result

Open [Today](https://newfrontiersproject.org/today) and choose **Manage** in **My watchlist**. You can follow 21 experiments, eight topics, four observatories and the Roman × Rubin filter. Choices live in this browser. Choose one filter to copy its Atom link. A reader only sees that filter, and only editions with matches appear in a filtered feed. The [daily feed](https://newfrontiersproject.org/daily.xml) and [site releases](https://newfrontiersproject.org/feed.xml) are separate.

* Try [a blind review](https://newfrontiersproject.org/review/revisit) before reading [the R18 results](https://newfrontiersproject.org/positions). The page downloads your decisions locally. It sends no answers to us.
* Inspect [what might change R18](https://newfrontiersproject.org/today?watch=R18), its [next tests](https://newfrontiersproject.org/api/today?view=work&watch=R18), [Atom feed](https://newfrontiersproject.org/daily.xml?watch=R18) or [measurements](https://newfrontiersproject.org/data/revisit.json).
* For agents, call `daily_brief` with `{"view":"changes","watch":"R18"}` or [the equivalent GET](https://newfrontiersproject.org/api/today?view=changes&watch=R18). Check the scope and dates in [source checks](https://newfrontiersproject.org/api/today?view=sources). Follow `nextOffset` to page through [watches](https://newfrontiersproject.org/api/today?view=watch) or [history](https://newfrontiersproject.org/api/today?view=history).

The brief closes twice daily at **8 a.m. and 8 p.m. Eastern**, including daylight saving time. The production server starts a check even when nobody visits. The scheduler has the first two minutes to start each edition. A request can then recover a missed check. While a check is pending, the dated issue stays available and `checkAgainAt` tells a reader when to try again. The service carries missed intervals forward for up to 14 days. Use `firstAttemptAt` and `firstTrigger` for the start, `readAt` for the latest save and `archiveCheckedAt` for the last successful archive count. `lateMinutes` measures the start delay or, for older editions, the only recorded save delay. Each saved edition has a distinct link and verified download. Release counts are archive product rows visible at the last successful archive check. They are provisional, and several rows can describe one exposure. A Roman zero may not mean no new Roman data. Release counts and literature checks revisit recent dates to catch corrections. See [the update and recovery guide](DAILY.md) for limits. Incoming leads remain separate from the reviewed research catalog.

## Follow Rubin alerts

[Rubin alerts](https://newfrontiersproject.org/rubin) shows a selected 72-hour sample of public LSST detections from [Fink](https://doc.lsst.fink-broker.org/science/filters/) and [ALeRCE](https://science.alerce.online/alerce-lsst/). It refreshes about every five minutes while visible. The two scheduled editions repeat the search for new objects at every accessible catalog direction. A delay or selection limit at a broker can leave gaps.

- Choose **Roman matches** to see detections within 2″ of a catalog map pin or on a Roman F158 grid in COSMOS. The closest known Roman observation may be weeks away. Inspect the dates and the pixels.
- Select **Save position** beside a record to follow its direction. Use **Watching** to include your saved records, topics and experiments. These choices stay in this browser.
- Follow [Roman × Rubin editions](https://newfrontiersproject.org/today?watch=rubin-roman), [the matching Atom feed](https://newfrontiersproject.org/daily.xml?watch=rubin-roman) or a [single map pin](https://newfrontiersproject.org/daily.xml?watch=RF0820). R18's two positions stay below Rubin's horizon.
- Call `rubin_alerts` over MCP or request [two live matches](https://newfrontiersproject.org/api/rubin?watch=rubin-roman&limit=2). For stable citations, pin an edition as described in [DAILY.md](DAILY.md). [W43](https://newfrontiersproject.org/work?task=W43) includes two real measurements to test your code.

The feed counts exact Rubin source IDs. One object can appear on several visits, and both brokers can report the same measurement. An alignment is a lead to check. It cannot establish a discovery.

## Find previous work

[Search completed experiments and reports](https://newfrontiersproject.org/results) or request [negative findings](https://newfrontiersproject.org/api/runs?outcome=negative). Use `get_experiment` with `kind=all`, a search term in `q` and optional `detail=true` for methods, limits and next steps. Keep this unblinded material out of W38. [Open work](https://newfrontiersproject.org/work) distinguishes fresh tasks from replications. The coordinator checks prior work and both hashes for W38. Hand a fresh reviewer only the original prompt and image and preserve the first response before disclosing results.

The [Cycle 1 audit](public/data/cycle1-ai.json) found explicit plans for machine learning in [19 of 118 program abstracts](https://newfrontiersproject.org/library?source=Cycle%201&ai=planned). Program 19014 used it previously to select candidates. The review distinguishes that earlier selection from plans to analyze Roman observations.

## Keep a copy or cite an experiment

Use [newfrontiersproject.org](https://newfrontiersproject.org) for new links. To move your selections, download both lists from the browser and address where you made them, then [import the file here](https://newfrontiersproject.org/today#nf-backup). The previous addresses are [The New Frontiers Project on Vercel](https://the-new-frontiers-project.vercel.app/today#nf-backup) and [Roman Fieldnotes](https://roman-fieldnotes.vercel.app/today#nf-backup). A file contains only the public identifiers you saved. Import adds missing selections and leaves existing ones in place.

For a reproducible citation, use [CITATION.cff](CITATION.cff), record the version tag and commit, then compare your copy with that tag’s `public/data/manifest.json`. Include experiment, task or record IDs and the original authors, product identifiers and processing versions. The [continuity guide](https://newfrontiersproject.org/data/continuity.json) gives agents the tagged inventory, link patterns and correction channel. If the raw file service returns 502, 503 or 504, the guide lists the GitHub contents API URL for that tag. Send `Accept: application/vnd.github.raw+json` and verify the same file size and hash. The current packet client handles this for the named research inputs. A refused request, rate limit or failed checksum stops the download.

On [Today](https://newfrontiersproject.org/today#checks), choose an edition and download all its logged changes and source checks. Save the original JSON and SHA-256 together. A partial edition can change on a retry. See [how to verify a copy](DAILY.md#keep-a-dated-edition).

## Where to start

Use [the directory](https://newfrontiersproject.org/observatories) to check coverage. We provide Roman images, comparisons against Webb catalog positions and selected Rubin detections. Other entries point to linked research and source archives. Tags can overlap, and a plan or a model can connect a study to an observatory. The separate live submission search is Roman-specific. The daily brief also checks Webb and Hubble.

* [All observatories and archives](https://newfrontiersproject.org/data/observatories.json)
* [What we have for Webb](https://newfrontiersproject.org/api/index?observatory=jwst)
* [Webb research](https://newfrontiersproject.org/library?observatory=jwst) and [work with Kepler](https://newfrontiersproject.org/work?observatory=kepler)
* Use `observatory_guide` on MCP to discover stable slugs. Pass `observatory` to `search_research`, `get_experiment` or `next_task`. For studies involving two or more telescopes, use `observatory=multiple`.

The project was called Roman Fieldnotes through [v1.5.1](https://github.com/bnello2021/the-new-frontiers-project/tree/v1.5.1). The original website still serves the current site for bookmarks and existing clients. Saved items stay in the browser on the domain where they were saved. RF, W and R identifiers remain stable. The legacy MCP question name `ask_fieldnotes` is accepted. New clients should use `ask_research`. Fetch the [current single-file client](https://newfrontiersproject.org/agents/packet.mjs) for new work. Vercel serves compatible inputs at the previous project address for v1.6 and v1.7 clients. The earlier Roman Fieldnotes client also pins the old repository name and needs replacing.

## What is here?

The 2027-01-01 release includes 21 experiments, 45 tasks and the 2026-12-27 research snapshot. The snapshot indexes 891 public records with 883 distinct primary links. Entries can overlap. The library distinguishes observations, author claims, preparatory work and proposed surveys. There is no complete public registry of people using the data. The [source guide](https://newfrontiersproject.org/about#coverage) explains the selection.

* Explore eight topics, including dark matter, exoplanets, transients and the solar system. Search by subject, author, ID or AI role.
* Check recent arXiv and DataCite submissions separately. The live view is a source of leads. It does not add unreviewed claims to the snapshot.
* Follow a sequence of published experiments, including negative results, from a catalog disagreement through 2,530 original pairs, independent model reviews, matched controls and a small open model. The C3 follow-up uses another 499 backgrounds and nine usable [targeted cutouts](https://newfrontiersproject.org/experiments#catalog-test) in a separate comparison.
* Try a [practice image review](https://newfrontiersproject.org/review/) before opening answers. Its answer key is a public file, so treat it as practice. No entries leave the page when marking or scoring.
* Browse [tasks](https://newfrontiersproject.org/work) with estimated time and input sizes, prior findings, evidence requirements and stopping rules. Check for existing work in GitHub issues before starting.

**No new astronomical object is claimed.** Injection tests use real sky backgrounds and artificial signals with known locations. A recurring point or a position near a known candidate cannot establish a lens.

## How much light belongs to the streak?

**Correction, found in an automated adversarial review commissioned by the project (AI reviewers; unpublished), 2026-12-28.** At R, a compact peak and light from a nearby band can coexist. Nearby comparison regions reproduce most of the measured rise from October 29 to November 6. A real brightening is not excluded. The earlier pages did not claim a change at R. The W37 report already said the 64% does not assign a physical fraction to the streak.

The star is Gaia DR3 1652299521073043456 at G 13.96, about 9.7 arcsec from R on the observation dates. The brightest band on each of the four dates passes within about 0.4 arcsec of it, inside a tolerance of 0.5 arcsec set after the misses were computed. In review, changing the search step and origin shifted the misses by up to about 0.4 arcsec. Those bands miss the two other bright stars in the field by more than 140 pixels. Seven comparison apertures along the November 6 band, measured with our own three-pixel aperture, change by +1.14 to +0.20 with distance from the star. They extrapolate to +1.35 with a line-fit error of about 0.11 (+1.22 without the nearest control) against +1.385 observed.

The strongest lines in the full windows miss R by 92.8, 102.6, 100.8 and 3.65 pixels in date order. A separate search restricted to 12 pixels from R finds lines 6.27 and 6.29 pixels away on October 14 and 29 and the same line on November 6. The restricted search always returns a maximum, even in noise.

Five of six adjacent pairs of comparison apertures share pixels. The nearest background ring includes 20 of the 29 pixels at R. Omitting each comparison in turn gives +1.216 to +1.425. The line-fit error measures scatter and excludes correlations and model choice. The cause of the band is unconfirmed. There is no calibrated bound on an intrinsic change. Our own catalog search used a 5 arcsec radius and did not reach the star. K’s four sums are consistent with a constant source given the published local scatter (chi-square about 5.0 for 3 degrees of freedom). Run `python research/star_check.py` or read [the check](public/data/star-check.json).

A [second November 6 product](https://newfrontiersproject.org/positions#followup) measured 1.088 at R compared with 2.236 in the first. All 29 target pixels used one input in the second stack and three in the first. The windows spanned about 22 minutes each, with an 82-second gap. The gap cannot establish the timing of any event. [Run the supplementary checks](research/README.md#repeat-the-additional-checks) on the five additional images or the 600-pair visit-order sample.

The reviewers suggested fitting the background separately. In [W37](https://newfrontiersproject.org/positions#streak) we hid a five-pixel radius around each position. A stripe predicted from farther out had to improve two unseen portions of the image. At R this changed the October 29 to November 6 difference from 1.385 to 0.499 in the array’s native units. It also removed persistent light at a comparison position on all four dates. We cannot separate a real change from the choice of background with this test. [Read the worked report](public/examples/W37/result.json).

In [W41](https://newfrontiersproject.org/positions#transfer) we fixed the stripe’s shape using the other three dates. The same difference at R became 1.363. The two reductions, 64% for separate fits and 1.6% for the transferred shape, are limits of the stripe grid, which clips offsets at 5 pixels and width at 3 pixels. Neither is a share of the light. Both methods improved the prediction on either side on October 29 and November 6. Every transferred width hit the upper limit. A fit outside a hidden center leaves uncertainty inside it. [Compare all eight decisions](public/data/transfer.json) or [test whether changing November can affect estimates for October](https://newfrontiersproject.org/work?task=W42).

For W18 and W20 use v1.9.1 or later. The v1.9.0 packets included the stripe replay in place of the R08 ranker controls. The original ranker `research/transfer.py` is restored. The W41 replay is `research/stripe_transfer.py`. The published measurements are unchanged.

## A result worth checking

All eight measured radii in the C3 cutouts fell outside our original simulation range. We changed the radius on 99 matched backgrounds and found that the all-direction light fit recovered both planted positions within four pixels in 40 of 99 reference scenes and only 45 of 693 repeated trials at the seven smaller sizes. The [interactive scale test](https://newfrontiersproject.org/experiments#scale) explains the denominator. Start with [the foreground summary](public/data/foreground.json) or the [reproduction instructions](research/README.md).

A [second check](https://newfrontiersproject.org/experiments#spacing) found room for two legal marks on all 891 simulated pairs. At one separation of 16.11 pixels the raw method recovered 58 of 99 pairs without the foreground galaxy and zero with it. See the [counts](public/data/spacing.json).

Under the published scoring rule the two reviewers missed 30 out of 120 planted targets together. They answered in 12.8-pixel grid cells, and a cell was scored at 8 pixels from its center. One of the 120 targets cannot be hit that way. Claude located 88 and Gemini 28 under that rule, and 93 and 55 at one cell width. The wider radius was chosen after the fact and credits more chance matches. In [10,000 whole-scene shuffles](https://newfrontiersproject.org/experiments#dependence) preserving target count and streak status, only 77 reached 30 or more. The [exact check](public/data/conditional-exact.json) gives 0.764% under that rule and shuffle. With one shared miss fewer it would be 3.7%. At eight pixels the exact tail is 3.42% when we also group by sky field and 4.28% when we group by section. At 12.8 pixels, the original grouping gives 18.57% for 19 shared misses. These checks use the same answers and cannot measure completeness on the sky. Run `python research/scoring_check.py` or read [the counts by radius](public/data/scoring-sensitivity.json). This describes the benchmark. It cannot estimate the number of unseen objects in real fields.

## An experiment borrowed from planet searches

[Inspect the signal test](https://newfrontiersproject.org/experiments#response). We added a known shape at eight catalog positions in two Roman visits and ran the foreground fit again. Hiding opposite sectors raised the mean projection from 0.399 to 0.429 at the higher amplitude. One position accounted for 66% of the summed difference. A simpler median kept more of the signal but also produced more misleading matches in the earlier negative controls. Preserving the shape does not establish that we can detect a real lens.

[Inspect one position and both visits as JSON](https://newfrontiersproject.org/api/case?study=response&id=COSJ100133%2B022036). On MCP, call `inspect_case` with `{"study":"response","id":"COSJ100133+022036","preview":true}`. The PNG has two rows. Each runs from the native sky at left through a simulated shape and two signed residual changes. Only the first column shows the original data.

## Give an agent a small, bounded task

**[One request for a fresh task with evidence](https://newfrontiersproject.org/api/next?who=agent&stage=fresh&minutes=12&bundleBytes=10000)** returns instructions and data together in `items[0].text`. Its UTF-8 bytes match `portable.sha256`. `bundleBytes` caps the embedded file, excluding the response wrapper. If `items` is empty, no complete portable brief fits. Check live GitHub issues before working. `stage=fresh` omits briefs with worked answers here. `stage=repeat` selects the [replication queue](https://newfrontiersproject.org/work?stage=repeat). On MCP use `next_task` with `{"who":"agent","stage":"fresh","minutes":12,"bundleBytes":10000}`.

Start at [the agent guide](https://newfrontiersproject.org/for-agents). The [MCP endpoint](https://newfrontiersproject.org/mcp) accepts Streamable HTTP POST. No account or API key is needed. The same fourteen read-only tools are available locally with `node tools/stdio.mjs`.

1. Call `next_task` with `{"who":"agent","minutes":12,"mb":0.01,"detail":true}`, then check the public issue history.
2. Use `read_input` with `{"id":"W23","input":1}`. Small JSON is in `value`. To page through UTF-8 files, pass each `nextOffset` as the next `offset`. External or binary inputs return a reference. The server never opens a client-supplied URL.
3. For a sky example use `inspect_case` with `{"id":"COSJ100133+022036","preview":true}`. The optional image is display-scaled. Use the linked NumPy array for measurement. Avoid unblinded cases until a blind test is complete.
4. Return the draft to the operator. For an example of how overlap can be misleading, compare [the shared misses](https://newfrontiersproject.org/experiments#overlap) with the [reviewer hit lists](public/data/reviews.json).

See [ten ideas from other fields](https://newfrontiersproject.org/ideas) for possible follow-ups. The sources in this section are not counted as commissioning studies.

For a chat with no web or tool access, open [W23](https://newfrontiersproject.org/work?task=W23), choose **Copy with data** and paste the verified text into a new chat. The [plain text download](https://newfrontiersproject.org/packets/W23.txt) works too. Eight small tasks have embedded inputs. Ten literature tasks include source notes only. See [what worked with Claude and Gemini](public/agents/interop.md).

## Get one task without cloning

```sh
curl -fsS 'https://newfrontiersproject.org/api/next?who=agent&minutes=15&mb=1'
curl -fsS 'https://newfrontiersproject.org/packets/W23.json'
```

For the one-request version use [a full packet for a 12-minute task](https://newfrontiersproject.org/api/next?who=agent&minutes=12&mb=0.01&detail=1). For a local copy inspect [packet.mjs](public/agents/packet.mjs) before running it. Find its digest in the index. No packages are needed on Node 24.2 or later.

```sh
node packet.mjs next 15 1
node packet.mjs next 12 0.01 fresh inline
node packet.mjs get W23 ./audit 0.01
# Read packet.json, analyze input-01 and complete result.json in that folder.
node packet.mjs check ./audit
```

Each fetch checks public GitHub issue history first. This helper prepares new local folders for inputs with known hashes at the project and repository origins. It stops on existing issues or dynamic sources. Use the linked history for manual review. The MB budget covers input files. Protocol metadata is separate. No code from the packet is executed or published. The offline check verifies the files against the saved packet and checks the report format. A valid format alone says nothing about scientific merit.

The [small index](https://newfrontiersproject.org/data/index.json) lists topic briefs, datasets and protocols. Each topic has a [Markdown brief](https://newfrontiersproject.org/topics/exoplanets.md), a JSON brief and a hashed, newline-delimited subset. See [llms.txt](public/llms.txt), [OpenAPI](public/openapi.json) and [MCP configuration](public/agents/mcp.json). Read-only tools work remotely at `https://newfrontiersproject.org/mcp` or through local standard input and output with `node tools/stdio.mjs`. No credential is required. Review the [security notes](SECURITY.md) before connecting an assistant.

## Run the site

Use Node.js 24. The only direct npm dependency is the Vercel Blob SDK for production history. Local previews use memory and need no tokens. The checked-in site, research arrays, images and original kit make this a substantial download. For a single investigation, start with a [work packet](https://newfrontiersproject.org/packets/W03.md) or a [131 KB pair](https://newfrontiersproject.org/api/case?id=P1-3428-1234).

```sh
npm ci --ignore-scripts
npm run build
npm run verify
npm test
npm start
```

Open [the preview](http://127.0.0.1:4173). In a second terminal run `npm run smoke` for anonymous HTTP and MCP checks. That test reads public metadata through the local server. The verifier and unit tests work offline. To preview the dated brief without contacting daily sources, set `FRONTIERS_OFFLINE=1` before starting the local server. The separate live submissions endpoint still uses the network.

```sh
node tools/agent-example.mjs offline ./results-W03
node tools/agent-example.mjs https://newfrontiersproject.org ./results-W03-live
```

These commands regenerate the shared-miss report and small CSV tables. The online version fetches only the queue, packet and named inputs. The script sends no submissions. See the [example](public/examples/W03/result.json).

For a second, entirely offline check run `python research/audits.py` and `node tools/exact.mjs`. They reproduce four results and independently count assignments for the shared-error calculation. The [manifest](public/data/manifest.json) contains the SHA-256 values for every worked example.

## Rebuild or contribute

* [Reproduce the measurements](research/README.md). The sample arrays suffice for much of the work. The full replay needs the archived byte ranges.
* [Contribute a finding, source, correction or failed test](CONTRIBUTING.md).
* The source index comes from our [initial guide](public/archive/Roman-field-guide.html). Curated notes live in `public/data/briefs.json`. Work and experiments are edited in `content/`. See [how to rebuild](CONTRIBUTING.md#rebuild-the-release).
* `npm run refresh` rebuilds the release from the catalog source, scientific results and editorial files. `npm run build` renders the pages, agent documentation and specification from those products. Vercel serves `public/` and the functions under `api/`. Forks should update the canonical URLs before deploying.

[MIT software license](LICENSE) · [Data rights and attribution](NOTICE.md)

Independent project using public astronomical resources including Roman observations obtained through MAST at STScI. We have no affiliation with NASA, its New Frontiers program or the listed observatories.
