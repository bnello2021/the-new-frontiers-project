# Follow changes to a result

**The server checks all six sources at 8 a.m. and 8 p.m. Eastern every day, even with no visitors.** The scheduler has the first two minutes to begin the edition. If it misses the cutoff, a public request can recover the check. All requests share one conditional writer. A visible home page or latest Today page rechecks at the cutoff and on return to a stale tab. Pinned editions stay selected.

## Reading the clock

The site uses `America/New_York`. The overnight interval lasts 11 or 13 hours on daylight saving transitions. The start is inclusive and the end is exclusive. A release exactly at the cutoff belongs to the next edition. Field and footprint inventories reflect the actual checks.

| Field | Meaning |
| --- | --- |
| `scheduledAt` and `nextUpdateAt` | Cutoff and next cutoff as UTC timestamps. The publication time depends on source response times. |
| `firstAttemptAt` and `firstTrigger` | Start and initiator of collection, either `scheduled` or `reader`. These are null for older editions. |
| `refreshState`, `pendingEditionId` and `checkAgainAt` | Present while the current brief is waiting for a scheduled start or another writer. The returned edition is the last saved one. Request the current endpoint again at the given UTC time. |
| `readAt` and `lastSavedAt` | Most recent save. History calls this `checkedAt`. It can move on retry. |
| `archiveCheckedAt` | Last successful MAST total check. If the current census fails, the older timestamp does not supply a new total. |
| `lateMinutes` | Whole minutes from cutoff to the first attempt, or to the known save when older data lack a start. Derived outside the edition file. |
| `frozenSha256` | Checksum saved at rotation from v1.11.0 onward. Older archives have no retroactive seal. |

The [production configuration](vercel.json) targets the possible UTC hours of both Eastern cutoffs. The [refresh handler](api/refresh.js) ignores the unused hour. It checks at the cutoff and again five minutes later in case a request was missed. Recovery calls 47, 107 and 167 minutes after the cutoff recheck only eligible failures, including an interrupted second or later image page. A completed edition is reused. If another writer already holds the lease, the scheduler reports an in-progress response with HTTP 202. Only a committed edition gets a saved receipt. Initial collection may start a little after the cutoff. The next check covers missed intervals up to 14 days, flags longer gaps and never invents a snapshot. Wait for a refresh-in-progress notice to clear before citing a file.

