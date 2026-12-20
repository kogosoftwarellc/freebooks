# Accounting invariants

- Every posted journal entry has at least two lines and balances: sum(debits) = sum(credits) within the same currency.
- Each line references an existing active ledger account; account types are Asset, Liability, Equity, Income, Expense.
- Posted entries are immutable. Corrections use reversing or adjusting entries linked to the original.
- A bank transaction is external evidence, not itself a journal entry.
- The accounting ledger is the source of truth for balances and financial statements.
- Store line totals, invoice totals, payments and ledger amounts in integer minor units with explicit currency and precision. Use exact arithmetic throughout. Reject currency mismatches.
- Posting must be atomic and idempotent; failures must not create partial entries.
- Imported bank transactions may remain unposted until classified and approved.
- All records are scoped to an organization; access controls must enforce that scope.
- Reconciliation must preserve a record of what cleared and when.

## Organization policy

Default to cash accounting. An owner can select accrual during setup. Use one currency per organization and a configurable fiscal start month. Treat basis and currency conversion after financial activity as outside MVP scope. Never reinterpret historical entries under different settings.

Use the effective date in the organization timezone. Enforce the inclusive posting lock in every workflow. Distinguish effective date from the timestamp of the action. Corrections preserve the original and link a reversal and any replacement. Never silently recalculate prior periods. For manual corrections, default to the original date and post the reversal and optional replacement together on one open date on or after it.

## Invoice rounding

Accept quantities and unit prices with up to six decimal places each. Preserve both as exact decimals. Reject excess precision before saving. Multiply without intermediate rounding or binary floating point. Round each product once to the currency’s minor unit using round half up (ties away from zero). Sum the rounded line amounts in integer minor units to obtain the invoice total.

For example, three USD lines of 0.5 × 10.01 each yield 5.005 before rounding and 5.01 after rounding. The invoice total is 1,503 cents. Use the same rounded amounts for display, outstanding balances, payment allocation and ledger postings under both bases.

## Service invoice posting

| Event | Cash (default) | Accrual |
| --- | --- | --- |
| Issue | Track the invoice and amount due outside the ledger | Debit Accounts Receivable and credit each line’s income account |
| Receive payment | Debit the receiving account and credit income for the amount received | Debit the receiving account and credit Accounts Receivable |
| Match an already recorded receipt | Link the bank line only | Link the bank line only |
| Reverse payment | Reverse the exact original allocation | Reverse the original payment entry |

Snapshot the resolved income account, exact quantity, exact unit price and rounded amount of each line at issue. Require an explicit account or configured default. Apply each payment on its receipt date. Reject overpayments. Keep the outstanding invoice balance for both bases.

For cash receipts, allocate the payment in minor units in proportion to remaining unpaid line amounts. Multiply each remaining amount by the payment and divide by the total outstanding using integer quotient and remainder. Assign leftover units in descending remainder order, breaking ties by original line order. Store each allocation before grouping credits by income account. This caps each line at its unpaid amount and clears every line on final payment.

For example, a 1.00 payment on unpaid lines of 2.00 and 1.00 credits 0.67 and 0.33. A final 2.00 credits 1.33 and 0.67.

## First bank reconciliation

Link a posted opening balance to the first statement through the relevant bank account line. Count it once as the starting balance. Exclude it from cleared and outstanding activity on this and later statements. Subsequent statements carry forward the prior reconciled close.

## Scope and unresolved cases

Use balanced opening entries, linked transfers and explicit matches. Defer sales tax, foreign exchange, overpayment credits and basis conversion. Keep ambiguous deposits, refunds, unsupported splits and loan transactions in review until their treatment is defined. Open decisions include migration of pre-existing unpaid invoices, and corrections involving matched or reconciled items or inactive accounts. Preserve history and avoid automatic postings for unresolved cases.
