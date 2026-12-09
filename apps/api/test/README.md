# Test Suite Documentation

This directory contains the test suite for the WAX blockchain explorer server, run with Vitest.

## Setup

Run all commands from the monorepo root. Install the test dependencies:

```bash
npm ci
```

## Running Tests

Type-check and run the full API suite:
```bash
npm run test:api
```

Run tests in watch mode (auto-rerun on file changes):
```bash
npm run test:watch --workspace=apps/api
```

Run only producer helper tests:
```bash
npm run test:producer --workspace=apps/api
```

Run only API endpoint tests:
```bash
npm run test:api --workspace=apps/api
```

## Test Files

### producer.test.ts

Unit tests for the producer helper module (`src/helpers/producer.ts`). Tests include:

**Guild-Based Weighted Voting**
- ✓ Applies guild weight multipliers when weighted voting is enabled
- ✓ Does not apply guild weighting when weighted voting is disabled
- ✓ Correctly calculates weight multipliers from guild scores

**Producer Status Classification**
- ✓ Correctly classifies producers as active, standby, and inactive
- ✓ Handles variable active producer counts (not always 21)
- ✓ Respects num_standby_slots configuration

**Metadata Response**
- ✓ Returns correct metadata structure with all required fields
- ✓ Includes active_producer_count, num_standby_slots, weighted_voting_enabled, etc.

**Tie-Breaking**
- ✓ Uses producer name for deterministic tie-breaking when votes are equal

**Default Values Handling**
- ✓ Uses default values when global state is unavailable
- ✓ Applies default guild score to producers not in guilds table

### api.test.ts

Integration tests for the `/producers` API endpoint. Tests include:

**API Response Structure**
- ✓ Returns producers array with metadata object
- ✓ Includes all producer fields (status, rank, guild data, etc.)
- ✓ Returns default metadata when cache is empty

**Producer Data Validation**
- ✓ Ensures all active producers have is_in_schedule=true
- ✓ Ensures standby producers have is_in_schedule=false
- ✓ Ensures inactive producers have is_in_schedule=false
- ✓ Validates status field matches producer classification

**Error Handling**
- ✓ Handles missing cacheData gracefully
- ✓ Returns valid response structure even with empty data

## Test Coverage

The test suite covers:

1. **Guild Weighting Logic**
   - Weight multiplier calculation
   - Weighted vote sorting
   - Enable/disable toggle functionality

2. **Producer Classification**
   - Active producer identification (ranks 1 to N)
   - Standby producer identification (ranks N+1 to N+M)
   - Inactive producer identification (remaining producers)
   - Variable producer counts (not hardcoded to 21)

3. **API Response Format**
   - Correct JSON structure
   - All metadata fields present
   - Producer objects contain all required fields

4. **Edge Cases**
   - Missing global state tables
   - Empty producer lists
   - Producers not in guilds table
   - Vote ties
   - Disabled weighted voting

## Adding New Tests

Place new suites in `test/` with the `.test.ts` extension. Import the test
functions from `vitest`, use `vi` for mocks, and use Fastify's `app.inject()` for HTTP assertions.

Run any test file by passing its path to the workspace script:

```sh
npm run test --workspace=apps/api -- test/health.test.ts
```

Use fixtures or local HTTP servers for upstream responses so tests can run
without live blockchain providers.
