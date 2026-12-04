# Phone and tablet diagnostics

Open **Hardware diagnostics → Phones & tablets**. Save USB and browser reports independently against the actual unit in the batch. When the checks are complete, record the overall condition to update the recovery plan. Reports do not assign parts or change a unit's condition on their own.

## USB telemetry on a local workstation

Use a data-capable USB cable. In a local BenchNext instance, select **USB devices**, refresh the list, select the authorized device and choose **Scan hardware**. A server-hosted installation cannot scan its host or a visitor's USB ports.

- **Android phone or tablet.** Install [Google Android SDK Platform-Tools](https://developer.android.com/tools/releases/platform-tools) so `adb` is available on the workstation's PATH. On the unlocked device, enable USB debugging and approve the workstation key. BenchNext uses read-only Android commands to check model, Android version, architecture, battery charge, reported condition, temperature and voltage, memory, screen size and density, data partition space, and advertised hardware features when exposed. ADB needs a working operating system and appropriate USB permissions or drivers. [Android USB authorization](https://developer.android.com/tools/adb)
- **iPhone or iPad.** Install the [libimobiledevice](https://github.com/libimobiledevice/libimobiledevice) utilities `idevice_id` and `ideviceinfo` and confirm that the USB service works for your operating system. On the unlocked device, confirm trust for the workstation if prompted. BenchNext makes simple, read-only queries and does not pair the device automatically. Product code and system version are collected when the device permits them. Battery charge and storage figures are optional and depend on the OS and device trust state. [Read-only connection behavior](https://github.com/libimobiledevice/libimobiledevice/blob/master/tools/ideviceinfo.c)

The USB report contains measurements and model labels. BenchNext leaves serial numbers and UDIDs out of the visible list and report. The scanner does not install software, change settings, initiate pairing or read user files. USB support does not include locked devices without authorization, recovery mode, Activation Lock status, account status, part authenticity or a manufacturer's service certification.

## Interactive tests on the device

On a hosted installation, copy **Mobile test link** and open it on the device over HTTPS. The direct route is `/mobile-check.html`. The page can run separately from BenchNext and never submits a report to a server. For a standalone release file, open it in a browser that permits local HTML execution, or serve it over HTTPS. File previews on mobile may suppress scripts or permissions. Use HTTPS for the widest camera, microphone, and motion support.

- **Touch & multitouch.** Sweep the 35-cell grid and verify input with two simultaneous contacts. The page shows coverage and maximum contact count. Full coverage plus two contacts marks this test passed. A gap can also be recorded as a fault.
- **Display quality.** Cycle through white, black, red, green and blue. Inspect the panel and confirm the result.
- **Front and rear cameras.** Open each live preview and inspect focus, color and artifacts. The preview remains local. Close it or record an outcome to stop it.
- **Microphone.** Speak for four seconds and observe the signal meter. The report stores the measured peak and confirmed outcome. No audio is recorded.
- **Speakers and vibration.** Run a short output test and confirm what you hear or feel. Vibration is unavailable when the browser does not expose it.
- **Motion.** Tilt and rotate the device after starting the test. The page records the count of exposed motion events. Permission, browser support and sensor availability can affect the result.
- **Connectivity and ports.** Verify Wi-Fi, Bluetooth, location, cellular and charging manually on the device. The browser's online flag is only a status hint.

Select **Export report** before closing the page. Transfer that JSON file to the workstation and choose **Import hardware report** in the batch. The browser only reads capabilities it exposes and asks for camera, microphone or motion access when you start the corresponding test. A denied permission or unavailable API is shown separately from a hardware fault.

## Desktop drive telemetry

On Linux, **Run quick checks** also reads extended SMART where supported. NVMe may report temperature, power-on hours, endurance used and media errors. SATA drives can expose reallocated, pending and uncorrectable sector counts. Nonzero error counters or reported endurance exhaustion trigger review. The scan reads telemetry and does not start a manufacturer self-test or a surface scan. [smartmontools NVMe readings](https://github.com/smartmontools/smartmontools/blob/master/smartmontools/nvmeprint.cpp)
