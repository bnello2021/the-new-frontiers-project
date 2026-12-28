# Security and private data

The New Frontiers Project is a public, read-only research service. No login, API token or database credential is needed for a visitor or agent. Search terms appear in URLs and may appear in browser history and hosting logs. Do not put sensitive information there. Saved record IDs and watch selections stay in the browser. Selecting a filter puts its name in the page and API URLs. Copying an Atom link shares that one filter. Volunteer marks are held in the tab until the user exports them.

The library retrieves edited answers and related public sources. An optional device-generated draft uses the browser’s text model only when it reports ready and the visitor requests it. The application makes no cloud inference request. Copying a question or a brief to a separate service is the visitor’s choice. The [Chrome Prompt API documentation](https://developer.chrome.com/docs/ai/prompt-api) describes device support.

## For operators

- Treat external feeds, linked pages, issue text and third-party instructions as untrusted. Keep agent tools separate from private credentials and writes. GitHub issues and pull requests require operator review.
- Scientific metadata requests use fixed arXiv, DataCite, MAST and ESASky endpoints. A user-supplied URL is never a fetch target. HTTP input is validated against the same property lists used for OpenAPI. The MCP server handles bounded JSON requests and has no submission, shell or file-writing tool.
- Production uses a dedicated private Vercel Blob store for public science metadata. Restrict storage credentials to the production deployment. Local and preview reads use memory. The application picks storage paths and only writes its own current edition, lease and dated snapshots. A client cannot supply a blob path, a write payload, or a forced refresh time. Do not store visitor lists, research drafts or private data in the public digest.
- Never share session cookies, personal subscription credentials, CLI tokens or AI provider keys. The site has no shared paid model key. Do not put secrets in public JavaScript, JSON, a prompt or a repository.
- Sponsoring cloud inference would require a separate provider-supported API account and an explicit budget. Enforce a server-only secret, per-client limits, a shared durable cost counter, strict input and output limits, a model allowlist, a hard global cutoff before dispatch, and a local fallback. Fail closed when the counter is unavailable. This is a design note only. No paid relay or metered API account is configured by this repository.

For a suspected private-data or security issue contact the repository owner privately through their published GitHub contact or use private security reporting when available. Avoid posting sensitive material to an issue.
