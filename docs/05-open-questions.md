# Remaining open questions

Small Talk’s MVP is an internal, report-first demo with chat on demand. See the [decisions](04-decisions.md) and [MVP limitations](03-limitations.md) for settled scope. Recommendations below are proposals.

See [admin extraction questions](admin-extractions/04-open-questions.md) for run retention, configuration, imported history and developer controls.

## Where to start

These five topics have the greatest impact on the initial schema and application boundaries. The order is suggested.

| Priority | Topic | Key decision |
|---|---|---|
| 1 | [Biomarker identification](#1-biomarker-identification) | How should we match the same test across reports? |
| 2 | [Extraction consensus](#2-extraction-consensus) | When can we accept a field as reported? |
| 3 | [Report lifecycle](#3-report-lifecycle) | What survives reprocessing, correction, and deletion? |
| 4 | [Chat and memory](#4-chat-and-memory) | What context belongs to a thread? |
| 5 | [Admin and provider permissions](#7-admin-and-provider-permissions) | Can admins revoke provider access? |

Other MVP topics include [background analysis](#5-background-analysis), [client context](#6-client-context), and the [provider workspace](#8-provider-workspace). [Deferred topics](#9-functional-nutrition-knowledge) can wait.

## 1. Biomarker identification

- [ ] How should we match biomarkers across reports and handle conflicting identifiers?
- [ ] Which formulas and versioning rules should we use for calculated biomarkers?
- [ ] Which established biomarker sources should we use?
- [ ] Should we use LOINC identifiers, Labcorp test codes, or both?
- [ ] Should we load definitions on demand, synchronize them in the background, or use a library?
- [ ] How should we handle biomarkers we cannot identify?
- [ ] How should we represent panels and their constituent tests?
- [ ] Which library or implementation should handle unit conversions?

**Recommendation.** Keep the original laboratory identifiers, support multiple external identifiers, and keep unmatched results available for review.

## 2. Extraction consensus

See [workflow decisions](pdf-extraction-workflow/02-decisions.md) for the processing model and [workflow open questions](pdf-extraction-workflow/04-open-questions.md) for evidence verification, model selection, execution, consensus, and replay.

- [ ] What happens to provider corrections when a report is reprocessed?

## 3. Report lifecycle

- [ ] Can a provider upload multiple PDFs at once?
- [ ] Can a provider rename a report?
- [ ] Can a provider move a report between clients?
- [ ] Can providers view previous extraction versions?
- [ ] Can they revert to an earlier extraction?
- [ ] What happens if the identity in a PDF differs from the selected client?
- [ ] What should happen to a shared PDF, its extraction history, and corrections when only one report is deleted?
- [ ] How should deleting a report affect existing conversations and citations?

## 4. Chat and memory

- [ ] Should the agent receive the client’s entire lab history automatically or retrieve relevant information through tools?
- [ ] Can a thread compare multiple reports for the same client?
- [ ] Should a conversation start with the selected report or the client’s full history?
- [ ] Should the agent generate conversation titles automatically?
- [ ] Should the agent remember information across separate conversations for the same client?
- [ ] Can providers edit, regenerate, or delete messages?
- [ ] Can providers attach additional documents to conversations?
- [ ] Can providers stop a response in progress?
- [ ] How should we summarize long conversations?

**Recommendation.** Start with the selected report, give the agent tools to retrieve the client’s broader history, and persist memory separately for each thread.

## 5. Background analysis

Background analysis will use the Vercel Workflow SDK.

- [ ] What analyses can providers request?
- [ ] Should any analysis run automatically after ingestion?
- [ ] Can the agent request an analysis through a separate action while keeping lab tools read-only?
- [ ] Can providers reuse analyses across conversations?
- [ ] Where should completed analyses appear?
- [ ] Should new reports trigger an update to existing analyses?

## 6. Client context

All profile fields are optional. Providers can add fields beyond the initial set.

- [ ] Can providers define reusable custom fields across their clients?
- [ ] Should custom fields support text, numbers, dates, selections, and lists?
- [ ] Should client context retain a history of changes?
- [ ] Can the agent propose updates to client context?
- [ ] Should extracted information automatically populate client profiles?
- [ ] How should we handle conflicting demographic information across reports?

## 7. Admin and provider permissions

Admins are providers with access to invitations and developer diagnostics. The [authentication design](auth/01-design.md) covers both invitation and direct account creation.

- [ ] Which operators should be able to create accounts if Neon requires its separate admin role? Which signed events fire for admin-created accounts?
- [ ] How should we verify ownership before applying **Provider + Admin** to an invitation or pre-created account?
- [ ] Should invitation history record the creation method and requested permissions? How should a pending invitation convert to a pre-created account?
- [ ] How should we finalize [provider registration](sveltekit/03-authentication.md#invitation-and-registration) if Neon creates the account but the application transaction fails?
- [ ] Can admins revoke provider access?
- [ ] Can developers rerun individual model extractions or resolve disagreements?

## 8. Provider workspace

Reports open first. Chat is available on demand.

- [ ] What does the provider see immediately after signing in?
- [ ] How are clients organized and searched?
- [ ] Should structured results appear alongside the original PDF?
- [ ] Should chat open in a side panel?
- [ ] Can providers compare two reports side by side?
- [ ] How should we visualize biomarker trends?
- [ ] Where do providers make corrections?
- [ ] What should the interface look and feel like?

## 9. Functional nutrition knowledge

**Deferred.** These questions concern knowledge sources and methodology. [Discussing the results from a functional nutrition perspective](06-hot-paths.md#3-chat-about-results-and-their-functional-nutrition-interpretation) is part of the MVP.

- [ ] Which sources should inform functional nutrition interpretations?
- [ ] Which books, research papers, or training materials should providers supply?
- [ ] Should Small Talk maintain functional reference ranges?
- [ ] Can providers define their own preferred ranges?
- [ ] When should interpretations cite supporting literature?
- [ ] Do we need retrieval over curated sources?
- [ ] Can providers customize how the agent interprets results?
- [ ] How should the agent attribute client evidence, curated knowledge, and general model knowledge?

## 10. Beyond the MVP

### White-label portal and shared access

- [ ] How should providers invite clients and release selected results to a branded portal?
- [ ] Can clients view complete PDFs or only selected evidence?
- [ ] Can either party explicitly share a conversation?
- [ ] How should practices and organizations grant multiple providers access to one client?

### Production readiness

- [ ] How should multifactor authentication and account recovery work?
- [ ] Which privacy requirements, vendor agreements, and HIPAA obligations apply before real use?
- [ ] What retention and deletion windows apply to PDFs, backups, and external services?
- [ ] Which AI providers, routes, and fallbacks are permitted?
- [ ] Which events need auditing beyond database writes?
- [ ] How should we keep sensitive content out of logs, workflow history, and traces?
- [ ] How should development storage, database branches, deployments, CI/CD, monitoring, and evaluation be isolated and managed?
