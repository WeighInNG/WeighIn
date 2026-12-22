
# Understanding Soroban Resource Metrics

WeighIn measures Soroban smart contract resource consumption by comparing
benchmark invocations between a BASE revision and a HEAD revision.

These metrics help developers identify resource regressions, understand
execution costs and optimize smart contracts before deploying changes.

The measurements represent metered Soroban execution resources. They should
not be confused with physical CPU performance, operating-system memory usage
or a direct estimate of transaction fees.

## 1. CPU Instructions

`cpu_instructions` represents the CPU instructions consumed by Soroban's
WebAssembly execution environment during a contract invocation.

Soroban meters execution through its host environment. Operations performed
by the contract and supported host functions contribute to the instruction
budget.

Examples of operations that can increase CPU consumption include:

- Iterating over large collections.
- Performing repeated cryptographic operations.
- Executing complex mathematical calculations.
- Processing large amounts of input data.
- Performing unnecessary serialization and deserialization.
- Making repeated cross-contract calls.

### Understanding CPU spikes

A sudden increase in CPU instructions can indicate:

- A newly introduced loop with more iterations.
- An inefficient algorithm.
- Repeated storage processing.
- Additional validation or cryptographic operations.
- A change in the number of cross-contract invocations.

### Optimization techniques

- Reduce unnecessary iterations.
- Avoid repeating expensive calculations.
- Cache intermediate results within an invocation where appropriate.
- Use efficient algorithms and data structures.
- Bound user-controlled inputs.
- Avoid unnecessary contract-to-contract calls.

CPU instructions are independently metered and subject to transaction
resource limits.

## 2. Memory Bytes

`memory_bytes` represents Soroban's metered memory consumption during
contract execution.

It accounts for allocations made by the host, including WebAssembly
linear memory and host-managed objects.

It is not equivalent to the memory displayed by Task Manager or the
resident memory of the process running a contract.

Examples of operations that can increase memory consumption include:

- Allocating large vectors.
- Creating large maps.
- Constructing large byte buffers.
- Deserializing large values.
- Retaining unnecessary intermediate objects.
- Making deeply nested cross-contract calls.

### Understanding memory spikes

Memory consumption can increase when a contract:

- Loads an entire collection instead of processing a smaller subset.
- Creates unnecessarily large temporary objects.
- Builds large serialized responses.
- Retains host-managed objects throughout an invocation.
- Performs excessive nested contract execution.

### Optimization techniques

- Load only the storage entries required by the current operation.
- Bound vector and map lengths.
- Process large datasets in smaller batches.
- Avoid unnecessary cloning of large objects.
- Reuse intermediate values where appropriate.
- Reduce unnecessary allocations.
- Keep cross-contract call chains manageable.

Memory is a resource limit, but it is not directly charged as a
resource-fee component.

## 3. Ledger Read Entries

`ledger_read_entries` represents the number of distinct ledger entries
included in the transaction footprint.

The footprint contains read-only and read-write entries.

It is not the number of times a contract reads storage. Repeated access
to the same ledger key does not create another distinct footprint entry.

Both live contract entries and entries read from disk can contribute
to the footprint.

A large read footprint may indicate:

- Loading many storage records.
- Reading unnecessary contract state.
- Iterating over large collections.
- Accessing too many distinct accounts or contract entries.

### Optimization techniques

- Read only the entries needed for an operation.
- Avoid loading entire collections unnecessarily.
- Use pagination or bounded queries.
- Design storage keys around the operations that need them.

## 4. Ledger Read Bytes

`ledger_read_bytes` represents the measured disk-read bytes supported by
WeighIn's audited protocol-specific measurement path.

This metric must not be interpreted as the total number of bytes read
from all live Soroban contract storage.

Live contract entries are read from memory and are not equivalent to
classic-ledger or archived-entry disk reads.

Large disk-read values can indicate:

- Accessing expired or archived entries.
- Reading large non-contract ledger entries.
- A change in the state required by an invocation.

## 5. Ledger Write Entries

`ledger_write_entries` represents the number of distinct read-write
footprint entries.

This includes entries written, deleted or included in the read-write
footprint, even when an operation does not change the resulting value.

A high write-entry count can indicate:

- Updating too many records in one invocation.
- Writing unnecessary storage entries.
- Processing large collections in one transaction.
- Excessive state changes across contract interactions.

### Optimization techniques

