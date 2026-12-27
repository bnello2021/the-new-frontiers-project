# Blind review protocol

[Exact shared user instructions](../../public/review/instructions.txt) · [R06 sheet hashes](../../public/review/manifest.json) · [R07 sheet hashes](../../public/review/paired/manifest.json)

Each response file contains normalized whitespace and only the requested five fields. Each field-XX.jpg was a separate no-history review, with the same files and user instructions for both reviewers. No sky coordinates, injected labels, previous answers, scores or catalog descriptions were supplied. We record what the services returned. We cannot guarantee their internal independence, image scaling, reasoning settings or reproducibility.

* Claude Sonnet 5.6, returned identifier `claude-sonnet-5-6`, through Claude Code in isolated noninteractive sessions. Medium effort, no persistence, tools or MCP servers. The added system text was “You are an independent visual reviewer for an astronomy test. Only use the supplied image. No tools. Provide observations in the requested format.”
* Gemini Auto through the web interface in a fresh temporary chat per JPEG. The interface did not expose a permanent model revision. On R06 sheet 13, an error before any rows were produced required a retry. No valid response was rerolled. R07 used the same eight matched sheets separately for each model.
* The earlier Gemini PDF pilot bundled the first five R06 sheets. It returned all 60 rows but no arc or track flags. The first 60 cases mix benchmark and unaltered pairs. The PDF result is reported separately and never substitutes for the independent JPEG trial. Format and context size both changed.

R06 uses IDs 001–180. Count the 120 benchmark rows and 120 planted targets separately. Sixty unmodified pairs measure agreement only. The R07 case numbers 201–248 repeat across two sets. The order of the two versions is mixed. Eight unchanged cases are included in both sets. The counterfactual scoring tests only the faint B location. The form’s single-set score includes every planted target, so use [the matched scorer](../../tools/paired.mjs) for a joint R07 comparison.

To run your own test, keep the scorer, keys, case endpoints and original responses away from the reviewer. Start with the blind manifest. Save the complete first result before revealing labels. A permissioned model account is optional. Humans can mark a curve by grid or click at [/review/](https://roman-fieldnotes.vercel.app/review/). Never include private chat transcripts or account details in a submission.
