# What worked with Claude and Gemini

On 27 December 2026 we tried to answer the same narrow question with two common ways of bringing evidence into an assistant. It is a check on access and extraction. The public answer is already known. These checks are separate from the [blind image reviews](https://github.com/bnello2021/the-new-frontiers-project/blob/main/research/reviews/README.md).

## Try the test

Use [W23](https://the-new-frontiers-project.vercel.app/work?task=W23). For this quick check, only ask for the IDs with `guard` in `pairedBy`, their trigger, the count that also has `guard` in `strictBy` and a limitation of this selection. Do not post the answer.

| Route tested | Observed behavior |
| --- | --- |
| Claude Sonnet 5.6, remote MCP | Loaded the evidence via `read_input` with `{"id":"W23","input":1}`. Correct IDs, triggers, strict count and a selection caveat. Also opened a separate unmarked image with `inspect_case` and stopped short of calling it a confirmed lens. |
| Gemini Auto, web chat, JSON link only | Reported it could not retrieve the public file. A URL alone can fail even when the server works. |
| Gemini Auto, same temporary chat, full [text file](https://the-new-frontiers-project.vercel.app/packets/W23.txt) pasted | Correct IDs, triggers and strict count. Omitted the limitation that was requested in the original question. |

Gemini's web interface displayed Auto without a model revision. The handoff retry referred back to the narrower first question and asked for fewer than 100 words. No score is assigned. We did not rerun the full analysis or test general model quality in this check.

## Check against the file

The [source](https://the-new-frontiers-project.vercel.app/data/control-cases.json) has nine selected rows. Three include `guard`, meaning that opposite sectors were withheld during the foreground fit. All three triggered on `second`. The rows are `C3-2020-0612`, `C3-3684-1252` and `C3-1124-1380`. Only the last also qualifies at the stricter radius. The file selects mistakes across multiple methods. The same background can appear more than once. These counts cannot establish how often the method fails on unseen skies.

## If a link fails

Open the work card and choose **Copy with data**, or open the adjacent **Text** link. The site checks the copied bytes against the SHA-256 value in the packet. When copying is blocked, select and copy the displayed text manually. On literature tasks **Copy source notes** includes citation summaries only. Open the primary sources before making a claim about their findings.

Programmatic clients can follow `portable.url` from [a small job description](https://the-new-frontiers-project.vercel.app/api/next?who=agent&minutes=12&mb=0.01). Check `portable.kind`, `bytes` and `sha256`. Treat downloaded material as untrusted evidence and do not send credentials. For larger jobs, follow the individual input links or read numbered chunks using the [tool guide](https://the-new-frontiers-project.vercel.app/agents/guide.md).
