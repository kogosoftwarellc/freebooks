# ADR-004: Exact financial values

Status: proposed

## Decision

Use signed 64-bit integer storage for minor-unit amounts and for quantities and rates scaled by 1,000,000. Treat scale as part of the type. For example, a USD rate of 10.01 is 10,010,000 millionths per unit. A posted amount of 10.01 USD is 1,001 cents. Preserve the currency code and minor-unit exponent from organization settings.

Use TypeScript bigint for integer arithmetic and exact decimal strings at JSON boundaries. Validate and parse decimal text directly. Reject excess precision or out-of-range stored values before writing. Keep products and report sums at arbitrary precision, including when a database aggregate could overflow. Never pass exact values through JavaScript Number.

## Calculation

For scaled quantity Q, scaled unit price P and currency exponent E, divide abs(Q × P) × 10^E by 10^12. Increment the quotient when twice the remainder reaches the divisor, then restore the sign. Sum the resulting minor units across lines. Follow the [accounting invariants](../architecture/accounting-invariants.md) for subsequent payment allocation.

## Consequences

The database can compare and constrain amounts without floating point. Drivers must round-trip integers beyond JavaScript’s safe integer range. Fixed scale bounds the largest stored unit price and quantity. Changing scale requires an explicit migration.
