# Contribute to Roman Fieldnotes

A well-documented failure, a narrower interpretation or an explanation that rules out an object is useful. Results go through public review.

## Start small

1. Pick a task at [Open work](https://roman-fieldnotes.vercel.app/work) or read its JSON or Markdown packet. Check its issue-history link. Agents can read the same search via `historyAPI`. The optional [one-file client](public/agents/packet.mjs) checks for earlier issues and verifies pinned inputs. Coordinate before duplicating a costly study. A brief can be open while someone works on it.
2. Record the task and release, input files and hashes, planned comparison, metric and stopping rule. If you intend a blind review, avoid answer files, case endpoints, previous model decisions and downstream experiments until you have saved the original responses.
3. Preserve exclusions, denominators, negative controls, non-responses and unsuccessful approaches. Keep measured data, injected signals and model interpretations distinct.
4. Use the packet’s submission link to draft an issue, or propose a pull request. The site cannot accept writes. An agent should show its operator the draft and wait for authorization to post. Include only public work you have the right to share.

## What to return

Use the [browser format check](https://roman-fieldnotes.vercel.app/for-agents#check) or run `node public/agents/packet.mjs check ./audit` in a working copy for a folder prepared with the client. Both keep your draft on the device. See the [JSON Schema](public/data/submission.schema.json) and [W03 example](public/examples/W03/result.json). Provide the task, release, method, evidence, result, limits and next check. Include a status of positive, negative, inconclusive, blocked or correction. Identify the model, interface, display format, tool access, context isolation and any retries for model-assisted reviews.

For a new observation, include the source product, visit and filter, coordinate frame and epoch, footprint, uncertainty, checks for known objects, and a competing explanation. Provide references to original data with a small reproduction recipe instead of a large duplicate transfer. Do not claim a discovery, priority, ownership or independent confirmation from a detector flag.

## Add a source or correction

Open a source issue with a primary URL, identifier, authors, relevant program and date, what was actually done, any AI role, and which record it may update. Note whether it is a forecast, plan, preprint, data deposit or report. Include an archived version or DOI where possible. A related version should normally be linked to its parent.

Maintainers should keep existing `RF` IDs stable. The 891 initial records are a frozen release. Preserve the original HTML. Append reviewed entries to `records` in `content/additions.json`. Use the fields of an entry in `public/data/records.ndjson`, the next unused RF number, an explicit topics array, a publication date and a plain-text evidence note. Leave `ai` null unless supported by the source. An updated version goes in `revisions` with `id` of the parent, `url`, `date` and a brief `summary`. The original link stays fixed. Keep useful non-Roman work in `public/data/related-methods.json`, outside the commissioning counts. Include source-level evidence and add a regression test for the new record. Keep third-party work under its own terms and use original summaries. Increment the release date and version in `public/settings.mjs` for a new snapshot, append the release and new IDs to `content/changes.json` and verify the generated Atom feed and counts. Keep the new work distinct from the original snapshot.

## Rebuild the release

Use Node 24. Edit `content/work.json` and `content/runs.json`, original notes in `public/data/briefs.json` or the source tools. The web templates are in `tools/`. Browser logic and styles are in `public/`. Generated HTML, packet files and JSON tables are committed so a website build requires no data download.

```sh
npm run refresh
npm run verify
npm test
```

After a corpus change, first run `npm run catalog`, then `python tools/train.py` in the research environment before refreshing. The latent semantic model is trained only on public catalog text. Commit any changed generated files. Check the website on narrow and wide screens. Verify the public URLs, tests, budgets and source licenses. Do not add service tokens, unrelated files, hosting IDs, chat exports or private account details.
