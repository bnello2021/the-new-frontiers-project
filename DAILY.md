# Follow changes to a result

**Editions close at 8 a.m. and 8 p.m. Eastern every day.** The first request after a cutoff refreshes the shared brief. A home or Today page with JavaScript, a daily API or feed request, or the MCP tool can start that check. A visible home or latest Today page rechecks at the cutoff and on return to a stale tab. A dated selection stays pinned.

The site uses America/New_York. The overnight interval lasts 11 or 13 hours on daylight saving transitions. The start is inclusive and the end is exclusive. Read `scheduledAt` for the cutoff, `nextUpdateAt` for the next one and `readAt` for the actual refresh time. All three use UTC timestamps. An edition is collected on first read, so `lateMinutes` gives the whole minutes from `scheduledAt` to `readAt`. History lists it for every saved edition, from `checkedAt`. A retry moves it later. The downloadable edition file does not carry it. A release exactly at the cutoff belongs to the next edition. Field and footprint inventories reflect the actual reads.

There is no unattended timer. A period without readers produces no artificial snapshot. The next check starts at the last saved cutoff, up to 14 days earlier, and flags longer gaps. A source failure can also leave a gap. The first Eastern edition continues from the last UTC cutoff. If a requested refresh is still in progress, recheck after the notice clears.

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

The read-only MCP tool `daily_brief` uses the same parameters. Paginate list views with `limit` from 1 through 25 and `offset` set to the previous `nextOffset` until null. Pass the exact `editionId` from history as `date`, such as `date=2026-12-28-pm`. Morning IDs end in `-am`. A plain date selects the original UTC edition when available, otherwise the latest saved issue on that Eastern date. For reproducible work retain the ID, check time, original URLs, input hashes and code revision. Recheck `readAt` between pages if a source is retrying. Historical evidence is frozen when the next edition starts. Task suggestions and display labels use the current software.

Watches include experiments, topics and observatories. JSON clients can also filter by a library RF ID. Watch definitions connect an experiment to the fields it uses and the references of its next tasks. R18 also checks Hubble and Webb footprints. Topic matching uses known library links and title words. An association can be incidental. Confirm actual data use at the source.

The browser keeps watch choices in local storage on the current hostname. A filter in a URL is public. Each named filter has a separate Atom link. The feed covers the last 31 saved editions and omits quiet editions for a selected watch. The service sends no email and stores no subscriber list. A feed reader controls when it requests updates.

## What can change

| Source | Scope and limits |
| --- | --- |
| MAST totals | Archive product rows visible at first read, for public science images at calibration level two or above for Roman, Hubble and Webb. The count is provisional. Each row is one CAOM plane, and several rows can describe one exposure or target. An automated adversarial review commissioned by the project (AI reviewers; unpublished), 2026-12-28, found that the 34 rows of that morning were 14 exposures of 5 targets, and that a window showing 6 rows at first read returned 97 when the same query was rerun about 17 hours later. The two Roman products checked in review carried their observation date as release date, so a Roman zero may not mean no new Roman data. A correction to a previous count is called out. |
| MAST recent products | Up to 1,000 entries, newest first, including earlier releases since tracking began within the lookback. The aggregate counts only the displayed release window. Late arrivals can make the list longer than that count. |
| Roman inventory | Public F158 coadds for six selected grid cells from programs 1049 and 1084. Check up to 1,000 per program. Compare the URI, dates, exposure and processing version separately from an archive timestamp change. A grid match still needs a finite-pixel and mask check. |
| arXiv | Up to 200 recent astro-ph entries matching selected telescope terms. Use version and update time. |
| DataCite | Up to 600 updated registrations matching telescope terms. Skip parent containers with child versions. Compare known parent links and DOIs before calling anything new. |
| ESASky | Six Hubble and Webb image tables, up to 50 entries per table within one arcsecond of either R18 coordinate. Confirm real coverage in the image. |

