import { execFile } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { validateHardware } from './hardware.mjs';

const exec = promisify(execFile);
const secret = randomBytes(32);
const adbFlags = ['-H', '127.0.0.1', '-P', '5037'];
const usbId = /^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/;
const appleId = /^[a-fA-F0-9]{8,40}(?:-[a-fA-F0-9]{8,40})?$/;
const clean = value => String(value ?? '').replace(/[\p{C}]/gu, ' ').trim().slice(0, 100);
const readNumber = value => typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value.trim()) ? Number(value) : null;
const round = n => Math.round(n * 10) / 10;
const isNumber = n => typeof n === 'number' && Number.isFinite(n);
const metric = (key, value) => ({ key, value });
const row = (kind, name, reason, metrics, status = 'info') => ({
  kind, name: clean(name), status, reason,
  metrics: metrics.filter(m => typeof m.value === 'string' ? m.value : isNumber(m.value) && Math.abs(m.value) <= 1e10)
});
function handle(platform, id) {
  return createHmac('sha256', secret).update(platform + ':' + id).digest('base64url').slice(0, 30);
}
const safeEnv = { ...process.env, LC_ALL: 'C', LANG: 'C' };
delete safeEnv.ADB_SERVER_SOCKET;
delete safeEnv.ANDROID_ADB_SERVER_PORT;
delete safeEnv.ANDROID_SERIAL;
async function run(command, argv) {
  try {
    return { available: true, ok: true, text: (await exec(command, argv, {
      timeout: 4500, maxBuffer: 160 * 1024, windowsHide: true, env: safeEnv
    })).stdout.trim() };
  } catch (error) { return { available: error.code !== 'ENOENT', ok: false, text: '' }; }
}
export function parseAndroidDevices(text) {
  return text.split(/\r?\n/).flatMap(line => {
    const [id, state] = line.trim().split(/\s+/, 2);
    if (!usbId.test(id) || /^emulator-|_adb-tls/i.test(id) || !['device', 'offline', 'unauthorized', 'no'].includes(state)) return [];
    const model = line.match(/(?:^|\s)model:([^\s]+)/)?.[1]?.replaceAll('_', ' ');
    return [{ id, handle: handle('android', id), platform: 'android', name: clean(model),
      state: { device: 'ready', offline: 'offline', unauthorized: 'trust', no: 'trust' }[state] }];
  });
}

async function enumerate(runTool) {
  const [android, apple, appleInfo] = await Promise.all([
    runTool('adb', [...adbFlags, 'devices', '-l']),
    runTool('idevice_id', ['-l']),
    runTool('ideviceinfo', ['--version'])
  ]);
  const ios = apple.text.split(/\r?\n/).filter(line => appleId.test(line.trim())).map(line => {
    const id = line.trim();
    return { id, handle: handle('ios', id), platform: 'ios', name: '', state: 'detected' };
  });
  return { tools: { android: android.available, ios: apple.available && appleInfo.available },
    errors: { android: android.available && !android.ok, ios: apple.available && appleInfo.available && !apple.ok },
    devices: [...parseAndroidDevices(android.text), ...ios].slice(0, 16) };
}

