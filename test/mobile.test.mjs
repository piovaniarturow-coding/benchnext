import test from 'node:test';
import assert from 'node:assert/strict';
import { mobileDiagnostics, parseAndroidDevices } from '../src/mobile.mjs';
import { validateHardware } from '../src/hardware.mjs';

const okay = text => ({ available: true, ok: true, text });
const environment = {
  'getprop ro.product.manufacturer': 'Demo',
  'getprop ro.product.model': 'Tablet 8',
  'getprop ro.build.version.release': '15',
  'getprop ro.soc.model': 'Example SoC',
  'getprop ro.product.cpu.abi': 'arm64-v8a',
  'dumpsys battery': '  health: 3\n  level: 80\n  scale: 100\n  voltage: 3970\n  temperature: 341',
  'wm size': 'Physical size: 1440x2560\nOverride size: 720x1280',
  'wm density': 'Physical density: 420',
  'df -k /data': 'Filesystem 1K-blocks Used Available Use% Mounted on\n/dev/dm-3 52428800 4194304 48234496 8% /data',
  'cat /proc/meminfo': 'MemTotal:        6291456 kB',
  'pm list features': 'feature:android.hardware.nfc\nfeature:android.hardware.camera.front'
};

test('Android USB scan targets an authorized device and normalizes readings without exposing identifiers', async () => {
  const simulated = async (tool, args) => {
    if (tool !== 'adb') return { available: false, ok: false, text: '' };
    if (args.includes('devices')) return okay('List of devices attached\nVERSIONOFID device usb:3 model:Tablet_8\nNOACCESS unauthorized\n');
    assert.deepEqual(args.slice(4, 7), ['-s', 'VERSIONOFID', 'shell']);
    const key = args.slice(7).join(' ');
    assert.ok(key in environment);
    return okay(environment[key]);
  };
  const diag = mobileDiagnostics(simulated);
  const result = await diag.devices();
  assert.equal(result.tools.android, true);
  assert.equal(result.tools.ios, false);
  assert.equal(result.devices[0].name, 'Tablet 8');
  assert.doesNotMatch(JSON.stringify(result), /VERSIONOFID|NOACCESS/);
  const { report } = await diag.scan(result.devices[0].handle);
  assert.equal(report.source, 'usb');
  assert.equal(report.platform, 'android');
  assert.equal(report.checks.find(c => c.kind === 'battery').status, 'warning');
  assert.deepEqual(report.checks.find(c => c.kind === 'display').metrics, [
    { key: 'resolution', value: '1440x2560' }, { key: 'dpi', value: 420 }
  ]);
  assert.doesNotMatch(JSON.stringify(report), /VERSIONOFID|NOACCESS/);
  assert.equal((await diag.scan(result.devices[1].handle)).error, 'mobile_trust');
  assert.equal((await diag.scan('arbitrary input')).error, 'mobile_missing');
});

test('ADB discovery ignores network and emulator endpoints', () => {
  const result = parseAndroidDevices('emulator-5554 device\n10.0.0.10:5555 device\nadb-xyz._adb-tls-connect._tcp device\nUSB1 device usb:4');
  assert.deepEqual(result.map(d => d.id), ['USB1']);
});

test('Apple USB scan uses simple reads and imports version, charge and available storage', async () => {
  const id = '00000000-ABCDEFGHIJKLMNOP'.replaceAll(/[G-P]/g, 'A');
  const apple = mobileDiagnostics(async (tool, args) => {
    if (tool === 'adb') return { available: false, ok: false, text: '' };
    if (tool === 'idevice_id') return okay(id);
    if (args.includes('--version')) return okay('ideviceinfo 1.3');
    assert.deepEqual(args.slice(0, 3), ['-s', '-u', id]);
    return okay(({ProductType:'iPad16,1',ProductVersion:'18.6',BatteryCurrentCapacity:'71', BatteryIsCharging:'true',
      TotalDiskCapacity:'100000000000', TotalDataAvailable:'8000000000'})[args.at(-1)] ?? '');
  });
  const result = await apple.devices();
  assert.equal(result.devices[0].platform, 'ios');
  const { report } = await apple.scan(result.devices[0].handle);
  assert.equal(report.checks.find(c => c.kind === 'system').name, 'iPad16,1');
  assert.equal(report.checks.find(c => c.kind === 'battery').metrics[0].value, 71);
  assert.doesNotMatch(JSON.stringify(report), new RegExp(id));
});

test('browser reports record touch measurement and require a coherent report format', () => {
  const report = { format:'benchnext-hardware',version:1,source:'browser',platform:'ios',quick:false,
    collected:'2026-11-30T09:00:00.000Z',checks:[{kind:'mobileTouch',name:'',status:'pass',reason:'mobileMeasured',
      metrics:[{key:'coverage',value:100},{key:'touchPoints',value:2}]}] };
  assert.deepEqual(validateHardware(report), report);
  assert.throws(() => validateHardware({...report,source:'remote'}));
});
