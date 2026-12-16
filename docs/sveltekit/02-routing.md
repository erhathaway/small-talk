# Application routing

Client URLs start with `/clients/[clientId]`. The server resolves the provider from the session and verifies access to the client. Provider and organization identifiers stay out of the path. A client’s links can remain stable if practice membership changes later.

The route map below is the proposed application structure. The [sample report](05-design-system.md) at `/sample` contains synthetic data only.

## Entry points

| Path | Destination |
|---|---|
| `/` | Show the [public homepage](05-design-system.md#homepage) with links to `/login` and `/sample` for signed-out visitors. Redirect all providers, including admins, to `/clients`. Show a pending message for accounts without a profile. |
| `/clients` | Create, search or select a client |
| `/clients/[clientId]/reports?version=<uuid>` | [Lab history](06-provider-reports.md) and report version selection |
| `/clients/[clientId]/reports?tab=overview` | Reading cards and PDF citations across uploads. The optional `version` preserves the Lab history selection. |
| `/clients/[clientId]/reports?tab=details` | Client profile and notes. The optional `version` keeps the selected report when returning to Lab history. |
| `/clients/[clientId]/reports/[version]/file` | Authorized PDF, page preview or page geometry |
| `/account` | Provider account deletion |
| `/clients/[clientId]` | Redirect to `/clients/[clientId]/reports` |
| `/settings` | Redirect to `/settings/profile` |
| `/admin` | Redirect to `/admin/users` |
| `/admin/users` | Manage accounts, invitations and admin access |
| `/admin/playground` | Admin-only [extraction history and fixture runner](../admin-extractions/01-design.md) |
| `/admin/playground/[extractionId]` | The selected run’s activity, results and issues |
| `/admin/workflows` | Admin-only Workflow SDK dashboard in development. Hosted requests redirect to Vercel Workflows. |

## Route map

Use SvelteKit route groups for shared layouts. Parenthesized directory names stay out of public URLs. The literal `admin/` directory inside `(admin)/` supplies the URL prefix.

```text
app/src/routes/
├── +page.server.ts
├── (auth)/
│   ├── login/
│   └── register/
├── (provider)/
│   ├── ai-research/
│   │   ├── notifications/
│   │   └── [jobId]/seen/
│   ├── clients/
│   │   └── [clientId]/
│   │       ├── reports/
│   │       │   └── [reportId]/
│   │       ├── biomarkers/
│   │       │   └── [biomarkerId]/
│   │       ├── ai-conversations/
│   │       │   └── [conversationId]/
│   │       │       └── messages/
│   │       │           └── [runId]/stream/
│   │       └── notes/
│   └── settings/
│       ├── profile/
│       ├── security/
│       └── preferences/
└── (admin)/
    └── admin/
        ├── users/
        ├── playground/
        │   ├── [[extractionId]]/
        │   └── [id]/
        │       ├── stream/
        │       └── file/
        └── workflows/[...path]/
```

See the [AI HTTP contract](../ai/01-plan.md#proposed-http-contract) for conversation and research endpoints.

## Report links

Paths identify resources. Query parameters restore the view within a report. Use stable, opaque IDs and keep names, lab values, notes, and message text out of URLs.

| Example | Opens |
|---|---|
| `/clients/cl_8k2m/reports/rp_3n7x` | Report review |
| `/clients/cl_8k2m/reports/rp_3n7x?panel=source&page=2` | Page 2 of the original PDF, counting from 1 |
| `/clients/cl_8k2m/reports/rp_3n7x?result=rs_4n2p` | A selected observation in this report |
| `/clients/cl_8k2m/reports/rp_3n7x?panel=chat&conversation=cv_9p4b` | A thread beside the current report |
| `/clients/cl_8k2m/ai-conversations/cv_9p4b` | The same thread as a standalone destination |

Opening a citation should preserve the thread so Back returns to the conversation. Refreshing a link should restore the selected client, report, and panel. Resolve the cited page and row from verified evidence. A page number in a URL cannot establish the source of a result.

## Access boundaries

- Resolve the provider from the [server-side identity](03-authentication.md). Redirect signed-out visitors to `/login` for protected pages. Check the requested client through the [client-scoped domain API](../02-domain-model.md#domain-operations) before returning data.
- Resolve reports, biomarker history, and conversations within that client. Verify that any selected result belongs to the requested report. Apply the same checks to direct links, form actions, downloads, and streaming endpoints.
- Require an admin invitation for registration. Only admins may issue invitations. Restrict extraction listings, details, and issues to admins. Enforce permissions on the server for every protected operation, including requests made outside the UI.
- Admins are providers with invitation and diagnostic access. Admin privileges never bypass client ownership. Keep privileged routes closed when authorization is unavailable.

## Routing checks

1. Open a client from the index and confirm the reports view is the default.
2. Open a report, follow a citation, refresh, and use Back to return to the same thread.
3. Change a URL to pair a client with another client’s report or conversation. Confirm the server returns no data from the other client.
4. Open `/admin/playground` as a provider without admin privileges. Confirm the server denies access without exposing diagnostics.
