# Fixtures

- Use public Labcorp sample reports or synthetic examples only. Never add client uploads.
- Keep reviewed test IDs, descriptive names, and SHA-256 hashes in `labcorp/samples.ts`. Inspect the PDF before adding or changing a hash. Keep downloaded PDFs local.
- Store manually checked observations in `labcorp/expected/` under the PDF basename. Use one-based PDF page numbers and preserve printed strings, flags, and comparators. Label partial coverage.
- A single sample PDF may combine unrelated cases. Keep cases separate even when their collection dates match.
