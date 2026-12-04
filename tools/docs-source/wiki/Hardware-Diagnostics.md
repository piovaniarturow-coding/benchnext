# Hardware diagnostics

Open a batch and choose **Hardware diagnostics**. A diagnostic report can be kept with a batch before the operator records the overall outcome. The report does not automatically change a device's condition or the recovery plan.

For Android phones, iPhones and tablets, see [Phone and tablet diagnostics](Mobile-Diagnostics.md).

## Check the computer hosting BenchNext

In a loopback-only installation, choose **Scan hardware** for inventory and available health telemetry or **Run quick checks** to add a short known-answer CPU calculation and two read/write patterns in a 16 MiB memory sample. If the application is hosted behind an HTTPS origin, collect reports on the target device and import them in the app. A hosted BenchNext does not probe the server.

| Area | What the report checks |
| --- | --- |
| Processor | Model, logical CPU count and an optional known-answer SHA-256 calculation. |
| Memory | Installed memory and an optional two-pattern check on a 16 MiB sample. The check is skipped when memory is low. |
| Storage | System volume capacity and free space. Physical drive health is queried through SMART on Linux and on macOS where available. On Windows, the Storage provider supplies the physical-disk health status. |
| Battery | Charge and full-vs-design capacity where exposed. Charge cycles are shown when available. If full charge capacity is below 80% of design, BenchNext flags it for review. |
| Display | Detected display or connector, with an operating-system-reported mode when available. Use the visual test for panel defects. |

These checks are deliberately short. They do not run a surface scan, benchmark the device, check all RAM, or verify intermittent failures. **Unavailable** means the scanner did not have usable data. For Linux SMART, `smartmontools` must be installed and the OS user needs permission to query the drive. Some USB bridges, virtual machines and storage controllers hide health data. BenchNext does not elevate privileges.

## Check a different computer

Use **Scan a different computer → Download hardware collector** or copy `src/hardware.mjs` from the project to the device you are testing. The collector runs locally with Node.js 22.13 or later. It needs no other Node packages and can run offline. The collector supports Linux, Windows and macOS. Some readings depend on available drivers and operating system permissions.

Run the following command from the folder containing the downloaded collector.

```sh
node benchnext-hardware.mjs --quick > report.json
```

Omit `--quick` for inventory and available health readings without the CPU and memory checks. Copy the JSON to the workstation, choose **Import hardware report**, and select the actual batch device the report belongs to. Node.js and a booting operating system are required for this workflow.

## Check a display panel

Use **Screen test** in a browser displayed on the physical panel under test. Cycle through white, black, red, green and blue to look for dead pixels, lines and uneven backlighting. Use **Full screen** if your browser supports it. A loose donor display must first be connected to a compatible system or bench fixture. Record the result for the specific part in **Parts & prices**.

## Use the report as evidence

Save the report and associate it with the device. For a device with an unknown condition, open the saved report and choose **Record result**. Enter the observed outcome and actual bench time. The resulting history entry links to the report, and the recovery plan and diagnostic budget update. Leave the report unassigned when it belongs to a bench computer outside the batch.

The report stores measurements, hardware model labels and its collection time. The collector does not request account names, hostnames or hardware serial numbers and makes no network requests. You choose where to transfer a report. Each batch can hold up to 20 reports. Reports linked to an inspection remain with its history. Export reports as JSON to transfer them individually. A batch JSON export also contains its reports, while importing a batch as a new work order starts with fresh evidence and history.

For details about available platform data, see [Linux power supply sysfs](https://www.kernel.org/doc/html/latest/power/power_supply_class.html) and [Windows physical-disk health](https://learn.microsoft.com/en-us/powershell/module/storage/get-physicaldisk).