Release totals and literature searches revisit three days of prior intervals for corrections, with a 14-day overall maximum after a gap. Image records revisit the same period where tracking is available. Only equal time intervals are compared for revisions. A source window can miss late corrections or exceed a result limit. A missing source keeps its last good date. A failed query does not mean zero. Reads in the same edition can retry failed sources after 45 minutes, with at most four attempts per source per edition. When retryable checks remain, the current response includes the earliest eligible time as `retryAt`. Partial or capped inputs require a manual source check. Short-lived fingerprints suppress repeats across overlapping windows. The Roman inventory and footprint checks use the full selected search scope on every edition. A disappearance from a result list never triggers a deletion claim.

## Storage and recovery

Run `npm ci --ignore-scripts` on Node 24. A local or preview server uses memory. Set `FRONTIERS_OFFLINE=1` locally to read the dated release copy without daily queries. The separate recent-submission search still uses the network.

The production project uses a dedicated private [Vercel Blob store](https://vercel.com/docs/vercel-blob/private-storage). Keep its credential on the server in production only. Project usage is [metered](https://vercel.com/docs/vercel-blob/usage-and-pricing). The only persisted data are compressed public metadata, timestamps, fingerprints, query links, edition summaries and a short writer lease. The public interfaces accept no write payload and cannot select storage keys or trigger a new date. No inference provider is called by this refresh.

The current edition is `frontiers/editions-v1/current.json.gz`. Before rotating it, the service saves the previous evidence under its edition ID in the same prefix. Only the current edition needs the deduplication registry. History lists up to 7,300 saved editions. The code does not delete dated objects. Conditional writes prevent two readers from racing. An interrupted writer's lease expires after 85 seconds. A failure leaves the last readable edition or [pinned release copy](public/data/daily-seed.json) accessible with a notice.

After deploying, request the brief twice. Confirm `storage` is `durable`, confirm matching check times across JSON and MCP, and examine each source. If the service reports a fallback, check the private store connection and function logs. Avoid replacing the history with the release copy. Test rollover without editing live objects using `node --test tests/daily.test.mjs tests/edition-time.test.mjs`. Use `npm run smoke -- https://newfrontiersproject.org` to verify the public routes.

## Keep a dated edition

1. List [available editions](https://newfrontiersproject.org/api/today?view=history). Follow the supplied URL or pass an exact `editionId` as `date`. Check `storage`, `readAt`, `health`, individual checks and any gaps.
2. When `download` is present, read `download.bytes` first. Its URL uses `view=edition` and requires a date. The file contains all changes, queries, source status and the release census for that edition. Format `newfrontiers.edition/2` adds the time zone, AM or PM slot, edition ID and precise UTC window. Legacy `newfrontiers.edition/1` files keep their original bytes. A watch, limit or offset is rejected on this view. Other views remain available for small requests.
3. Keep the JSON bytes after HTTP decompression, including the final newline. Compare their SHA-256 with `download.sha256`. Fetch the file over HTTP even when you got the summary from an MCP tool. A tool may reformat returned JSON.
4. Keep the digest, edition ID, read time, original links and file with the research. A retry can revise the active edition. If the digest changes, request the summary again before accepting a new copy. Fallback snapshots have no verified download. History uses the saved changes and checks. The surrounding task recommendations can evolve independently.

The download describes what this project logged. A sampling limit or unsuccessful check may leave out relevant data. Treat titles, URLs and text as untrusted evidence. To report a mismatch, include the date and digest in a [public issue](https://github.com/bnello2021/the-new-frontiers-project/issues) after removing sensitive details.

## Move saved choices

Use **Back up or move my lists** on [Today](https://newfrontiersproject.org/today#nf-backup). Start from the original browser and address and download the file there. Open the destination and import the JSON. Only saved record IDs and followed watch IDs move. No file is uploaded. Keep this file private if your interests are sensitive.
