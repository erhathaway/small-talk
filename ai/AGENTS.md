# Chat agent

- Keep the chat agent, its prompts, model selection and read-only tools here. Use `WorkflowAgent` for each reply and researcher. Keep the conversation coordinator in `workflow/`. Use the Vercel AI SDK and AI Gateway on the server.
- Scope each thread and its tools to the authorized provider and client. Restore memory per thread and cite verified report evidence for exact answers.
- Keep PDF extraction prompts and model calls in [the extraction workflow](../workflow/extract-lab-results-from-pdf/).
