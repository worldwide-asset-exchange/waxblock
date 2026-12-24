# AGENTS.md

Waxblock is a WAX block explorer. The React/Vite frontend lives in `apps/web` and the Fastify/Socket.IO API in `apps/api`. Run npm from the repository root and keep a single root `package-lock.json`.

Prioritize correctness, reliability and performance. Choose the simplest maintainable solution. Keep single-use logic inline and reuse existing code. Extract a function when it removes meaningful duplication, clarifies complex logic or isolates behaviour worth testing independently.

Keep API business logic in services and transport handling in routes and socket handlers. For new blockchain features, use `@wharfkit/antelope` and related WharfKit packages. Do not use `waxjs` or `eosjs` for new features.

Before handing back changes, ensure `npm run lint` and `npm run build` pass. Use `npm test` for the web and API suites and `npm run format` for Prettier fixes. Never regenerate `eslint-suppressions.json` to accept new violations. Report any check that fails or cannot run.

Reuse a running development server when it serves the intended checkout.

## Testing

Test observable behaviour at the smallest stable boundary that captures it.

- Test collaborating modules together when separating them requires extensive mocking. Mock external services at their boundaries.
- Use typed fixtures and table-driven tests for variations in chain data and API responses. Use property-based tests for invariants across large input spaces.
- Reserve component tests for meaningful interactions and browser tests for critical journeys or behaviour that depends on browser APIs.
- Cover each regression once at the most useful layer. Assert exact token amounts, precision and transaction status where relevant.