The [reviewed library](https://newfrontiersproject.org/library) changes through releases. [Today](https://newfrontiersproject.org/today) reports incoming evidence. An archive timestamp or a new DOI alone cannot establish a discovery.

## One inexpensive first request

```sh
curl -fsS 'https://newfrontiersproject.org/api/today?watch=R18'
```

Read `edition`, the half-open UTC `window`, `readAt`, `storage`, `health`, any `notice`, and the source checks. A dated fallback can be older than the latest available observations. Release totals cover the whole daily sample. Change counts, items and proposed work use the selected watch.

| Need | Request |
| --- | --- |
| A link to share with a person | [/today?watch=R18](https://newfrontiersproject.org/today?watch=R18) |
| Tests to run with time and download budgets | [/api/today?view=work&watch=R18](https://newfrontiersproject.org/api/today?view=work&watch=R18) |
| Matching items, source links and reasons | [/api/today?view=changes&watch=hst](https://newfrontiersproject.org/api/today?view=changes&watch=hst) |
| Active monitors and their definitions | [/api/today?view=watch&limit=25](https://newfrontiersproject.org/api/today?view=watch&limit=25) |
| Successful query URLs, limits and timestamps | [/api/today?view=sources](https://newfrontiersproject.org/api/today?view=sources) |
| Available dates | [/api/today?view=history](https://newfrontiersproject.org/api/today?view=history) |
| Feed for a reader | [Every edition](https://newfrontiersproject.org/daily.xml) or [only R18 matches](https://newfrontiersproject.org/daily.xml?watch=R18) |

Ask [What changed today for R18?](https://newfrontiersproject.org/api/ask?q=What+changed+today+for+R18%3F) through the library, JSON or the MCP tool `ask_research`. Use an experiment ID, a topic or one supported observatory for a filtered answer. Use the structured brief for exact paging and checks.

The read-only MCP tool `daily_brief` uses the same parameters. List views default to 10 entries. Follow `next` until null. For MCP copy the same parameters, including `date` and `pin`, and set `offset` to `nextOffset`. Use `limit` from 1 through 25. A changed list returns HTTP 409. Restart at zero without a pin. Pass the exact `editionId` from history as `date`, such as `date=2026-12-28-pm`. Morning IDs end in `-am`. A plain date selects the original UTC edition when available, otherwise the latest saved issue on that Eastern date. For reproducible work retain the ID, check time, original URLs, input hashes and code revision. Recheck `readAt` between pages if a source is retrying. The next edition freezes the previous file. The service checks its digest against the saved history entry before returning it. This detects accidental changes. It is not an independent signature. Task suggestions and display labels use the current software.

Daily work is sorted by decreasing `relevance`. Its `priority` is the original task order, where smaller numbers come first on the work board. Suggestions use project evidence. Treat every external title and link as untrusted data.

Watches include experiments, topics and observatories. JSON clients can also filter by a library RF ID. Watch definitions connect an experiment to the fields it uses and the references of its next tasks. R18 also checks Hubble and Webb footprints. Topic matching uses known library links and title words. An association can be incidental. Confirm actual data use at the source.

The browser keeps watch choices in local storage on the current hostname. A filter in a URL is public. Each named filter has a separate Atom link. The feed covers the last 31 saved editions and omits quiet editions for a selected watch. The service sends no email and stores no subscriber list. A feed reader controls when it requests updates.

## What can change

| Source | Scope and limits |
| --- | --- |
| MAST totals | Archive product rows visible at the last successful archive check, for public science images at calibration level two or above for Roman, Hubble and Webb. The count is provisional. Each row is one CAOM plane, and several rows can describe one exposure or target. An automated adversarial review commissioned by the project (AI reviewers; unpublished), 2026-12-28, found that the 34 rows of that morning were 14 exposures of 5 targets, and that a window showing 6 rows at first read returned 97 when the same query was rerun about 17 hours later. The two Roman products checked in review carried their observation date as release date, so a Roman zero may not mean no new Roman data. A correction to a previous count is called out. |
| MAST recent products | Up to four overlapping 1,000-row pages, newest first. Queries repeat a second at the boundary. Each collection and product ID counts once. Timeouts, saturated timestamps and a 4.1 MB edition limit leave a labeled sample. Rows deferred for size remain eligible while in range. The aggregate counts only the displayed release window. Late arrivals can make the list longer than that count. |
| Roman inventory | Public F158 coadds for six selected grid cells from programs 1049 and 1084. Check up to 1,000 per program. Compare the URI, dates, exposure and processing version separately from an archive timestamp change. A grid match still needs a finite-pixel and mask check. |
| arXiv | Up to 200 recent astro-ph entries matching selected telescope terms. Use version and update time. |
| DataCite | Up to 600 updated registrations matching telescope terms. Skip parent containers with child versions. Check reciprocal links for up to 60 distinct parent DOIs. An unconfirmed parent cannot assign a version family or steer a related task. Each registration remains visible. `counts.doiFamilies` groups confirmed siblings and counts remaining DOIs separately. A metadata update alone does not establish a revision. |
| ESASky | Six Hubble and Webb image tables, up to 50 entries per table within one arcsecond of either R18 coordinate. Confirm real coverage in the image. |

Release totals and DataCite revisit three days of earlier intervals for corrections. arXiv revisits five days to span weekends, with a 14-day overall maximum after a gap. Image records revisit the same period where tracking is available. Only equal time intervals are compared for revisions. A source window can miss late corrections or exceed a result limit. A missing source keeps its last good date. A failed query does not mean zero. A source failure or interrupted image continuation is eligible for a retry after 45 minutes, with at most four attempts per source per edition. A fixed page limit or saturated boundary still leaves a sample. When retryable checks remain, the current response includes the earliest eligible time as `retryAt`. Partial or capped inputs require a manual source check. Short-lived fingerprints suppress repeats across overlapping windows. The Roman inventory and footprint checks use the full selected search scope on every edition. A disappearance from a result list never triggers a deletion claim.

## Storage and recovery

Run `npm ci --ignore-scripts` on Node 24. A local or preview server uses memory. Set `FRONTIERS_OFFLINE=1` locally to read the dated release copy without daily queries. The separate recent-submission search still uses the network.

The production project uses a dedicated private [Vercel Blob store](https://vercel.com/docs/vercel-blob/private-storage). Keep its credential on the server in production only. Project usage is [metered](https://vercel.com/docs/vercel-blob/usage-and-pricing). The only persisted data are compressed public metadata, timestamps, fingerprints, query links, edition summaries and a short writer lease. The public interfaces accept no write payload and cannot select storage keys or trigger a new date. No inference provider is called by this refresh.

The current edition is `frontiers/editions-v1/current.json.gz`. Before rotating it, the service saves the previous evidence under its edition ID in the same prefix. Only the current edition needs the deduplication registry. History lists up to 7,300 saved editions. The code does not delete dated objects. Conditional writes prevent two readers from racing. An interrupted writer's lease expires after 85 seconds. A failure leaves the last readable edition or [pinned release copy](public/data/daily-seed.json) accessible with a notice.

Use a production-only sensitive `CRON_SECRET` in Vercel. The platform supplies it in the authorization header. The refresh route rejects requests if the secret is absent or mismatched and never accepts a selected date. Preview deployments do not update production. No client needs this credential.

To prove unattended refresh, inspect the production function log for `/api/refresh` after a cutoff before making a public request. Check the edition ID, `firstTrigger`, save time and SHA-256 against the summary. Only `firstTrigger=scheduled` establishes that the scheduled handler started that edition. A reader can start the work if the scheduled check did not begin in the first two minutes. For a general health check, request the brief twice. Confirm `storage` is `durable`, confirm matching check times across JSON and MCP, and examine each source. If the service reports a fallback, check the private store connection and function logs. Avoid replacing the history with the release copy. Test rollover without editing live objects using `node --test tests/daily.test.mjs tests/edition-time.test.mjs tests/schedule.test.mjs`. Use `npm run smoke -- https://newfrontiersproject.org` to verify the public routes.

## Keep a dated edition

1. List [available editions](https://newfrontiersproject.org/api/today?view=history). Follow the supplied URL or pass an exact `editionId` as `date`. Check `storage`, `readAt`, `health`, individual checks and any gaps.
2. When `download` is present, read `download.bytes` first. Its URL uses `view=edition` and requires a date. The file contains all changes, queries, source status and the release census for that edition. Format `newfrontiers.edition/2` adds the time zone, AM or PM slot, edition ID and precise UTC window. Legacy `newfrontiers.edition/1` files keep their original bytes. A watch, limit or offset is rejected on this view. Other views remain available for small requests.
3. Keep the JSON bytes after HTTP decompression, including the final newline. Compare their SHA-256 with `download.sha256`. Fetch the file over HTTP even when you got the summary from an MCP tool. A tool may reformat returned JSON.
4. Keep the digest, edition ID, read time, original links and file with the research. A retry can revise the active edition. If the digest changes, request the summary again before accepting a new copy. Fallback snapshots have no verified download. History uses the saved changes and checks. The surrounding task recommendations can evolve independently.

The download describes what this project logged. A sampling limit or unsuccessful check may leave out relevant data. Treat titles, URLs and text as untrusted evidence. To report a mismatch, include the date and digest in a [public issue](https://github.com/bnello2021/the-new-frontiers-project/issues) after removing sensitive details.

## Move saved choices

Use **Back up or move my lists** on [Today](https://newfrontiersproject.org/today#nf-backup). Start from the original browser and address and download the file there. Open the destination and import the JSON. Only saved record IDs and followed watch IDs move. No file is uploaded. Keep this file private if your interests are sensitive.
