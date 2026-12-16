# Admin extraction open questions

Use the [decisions](02-decisions.md) and [limitations](03-limitations.md) as the baseline.

## Storage and history

- [ ] When does the run index need pagination or a Neon table? How long should synthetic runs and their private files be retained?
- [ ] Should developers be able to import a CLI result as a read-only run? How should imported results identify the original models, prompt and run?
- [ ] Which activity details should remain available after SDK stream retention expires?

## Execution and review

- [ ] Should developers select the individual reader models, image model and reasoning effort, or keep those settings in server configuration?
- [ ] How should cancellation handle in-flight paid readings, saved partial results and queued children of a batch?
- [ ] When should deletion remove a run’s artifacts, execution history and index entry?
- [ ] Which [provider report components](../sveltekit/05-design-system.md) can display uncertain fields, historical values and exact citations without losing detail?
