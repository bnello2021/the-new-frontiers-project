# Follow changes to a result

The first home page or Today visit with JavaScript, or the first daily API, MCP or feed request in a UTC day, checks the previous complete UTC day. Everyone reads the same saved edition. There is no background timer. A day without readers has no edition of its own. An open browser tab needs a fresh visit to check again.

The [reviewed library](https://the-new-frontiers-project.vercel.app/library) changes through releases. [Today](https://the-new-frontiers-project.vercel.app/today) reports incoming evidence. An archive timestamp or a new DOI alone cannot establish a discovery.

## One inexpensive first request

```sh
curl -fsS 'https://the-new-frontiers-project.vercel.app/api/today?watch=R18'
```

Read `edition`, the half-open UTC `window`, `readAt`, `storage`, `health`, any `notice`, and the source checks. A dated fallback can be older than the latest available observations. Release totals cover the whole daily sample. Change counts, items and proposed work use the selected watch.

| Need | Request |
| --- | --- |
| A link to share with a person | [/today?watch=R18](https://the-new-frontiers-project.vercel.app/today?watch=R18) |
| Tests to run with time and download budgets | [/api/today?view=work&watch=R18](https://the-new-frontiers-project.vercel.app/api/today?view=work&watch=R18) |
| Matching items, source links and reasons | [/api/today?view=changes&watch=hst](https://the-new-frontiers-project.vercel.app/api/today?view=changes&watch=hst) |
| Active monitors and their definitions | [/api/today?view=watch&limit=25](https://the-new-frontiers-project.vercel.app/api/today?view=watch&limit=25) |
| Successful query URLs, limits and timestamps | [/api/today?view=sources](https://the-new-frontiers-project.vercel.app/api/today?view=sources) |
| Available dates | [/api/today?view=history](https://the-new-frontiers-project.vercel.app/api/today?view=history) |
| Feed for a reader | [Every edition](https://the-new-frontiers-project.vercel.app/daily.xml) or [only R18 matches](https://the-new-frontiers-project.vercel.app/daily.xml?watch=R18) |

Ask [What changed today for R18?](https://the-new-frontiers-project.vercel.app/api/ask?q=What+changed+today+for+R18%3F) through the library, JSON or the MCP tool `ask_research`. Use an experiment ID, a topic or one supported observatory for a filtered answer. Use the structured brief for exact paging and checks.

The read-only MCP tool `daily_brief` uses the same parameters. Paginate list views with `limit` from 1 through 25 and `offset` set to the previous `nextOffset` until null. Supply `date=YYYY-MM-DD` for a saved edition. For reproducible work retain the date, check time, original URLs, input hashes and code revision. Recheck `readAt` between pages if a source is retrying. Historical evidence is frozen when the next edition starts. Task suggestions and display labels use the current software.

Watches include experiments, topics and observatories. JSON clients can also filter by a library RF ID. Watch definitions connect an experiment to the fields it uses and the references of its next tasks. R18 also checks Hubble and Webb footprints. Topic matching uses known library links and title words. An association can be incidental. Confirm actual data use at the source.

The browser keeps watch choices in local storage on the current hostname. A filter in a URL is public. Each named filter has a separate Atom link. The feed covers the last 31 saved editions and omits quiet editions for a selected watch. The service sends no email and stores no subscriber list. A feed reader controls when it requests updates.

## What can change

| Source | Scope and limits |
| --- | --- |
| MAST totals | Public science images at calibration level two or above for Roman, Hubble and Webb. Several products can describe the same target. A correction to a previous count is called out. |
| MAST recent products | Up to 200 entries on the most recent complete UTC day, ordered by release time. Use the separate aggregate for counts. |
| Roman inventory | Public F158 coadds for six selected grid cells from programs 1049 and 1084. Check up to 1,000 per program. Compare the URI, dates, exposure and processing version separately from an archive timestamp change. A grid match still needs a finite-pixel and mask check. |
| arXiv | Up to 200 recent astro-ph entries matching selected telescope terms. Use version and update time. |
| DataCite | Up to 600 updated registrations matching telescope terms. Skip parent containers with child versions. Compare known parent links and DOIs before calling anything new. |
| ESASky | Six Hubble and Webb image tables, up to 50 entries per table within one arcsecond of either R18 coordinate. Confirm real coverage in the image. |

The release census and literature searches overlap at least three earlier days, with a maximum 14-day window after a gap. A source window can miss late corrections or exceed a result limit. A missing source keeps its last good date. A failed query does not mean zero. Same-day reads can retry failed sources after 45 minutes, with at most four attempts per source per day. Partial or capped inputs require a manual source check. Short-lived fingerprints suppress repeats across overlapping windows. The Roman inventory and footprint checks use the full selected search scope on every edition. A disappearance from a result list never triggers a deletion claim.

## Storage and recovery

Run `npm ci --ignore-scripts` on Node 24. A local or preview server uses memory. Set `FRONTIERS_OFFLINE=1` locally to read the dated release copy without daily queries. The separate recent-submission search still uses the network.

The production project uses a dedicated private [Vercel Blob store](https://vercel.com/docs/vercel-blob/private-storage). Keep its credential on the server in production only. Project usage is [metered](https://vercel.com/docs/vercel-blob/usage-and-pricing). The only persisted data are compressed public metadata, timestamps, fingerprints, query links, edition summaries and a short writer lease. The public interfaces accept no write payload and cannot select storage keys or trigger a new date. No inference provider is called by this refresh.

The current edition is `frontiers/editions-v1/current.json.gz`. Before rotating it, the service saves the previous evidence under its UTC date in the same prefix. Only the current edition needs the deduplication registry. History lists up to 3,650 saved dates. The code does not delete dated objects. Conditional writes prevent two readers from racing. An interrupted writer's lease expires after 85 seconds. A failure leaves the last readable edition or [pinned release copy](public/data/daily-seed.json) accessible with a notice.

After deploying, request the brief twice. Confirm `storage` is `durable`, confirm matching check times across JSON and MCP, and examine each source. If the service reports a fallback, check the private store connection and function logs. Avoid replacing the history with the release copy. Test rollover without editing live objects using `node --test tests/daily.test.mjs`. Use `npm run smoke -- https://the-new-frontiers-project.vercel.app` to verify the public routes.
