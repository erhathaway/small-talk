# MVP hot paths and milestones

Focus on one provider journey, in order. Use the same synthetic client and Labcorp PDF for all three milestones so the provider can trace a chat answer back to the upload.

## 1. Upload a client’s Labcorp PDF

The provider selects a client, uploads a PDF containing that client’s lab results, and sees processing progress in the client’s report list.

**Demo check.** Leave the client record and reopen it. The provider can open the original PDF and the extracted reports for that client. If the PDF contains several collection dates, the provider can distinguish them.

## 2. Read exact biomarker values

The provider opens a report and reads the biomarker name, value, units, and reference interval as printed. Selecting the source opens the relevant PDF page and highlights the row when its position is available.

**Demo check.** Compare the [synthetic glucose example](02-domain-model.md#source-attribution) with page 3 of the PDF. The result shows **92 mg/dL** and the laboratory’s **70-99 mg/dL** interval. Check a second result with a comparator such as `<0.15` and confirm the `<` survives. Missing, unreadable, or ambiguous fields show uncertainty without guessed values or generic ranges.

## 3. Chat about results and their functional nutrition interpretation

The provider opens chat from the report and asks two questions in the same thread.

1. “What was the glucose result, and what reference interval did the lab give?”
2. “How would you interpret that result from a functional nutrition perspective? What other context would help?”

**Demo check.** The first answer matches the report and includes an interactive citation to the original row or page. The follow-up uses the same result, separates interpretation from reported facts, and explains relevant uncertainty. It offers no diagnosis or treatment plan. The provider can inspect the citation and return to the conversation without losing the thread.

**Historical comparison.** Use the [Step 3 synthetic series](ai/06-step-3-plan.md#3e-historical-comparisons). Ask “How has her ferritin changed since March 2025?” Confirm the answer compares 64 and 18 ng/mL, labels the approximately 72% decrease as calculated and opens both original PDF rows. Refresh a note in the same thread and inspect a disputed value without changing the record.

Interpretation is part of the demo. The choice of [knowledge sources, retrieval, and functional ranges](05-open-questions.md#9-functional-nutrition-knowledge) remains open.
