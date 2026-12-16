# Admin extraction limitations

These constraints supplement the [MVP limitations](../03-limitations.md) and [PDF extraction limitations](../pdf-extraction-workflow/03-limitations.md).

## What a completed run means

- Completion means the workflow finished. A reference row can still lack a verified unit, and a readable observation can still lack a confirmed report.
- Labcorp fixture `322000` includes an [unassigned sixth page](../pdf-extraction-workflow/03-limitations.md#unassigned-pages). Keep its eGFR and potassium readings available for developer review only.
- A fixture can contain several unrelated cases. Its filename, test number and run history cannot establish a client’s identity.
- A one-reader draft has no consensus. Keep it distinguishable from a three-reader result wherever drafts are offered.

## Progress and storage

- Pages finish out of order. A count of checked pages cannot predict the remaining time for image review or report reconciliation.
- A dropped stream is a connection issue. Check the execution before offering a new paid run. Show unavailable usage or cost figures as unknown.
- Local output folders are private to the machine that created them. Removing them removes the saved files needed for replay. Hosted steps need shared private storage.
- The SDK execution history and the application’s saved reports have different purposes. A progress stream alone cannot reconstruct the original PDF or its verified evidence.

## Access

Use synthetic PDFs only. Follow the [admin permission questions](../05-open-questions.md#7-admin-and-provider-permissions) when separating developer access from invitation management. A provider must never receive raw diagnostics through the admin endpoints.

## Admin runner

- The form accepts one synthetic PDF of up to 4 MB. A PDF header alone cannot guarantee that the document can be parsed.
- Running all fixtures starts groups of workflows. A slow PDF delays the next group. Separate batch submissions each have their own concurrency limit.
- History reads the app’s index and completion files. A large history increases storage reads. The SDK’s stored activity can expire separately from the saved results.
- **Run again** incurs new charges. There are no cancel or delete controls. CLI outputs are outside the app index.
- An approximate row can include neighboring text. A page-only citation has no highlight. Zoom enlarges the saved image, so use **Open PDF** for more detail. Page links depend on PDF viewer support.
