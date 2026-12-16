# Documentation

- Use numbered Markdown filenames with short, descriptive names.
- Keep one authoritative home for each topic. Link to it from related documents.
- Keep the provider journey and demo checks in [hot paths and milestones](06-hot-paths.md).
- Describe directory responsibilities in [architecture](01-architecture.md), behavior in the [domain model](02-domain-model.md), and scope constraints in [limitations](03-limitations.md).
- Keep proposals and unresolved choices in [open questions](05-open-questions.md). Move settled choices and their rationale to [decisions](04-decisions.md) and update affected references and examples.
- Keep workflow-specific decisions, limitations, and open questions in the workflow’s documentation directory. Put testable proposals in its `ideas/` subdirectory and link to them from the design.
- Keep the developer fixture runner, streaming progress, run history and related decisions in `admin-extractions/`. Link to the PDF workflow for extraction behavior.
- Keep conversation, research and notifications in [the AI chat plan](ai/01-plan.md). Put SDK integration examples in the [implementation guide](ai/02-implementation.md). Record chat constraints in [AI limitations](ai/03-limitations.md), execution and recovery in [coordinator architecture](ai/04-architecture.md) and design tradeoffs in [alternatives](ai/05-alternatives.md). Keep the proposed client overview, refresh tools, comparisons and PDF evidence in the [Step 3 plan](ai/06-step-3-plan.md). Put exploratory workspace designs in `ai/ideas/` and link to them from the plan. Link to the domain model for client scope and evidence rules.
- Label proposed interfaces and commands clearly. Keep examples consistent with their schemas.
- Use synthetic examples for lab reports and conversations.
- Keep the project's only README at the repository root.
