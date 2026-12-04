# Operator guide

## Daily workflow

1. Create a batch or use **Batches → Import**. Give every device and physical part a stable ID.
2. In **Devices**, enter resale value and repair time. Enter residual salvage value consistently. For a potential donor, the residual estimate must exclude the value of any parts represented separately and available to harvest.
3. Assign each required part a compatibility group. Include enough detail to encode fit, connector, revision and electrical compatibility. BenchNext matches the group strings exactly. Verify compatibility at the bench.
4. In **Parts & prices**, either attach a part to a device in the same batch or mark it as loose stock. Add one row per physical part. Enter an extraction or handling cost per part and optional purchase quotes per group.
5. Review **Overview → Diagnostic estimate** and confirm the test in the workshop. Use **Record result** to persist the result and actual test duration. Editing condition directly changes the starting evidence. Recording the result is what adds it to **History** and deducts the recorded minutes.
6. Use **Recovery plan** to see which units to repair, harvest or salvage, where each part comes from, and the quantities to buy. Repair rows appear in descending estimated gain over salvage. Record your purchasing and repair execution separately.
7. Export JSON for data interchange, or CSV for the current plan. Back up the workspace database to preserve history and licensing state.

For on-device CPU, memory, storage, battery and display checks, see the [hardware diagnostics guide](Hardware-Diagnostics.md).

## Appearance

Select **System**, **Light** or **Dark** from the toolbar or **Settings**. System follows the operating system. The preference is stored in this browser and applies to mobile diagnostics on the same site.

## Meaning of condition

- **Verified** (`good`): A device is eligible for refurbishment subject to its recorded required parts. For a part, this marks the unit available.
- **Untested** (`unknown`): A device or part becomes eligible when its verification is recorded as a pass. Enter the estimated pass probability and the time needed for the verification.
- **Failed** (`failed`): A device is ineligible for refurbishment and may still supply individually verified components. A failed physical part cannot be assigned.

## CSV import

CSV imports devices. The required header cells are `id,name,state,resale,salvage,minutes`. Optional columns are `probability,test_minutes,needs,note`. Supply a decimal point on monetary fields and a probability from 0 to 1. In `needs`, use `|` between exact compatibility group names. Quote values containing commas. Include one row per device.

```csv
id,name,state,resale,salvage,minutes,probability,test_minutes,needs,note
LAP-01,Example laptop,good,210,25,20,0.8,10,LCD-A,Replacement display required
```

## JSON import

The file contains a top-level `name` and three arrays.

- `devices` rows require `id`, `name`, `state`, `p` from 0 to 1, `test` minutes, `resale`, `salvage`, `minutes` for refurbishment and `needs` as an array of group names. `note` is optional.
- `parts` rows require `id`, `group`, `state`, `p`, `test`, `cost` and `source`. Use the source device ID or `null` for loose stock.
- `catalog` rows require `group` and `cost`. Use one row per group.

A JSON import creates a new copy with an empty inspection log and fresh diagnosis budget. Keep exports for interchange and use server backups for full restoration.

## Input limits

Each workspace supports up to 200 batches. A batch supports 60 devices, 180 physical parts, 180 catalog prices, six required slots per device and 1,000 recorded results. The browser accepts imports up to 700 KB. IDs are unique within their device or part list. Catalog groups are unique.