- Update only the storage entries that require modification.
- Avoid unnecessary writes.
- Split large state updates across multiple transactions when appropriate.
- Design storage around individual records instead of oversized collections.

## 6. Ledger Write Bytes

`ledger_write_bytes` represents the encoded bytes of read-write ledger
entry postimages measured by WeighIn's supported implementation.

It is not simply the number of bytes passed to a storage write function.

The encoded ledger entry representation contributes to this metric.
Deletions do not contribute a write postimage.

Large write-byte consumption can result from:

- Storing large serialized objects.
- Repeatedly updating oversized records.
- Keeping unnecessary information in persistent storage.
- Updating multiple records in one transaction.

### Optimization techniques

- Store only necessary information.
- Avoid oversized serialized values.
- Split large records into appropriately structured entries.
- Update only the fields that need to change.
- Avoid unnecessary persistent storage writes.

## 7. Why Resource Metrics Are Different From Traditional Gas

Traditional blockchain platforms often use a single gas metric to represent
the computational cost of transaction execution.

Soroban uses multiple independently metered resources.

These include:

| Resource | What it represents |
|---|---|
| CPU instructions | Metered computation |
| Memory bytes | Metered execution memory |
| Footprint entries | Distinct ledger entries accessed |
| Disk read bytes | Bytes read from disk |
| Write entries | Distinct read-write footprint entries |
| Write bytes | Encoded ledger write postimages |
| Events and return bytes | Event and return-value XDR sizes |

A transaction may remain within its CPU budget but exceed its memory,
ledger footprint or write-byte limits.

Therefore, optimizing only CPU consumption is insufficient.

Soroban resource fees also have different charging rules. CPU instructions,
disk reads, writes, transaction size, events and rent contribute to
resource-fee calculations, while memory and footprint entries are not
directly charged as independent resource-fee components.

## 8. Common Causes of Sudden Resource Spikes

| Change | Potential impact |
|---|---|
| Introducing an unbounded loop | CPU and memory |
| Loading an entire collection | Memory and footprint |
| Adding unnecessary storage reads | Footprint and possibly disk reads |
| Updating large records | Write bytes |
| Writing many records | Write entries |
| Adding nested contract calls | CPU and memory |
| Emitting large events | Event data bytes |
| Returning large collections | Memory and return-value bytes |

A resource increase does not automatically indicate a defect.
It should be evaluated against the expected functionality and workload.

## 9. Understanding WeighIn Reports

WeighIn compares resource measurements between BASE and HEAD.

For example:

| Metric | BASE | HEAD | Delta |
|---|---:|---:|---:|
| CPU Instructions | 266,842 | 309,171 | +42,329 |
| Memory Bytes | 120,000 | 145,000 | +25,000 |
| Ledger Write Bytes | 0 | 88 | +88 |

A positive delta indicates that HEAD consumed more of that resource.

A negative delta indicates reduced consumption.

A zero delta indicates unchanged consumption.

An unavailable metric must not be interpreted as zero. WeighIn explicitly
reports unavailable measurements and their reasons.

### Regression thresholds

Resource thresholds can be configured in `weighin.toml`:

```toml
[thresholds.functions.swap]
cpu_instructions = "allow_5_percent_increase"
memory_bytes = "allow_10_percent_increase"
ledger_write_bytes = "strict_zero_tolerance"
```

These rules apply to matching function names across configured contracts.

For additional configuration options, see
[CONFIGURATION.md](CONFIGURATION.md).

## 10. Official Stellar Documentation

For additional information, consult the official Stellar developer
documentation:

- [Fees, Resource Limits and Metering](https://developers.stellar.org/docs/learn/fundamentals/fees-resource-limits-metering)
- [Fit Your Contract in the Resource Limits](https://developers.stellar.org/docs/build/guides/fees/resource-limits)
- [Debugging Contract Errors](https://developers.stellar.org/docs/learn/fundamentals/contract-development/errors-and-debugging/debugging-errors)
- [Soroban Testing Environment](https://developers.stellar.org/docs/build/guides/testing/test-environment)

These resources explain Soroban execution metering, resource limits,
transaction fees and techniques for diagnosing resource-related failures.

## Conclusion

Monitoring Soroban resource consumption is essential for building
efficient and predictable smart contracts.

WeighIn makes these measurements easier to understand by comparing
BASE and HEAD resource consumption and allowing developers to enforce
resource regression policies through CI.

Use the report to identify unexpected increases, investigate their causes
and optimize contract execution before merging changes.
