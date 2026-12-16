# GitHub checks

Run **Migration dry run** for every pull request targeting `main`. Keep the job name in sync with the required GitHub status check. Fetch the merge commit and its base parent. Use read-only permissions, no hosted credentials, and disposable PostgreSQL 18 clusters. The job must fail if any migration check fails.

Keep production database changes separate from pull requests. Vercel builds the SvelteKit app and Workflow SDK together. See the [deployment guide](../docs/sveltekit/07-deployment.md).
