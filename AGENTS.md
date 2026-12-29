# AGENTS.md

Prioritize correctness, reliability, and performance. Follow YAGNI and choose the simplest maintainable solution. Reuse shared logic where it reduces duplication. Add abstractions only when they make the code easier to understand or change.

Keep simple, single-use logic inline. Extract a function when it removes meaningful duplication, hides enough complexity to make the caller easier to read, or isolates behavior that needs independent testing. Avoid wrappers that merely forward arguments or move a few obvious lines out of sight. Keep API business logic in services and transport handling in routes and socket handlers.

Before handing back repository changes, format changed files with Prettier where supported and run `npm run verify` from the repository root. Report any check that fails or cannot run.

Reuse a running development server when it serves the intended checkout.

## Testing

Test observable behaviour at the smallest stable boundary that captures it.

- Test collaborating modules together when separating them requires extensive mocking. Mock external services at their boundaries.
- Use typed fixtures and table-driven tests for variations in chain data and API responses. Use property-based tests for invariants across large input spaces.
- Reserve component tests for meaningful interactions and browser tests for critical journeys or behaviour that depends on browser APIs.
- Cover each regression once at the most useful layer. Assert exact token amounts, precision and transaction status where relevant.