async function androidReport(device, runTool) {
  // Commands and arguments passed to the device shell are fixed by this module.
  const read = (...args) => runTool('adb', [...adbFlags, '-s', device.id, 'shell', ...args]).then(result => result.text);
  const [maker, model, version, abi, cpu, power, screen, density, space, mem, features] = await Promise.all([
    read('getprop', 'ro.product.manufacturer'), read('getprop', 'ro.product.model'), read('getprop', 'ro.build.version.release'),
    read('getprop', 'ro.product.cpu.abi'), read('getprop', 'ro.soc.model'), read('dumpsys', 'battery'),
    read('wm', 'size'), read('wm', 'density'), read('df', '-k', '/data'), read('cat', '/proc/meminfo'),
    read('pm', 'list', 'features')
  ]);
  if (!model && !version && !power && !screen) return null;
  const powerValue = key => readNumber(power.match(new RegExp('^\\s*' + key + ':\\s*(-?\\d+)\\s*$', 'im'))?.[1]);
  const scale = powerValue('scale'), level = powerValue('level'), temp = powerValue('temperature'),
    voltage = powerValue('voltage'), health = powerValue('health');
  const charge = scale > 0 && level !== null && level >= 0 ? Math.min(100, round(100 * level / scale)) : null;
  const selectedMode = screen.match(/Physical size:\s*(\d+x\d+)/i)?.[1];
  const dpi = readNumber(density.match(/Physical density:\s*(\d+)/i)?.[1]);
  const storage = space.split(/\r?\n/).at(-1)?.match(/^\S+\s+(\d+)\s+\d+\s+(\d+)\s+\d+%\s+\S+/);
  const memory = readNumber(mem.match(/^MemTotal:\s*(\d+)/m)?.[1]);
  const names = new Set(features.split(/\r?\n/).filter(s => s.startsWith('feature:')).map(s => s.slice(8).trim()));
  const present = ['camera.front', 'camera.flash', 'microphone', 'touchscreen.multitouch', 'sensor.accelerometer',
    'sensor.gyroscope', 'sensor.compass', 'wifi', 'bluetooth', 'nfc', 'location.gps']
    .filter(key => names.has('android.hardware.' + key)).map(key => key.replace('sensor.', ''));
  const checks = [row('system', [maker, model].filter(Boolean).join(' '), 'usbReading', [
    metric('osVersion', clean(version)), metric('architecture', clean(abi))
  ])];
  if (cpu) checks.push(row('cpu', cpu, 'cpuInventory', []));
  if (memory > 0) checks.push(row('memory', '', 'memoryInventory', [metric('ramGiB', round(memory / 1024 ** 2))]));
  if (power) {
    const warning = isNumber(health) && health > 2;
    checks.push(row('battery', '', warning ? 'mobileBatteryWarning' : 'batteryReading', [
      metric('charge', charge), metric('temperatureC', isNumber(temp) && temp >= -500 && temp <= 1500 ? temp / 10 : null),
      metric('voltageV', voltage > 0 ? round(voltage / 1000) : null)
    ], warning ? 'warning' : 'info'));
  }
  if (storage) checks.push(row('volume', '', 'volumeSpace', [
    metric('totalGiB', round(Number(storage[1]) / 1024 ** 2)), metric('availableGiB', round(Number(storage[2]) / 1024 ** 2))
  ]));
  if (selectedMode || dpi) checks.push(row('display', '', 'displayDetected', [metric('resolution', selectedMode), metric('dpi', dpi)]));
  if (present.length) checks.push(row('mobileConnectivity', '', 'usbFeatures', [metric('features', clean(present.join(', ')))]));
  return checks;
}

async function appleReport(device, runTool) {
  const read = (key, domain) => runTool('ideviceinfo', ['-s', '-u', device.id,
    ...(domain ? ['-q', domain] : []), '-k', key]).then(result => result.ok ? result.text : '');
  const [model, version, charge, charging, capacity, free] = await Promise.all([
    read('ProductType'), read('ProductVersion'),
    read('BatteryCurrentCapacity', 'com.apple.mobile.battery'), read('BatteryIsCharging', 'com.apple.mobile.battery'),
    read('TotalDiskCapacity', 'com.apple.disk_usage'), read('TotalDataAvailable', 'com.apple.disk_usage')
  ]);
  if (!model && !version) return null;
  const checks = [row('system', model, 'usbReading', [metric('osVersion', clean(version))])];
  const chargePct = readNumber(charge), totalSpace = readNumber(capacity), freeSpace = readNumber(free);
  if ((chargePct !== null && chargePct >= 0 && chargePct <= 100) || /^(true|false)$/i.test(charging)) {
    checks.push(row('battery', '', 'batteryReading', [
      metric('charge', chargePct !== null && chargePct >= 0 && chargePct <= 100 ? chargePct : null)
    ]));
  }
  if (totalSpace > 0 || freeSpace > 0) checks.push(row('volume', '', 'volumeSpace', [
    metric('totalGiB', totalSpace > 0 ? round(totalSpace / 1024 ** 3) : null),
    metric('availableGiB', freeSpace > 0 ? round(freeSpace / 1024 ** 3) : null)
  ]));
  return checks;
}

export function mobileDiagnostics(runTool = run) {
  return {
    async devices() {
      const result = await enumerate(runTool);
      return { ...result, devices: result.devices.map(({ id, ...publicDevice }) => publicDevice) };
    },
    async scan(token) {
      if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{30}$/.test(token)) return { error: 'mobile_missing' };
      const { devices } = await enumerate(runTool);
      const device = devices.find(d => d.handle === token);
      if (!device) return { error: 'mobile_missing' };
      if (!['ready', 'detected'].includes(device.state)) return { error: 'mobile_trust' };
      const checks = await (device.platform === 'android' ? androidReport(device, runTool) : appleReport(device, runTool));
      if (!checks) return { error: 'mobile_trust' };
      return { report: validateHardware({ format: 'benchnext-hardware', version: 1, platform: device.platform,
        source: 'usb', collected: new Date().toISOString(), quick: false, checks }) };
    }
  };
}
