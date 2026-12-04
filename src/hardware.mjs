#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, readdir, statfs, access } from 'node:fs/promises';
import { cpus, freemem, totalmem, homedir } from 'node:os';
import { join, parse, resolve, win32 } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const runFile = promisify(execFile);
const MiB = 1024 * 1024, GiB = 1024 * MiB;
const supportedPlatforms = ['linux', 'win32', 'darwin'];
const round = value => Math.round(value * 10) / 10;
const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const percent = value => isNumber(value) && value >= 0 && value <= 100 ? round(value) : null;
const numeric = value => typeof value === 'string' && value.trim() ? Number(value) : value;
const cleanName = value => typeof value === 'string' ? value.replace(/[\p{C}]/gu, '').trim().slice(0, 100) : '';
const values = value => Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : [];
const metric = (key, value) => ({ key, value });

async function command(file, args, timeout = 3500, useExitOutput = false) {
  try {
    const result = await runFile(file, args, { timeout, maxBuffer: 512 * 1024, windowsHide: true,
      env: process.platform === 'win32' ? process.env : { ...process.env, LC_ALL: 'C', LANG: 'C' } });
    return result.stdout;
  } catch (error) {
    return useExitOutput && typeof error.code === 'number' && !error.killed ? error.stdout : '';
  }
}
const parseJson = input => { try { return JSON.parse(input.replace(/^\uFEFF/, '')); } catch { return null; } };
const read = async path => readFile(path, 'utf8').then(value => value.trim(), () => '');
const entries = async path => readdir(path).catch(() => []);
const firstAvailable = async paths => {
  for (const path of paths) if (await access(path).then(() => true, () => false)) return path;
  return '';
};

function capacityHealth(full, design) {
  return isNumber(full) && isNumber(design) && full > 0 && design > 0 ? round(full / design * 100) : null;
}
function batteryRow(name, { charge, health, cycles, condition }) {
  const knownHealth = isNumber(health) && health >= 0 && health <= 200 ? health : null;
  const metrics = [
    metric('charge', percent(charge)), metric('capacity', knownHealth),
    metric('cycles', Number.isSafeInteger(cycles) && cycles >= 0 && cycles <= 200000 ? cycles : null)
  ].filter(m => m.value !== null);
  const caution = Boolean(condition && /service|replace|poor|degrad/i.test(condition)) || (knownHealth !== null && knownHealth < 80);
  return { kind: 'battery', name: cleanName(name), status: caution ? 'warning' : 'info',
    reason: caution ? 'batteryWear' : 'batteryReading', metrics };
}
function diskRow(name, size, status, reason) {
  return { kind: 'disk', name: cleanName(name), status, reason, metrics:
    isNumber(size) && size > 0 ? [metric('diskGB', round(size / 1e9))] : [] };
}
const noData = (kind, reason) => ({ kind, name: '', status: 'unavailable', reason, metrics: [] });
const displayRow = (model, mode) => ({
  kind: 'display', name: cleanName(model), status: 'info', reason: 'displayDetected',
  metrics: cleanName(mode) ? [metric('resolution', cleanName(mode))] : []
});

async function linuxBattery() {
  const root = '/sys/class/power_supply';
  const batteries = await Promise.all((await entries(root)).slice(0, 32).map(async name => {
    const base = join(root, name);
    if (await read(join(base, 'type')) !== 'Battery' || await read(join(base, 'present')) === '0') return null;
    const [model, charge, energy, designEnergy, full, design, cycles] = await Promise.all(
      ['model_name', 'capacity', 'energy_full', 'energy_full_design', 'charge_full', 'charge_full_design', 'cycle_count']
        .map(file => read(join(base, file))));
    const health = capacityHealth(numeric(energy), numeric(designEnergy)) ?? capacityHealth(numeric(full), numeric(design));
    return batteryRow(model, { charge: numeric(charge), health, cycles: numeric(cycles) });
  }));
  return batteries.filter(Boolean).slice(0, 4);
}
function diskTelemetry(report) {
  const nvme = report?.nvme_smart_health_information_log;
  const attributes = new Map((report?.ata_smart_attributes?.table ?? []).map(a => [a.id, a.raw?.value]));
  const number = (value, min = 0) => isNumber(value) && value >= min && value <= 1e10 ? value : null;
  return [
    metric('temperatureC', number(report?.temperature?.current ?? nvme?.temperature, -80)),
    metric('powerHours', number(report?.power_on_time?.hours ?? nvme?.power_on_hours)),
    metric('wearPercent', number(nvme?.percentage_used)),
    metric('mediaErrors', number(nvme?.media_errors)),
    metric('reallocated', number(attributes.get(5))), metric('pendingSectors', number(attributes.get(197))),
    metric('uncorrectable', number(attributes.get(198)))
  ].filter(m => m.value !== null);
}
async function linuxDisks(quick) {
  const lsblk = await firstAvailable(['/usr/bin/lsblk', '/bin/lsblk']);
  if (!lsblk) return [];
  const raw = parseJson(await command(lsblk, ['-J', '-b', '-d', '-o', 'NAME,TYPE,MODEL,SIZE']));
  const rows = values(raw?.blockdevices).filter(d => d.type === 'disk' && /^(?:sd[a-z]+|hd[a-z]+|vd[a-z]+|xvd[a-z]+|nvme\d+n\d+|mmcblk\d+)$/.test(d.name)).slice(0, 8);
  const smartctl = await firstAvailable(['/usr/sbin/smartctl', '/usr/bin/smartctl', '/sbin/smartctl']);
  return Promise.all(rows.map(async d => {
    const value = cleanName(d.model) || d.name;
    if (!smartctl) return diskRow(value, numeric(d.size), 'unavailable', 'smartToolMissing');
    const block = '/dev/' + d.name;
    const result = parseJson(await command(smartctl, [quick ? '-a' : '-H', '-j', ...(d.name.startsWith('nvme') ? [] : ['-n', 'standby']), block], 3500, true));
    const disk = (status, reason) => {
      const check = diskRow(value, numeric(d.size), status, reason);
      if (quick) check.metrics.push(...diskTelemetry(result));
      return check;
    };
    if (result?.smart_status?.passed === true) {
      const warning = quick && diskTelemetry(result).some(m =>
        (['mediaErrors', 'reallocated', 'pendingSectors', 'uncorrectable'].includes(m.key) && m.value > 0) ||
        (m.key === 'wearPercent' && m.value >= 100));
      return disk(warning ? 'warning' : 'pass', warning ? 'smartWear' : 'smartPassed');
    }
    if (result?.smart_status?.passed === false) return disk('fail', 'smartFailed');
    if (result?.power_mode === 'STANDBY' || result?.smartctl?.messages?.some(m => /standby mode/i.test(m.string))) {
      return diskRow(value, numeric(d.size), 'unavailable', 'smartSleeping');
    }
    return disk('unavailable', 'smartUnavailable');
  }));
}
async function linuxDisplays() {
  const root = '/sys/class/drm';
  const connectors = (await entries(root)).filter(name => /^card\d+-[A-Za-z0-9-]+$/.test(name)).slice(0, 24);
  const rows = await Promise.all(connectors.map(async name => {
    const base = join(root, name);
    if (await read(join(base, 'status')) !== 'connected') return null;
    const firstMode = (await read(join(base, 'modes'))).split('\n')[0];
    return displayRow(name.replace(/^card\d+-/, ''), firstMode);
  }));
  return rows.filter(Boolean).slice(0, 8);
}

const windowsProbe = String.raw`
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'SilentlyContinue'
$result = @{
  disks = @(Get-PhysicalDisk | Select-Object -First 8 -Property FriendlyName,Size,@{Name='Health';Expression={$n = $_.CimInstanceProperties['HealthStatus'].Value; if($null -ne $n){[int]$n}}})
  battery = @(Get-CimInstance Win32_Battery | Select-Object -First 4 -Property EstimatedChargeRemaining)
  capacity = @(Get-CimInstance -Namespace root/wmi -Class BatteryStaticData | Select-Object -First 4 -Property InstanceName,DesignedCapacity)
  full = @(Get-CimInstance -Namespace root/wmi -Class BatteryFullChargedCapacity | Select-Object -First 4 -Property InstanceName,FullChargedCapacity)
  panels = @(Get-CimInstance -Namespace root/wmi -Class WmiMonitorID | Where-Object Active | Select-Object -First 8 -Property UserFriendlyName)
}
$result | ConvertTo-Json -Depth 4 -Compress
`;
async function windowsHardware() {
  const windows = process.env.SystemRoot || 'C:\\Windows';
  const shell = win32.join(windows, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const result = parseJson(await command(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', windowsProbe], 11000));
  const diskHealth = [
    ['pass', 'osDiskHealthy'], ['warning', 'osDiskWarning'], ['fail', 'osDiskFailed']
  ];
  const disks = values(result?.disks).slice(0, 8).map(d =>
    diskRow(d.FriendlyName, Number(d.Size), ...(diskHealth[d.Health] ?? ['unavailable', 'smartUnavailable'])));
  const snapshots = values(result?.battery);
  const capacities = values(result?.capacity);
  const full = new Map(values(result?.full).map(b => [b.InstanceName, b.FullChargedCapacity]));
  const single = capacities.length === 1 && snapshots.length === 1;
  const batteries = (capacities.length ? capacities : snapshots).slice(0, 4).map(b => batteryRow('', {
    health: capacityHealth(full.get(b.InstanceName), b.DesignedCapacity),
    charge: single || !capacities.length ? (single ? snapshots[0] : b).EstimatedChargeRemaining : null
  }));
  const displays = values(result?.panels).slice(0, 8).map(d =>
    displayRow(Array.isArray(d.UserFriendlyName)
      ? String.fromCharCode(...d.UserFriendlyName.filter(n => n >= 32 && n <= 65535).slice(0, 100)) : '', ''));
  return [batteries, disks, displays];
}

async function appleBattery() {
  const raw = await command('/usr/sbin/ioreg', ['-r', '-c', 'AppleSmartBattery', '-l', '-w', '0']);
  if (!raw.includes('AppleSmartBattery')) return [];
  const readNumber = key => Number(raw.match(new RegExp('"' + key + '"\\s*=\\s*(\\d+)'))?.[1]);
  const design = readNumber('DesignCapacity');
  const actual = readNumber('AppleRawMaxCapacity');
  const fallback = readNumber('MaxCapacity');
  const full = isNumber(actual) && actual > 0 ? actual : design > 500 && fallback > 100 ? fallback : null;
  const pmset = await command('/usr/bin/pmset', ['-g', 'batt']);
  return [batteryRow('', { charge: Number(pmset.match(/\b(\d{1,3})%/)?.[1]),
    health: capacityHealth(full, design), cycles: readNumber('CycleCount') })];
}
const plistString = (raw, key) => raw.match(new RegExp('<key>' + key + '</key>\\s*<string>([^<]*)</string>'))?.[1];
async function appleDisks() {
  const list = await command('/usr/sbin/diskutil', ['list', 'internal', 'physical']);
  const ids = [...list.matchAll(/^\/dev\/(disk\d+)\s/mg)].map(m => m[1]).slice(0, 8);
  return Promise.all(ids.map(async id => {
    const raw = await command('/usr/sbin/diskutil', ['info', '-plist', id]);
    const smart = plistString(raw, 'SMARTStatus')?.toLowerCase();
    const size = Number(raw.match(/<key>TotalSize<\/key>\s*<integer>(\d+)<\/integer>/)?.[1]);
    const [status, reason] = smart === 'verified' ? ['pass', 'smartPassed'] :
      smart === 'failing' || smart === 'failed' ? ['fail', 'smartFailed'] : ['unavailable', 'smartUnavailable'];
    return diskRow(plistString(raw, 'DeviceModel') ?? id, size, status, reason);
  }));
}
async function appleDisplays() {
  const info = parseJson(await command('/usr/sbin/system_profiler', ['SPDisplaysDataType', '-json'], 7000));
  return values(info?.SPDisplaysDataType).flatMap(adapter => values(adapter._spdisplays_ndrvs))
    .filter(d => d.spdisplays_online !== 'spdisplays_no').slice(0, 8)
    .map(d => displayRow(d._name, d._spdisplays_resolution ?? d._spdisplays_pixels));
}

function quickCpu() {
  const buffer = Buffer.alloc(1024 * 1024, 0x5a);
  const expected = 'bf63d8a95fcc2e64619813aae35fdcbe871fdd9264caa3f365eb3aed0f679129';
  for (let i = 0; i < 16; i++) {
    if (createHash('sha256').update(buffer).digest('hex') !== expected) return false;
  }
  return true;
}
function quickMemory() {
  const memory = new Uint32Array(16 * MiB / 4);
  for (const mask of [0x55555555, 0xaaaaaaaa]) {
    for (let i = 0; i < memory.length; i++) memory[i] = (i ^ mask) >>> 0;
    for (let i = 0; i < memory.length; i++) if (memory[i] !== ((i ^ mask) >>> 0)) return false;
  }
  return true;
}

export async function collectHardware({ quick = false } = {}) {
  const platform = process.platform;
  const collected = new Date().toISOString();
  const processors = cpus();
  const positive = value => isNumber(value) && value > 0;
  const statusCPU = quick ? (quickCpu() ? 'pass' : 'fail') : 'info';
  const statusMemory = !quick ? 'info' : freemem() < 128 * MiB ? 'unavailable' : quickMemory() ? 'pass' : 'fail';
  const checks = [
    { kind: 'cpu', name: cleanName(processors[0]?.model), status: statusCPU, reason: quick ? 'cpuQuick' : 'cpuInventory',
      metrics: processors.length ? [metric('logicalCpus', processors.length)] : [] },
    { kind: 'memory', name: '', status: statusMemory,
      reason: !quick ? 'memoryInventory' : statusMemory === 'unavailable' ? 'memorySkipped' : 'memoryQuick',
      metrics: [metric('ramGiB', round(totalmem() / GiB)), ...(quick && statusMemory !== 'unavailable' ? [metric('sampleMiB', 16)] : [])] }
  ];
  const volume = await statfs(parse(homedir()).root).catch(() => null);
  checks.push(volume && positive(volume.bsize) ? { kind: 'volume', name: '', status: 'info', reason: 'volumeSpace',
    metrics: [metric('availableGiB', round(volume.bavail * volume.bsize / GiB)), metric('totalGiB', round(volume.blocks * volume.bsize / GiB))] } :
    noData('volume', 'volumeUnavailable'));
  const [batteries, disks, displays] = platform === 'linux' ? await Promise.all([linuxBattery(), linuxDisks(quick), linuxDisplays()]) :
    platform === 'darwin' ? await Promise.all([appleBattery(), appleDisks(), appleDisplays()]) :
    platform === 'win32' ? await windowsHardware() : [[], [], []];
  checks.push(...(disks.length ? disks : [noData('disk', 'diskNotDetected')]),
    ...(batteries.length ? batteries : [noData('battery', 'batteryNotDetected')]),
    ...(displays.length ? displays : [noData('display', 'displayNotDetected')]));
  return { format: 'benchnext-hardware', version: 1,
    platform: supportedPlatforms.includes(platform) ? platform : 'other', collected, quick, checks };
}

const schema = {
  cpu: ['cpuInventory', 'cpuQuick'], memory: ['memoryInventory', 'memoryQuick', 'memorySkipped'],
  volume: ['volumeSpace', 'volumeUnavailable'],
  disk: ['diskNotDetected', 'smartToolMissing', 'smartPassed', 'smartFailed', 'smartSleeping', 'smartUnavailable', 'smartWear',
    'osDiskHealthy', 'osDiskWarning', 'osDiskFailed'],
  battery: ['batteryReading', 'batteryWear', 'batteryNotDetected', 'mobileBatteryWarning'],
  display: ['displayDetected', 'displayNotDetected'],
  system: ['usbReading', 'browserReading'], mobileConnectivity: ['usbFeatures', 'browserReading', 'mobileManual'],
  mobileTouch: ['mobileMeasured', 'mobileManual', 'mobileUnavailable'],
  mobileScreen: ['mobileManual', 'mobileUnavailable'],
  mobileCameraFront: ['mobileManual', 'mobileUnavailable'],
  mobileCameraRear: ['mobileManual', 'mobileUnavailable'],
  mobileMic: ['mobileManual', 'mobileUnavailable'],
  mobileAudio: ['mobileManual', 'mobileUnavailable'],
  mobileVibration: ['mobileManual', 'mobileUnavailable'],
  mobileMotion: ['mobileMeasured', 'mobileUnavailable']
};
const healthStatus = {
  cpuInventory: 'info', cpuQuick: ['pass', 'fail'], memoryInventory: 'info', memoryQuick: ['pass', 'fail'],
  memorySkipped: 'unavailable', volumeSpace: 'info', volumeUnavailable: 'unavailable',
  diskNotDetected: 'unavailable', smartToolMissing: 'unavailable', smartPassed: 'pass', smartFailed: 'fail',
  smartSleeping: 'unavailable', smartUnavailable: 'unavailable',
  osDiskHealthy: 'pass', osDiskWarning: 'warning', osDiskFailed: 'fail',
  batteryReading: 'info', batteryWear: 'warning', batteryNotDetected: 'unavailable',
  displayDetected: 'info', displayNotDetected: 'unavailable', smartWear: 'warning', mobileBatteryWarning: 'warning',
  usbReading: 'info', usbFeatures: 'info', browserReading: 'info',
  mobileManual: ['pass', 'fail'], mobileMeasured: ['pass', 'info'], mobileUnavailable: 'unavailable'
};
const metricKind = {
  cpu: ['logicalCpus'], memory: ['ramGiB', 'sampleMiB'], volume: ['availableGiB', 'totalGiB'],
  disk: ['diskGB', 'temperatureC', 'powerHours', 'wearPercent', 'mediaErrors', 'reallocated', 'pendingSectors', 'uncorrectable'],
  battery: ['charge', 'capacity', 'cycles', 'temperatureC', 'voltageV'], display: ['resolution', 'dpi'],
  system: ['osVersion', 'architecture', 'resolution', 'pixelRatio'],
  mobileConnectivity: ['features', 'networkState'],
  mobileTouch: ['coverage', 'touchPoints'], mobileScreen: [],
  mobileCameraFront: ['resolution'], mobileCameraRear: ['resolution'],
  mobileMic: ['peakLevel'], mobileAudio: [], mobileVibration: [], mobileMotion: ['sensorSamples']
};
const stringMetrics = new Set(['resolution', 'osVersion', 'architecture', 'features', 'networkState']);
export function validateHardware(input) {
  const invalid = () => { throw new TypeError('Invalid BenchNext hardware report'); };
  if (!input || input.format !== 'benchnext-hardware' || input.version !== 1 ||
      ![...supportedPlatforms, 'other', 'android', 'ios'].includes(input.platform) ||
      (input.source !== undefined && !['usb', 'browser'].includes(input.source)) || typeof input.quick !== 'boolean' ||
      typeof input.collected !== 'string' || input.collected.length !== 24 || !Number.isFinite(Date.parse(input.collected)) ||
      new Date(input.collected).toISOString() !== input.collected || !Array.isArray(input.checks) ||
      !input.checks.length || input.checks.length > 32) invalid();
  const checks = input.checks.map(row => {
    if (!row || !Object.hasOwn(schema, row.kind) || !schema[row.kind].includes(row.reason) ||
        typeof row.name !== 'string' || row.name.length > 100 ||
        ![healthStatus[row.reason]].flat().includes(row.status) ||
        !Array.isArray(row.metrics) || row.metrics.length > metricKind[row.kind].length) invalid();
    const metrics = row.metrics.map(m => {
      if (!m || !metricKind[row.kind].includes(m.key) ||
          (stringMetrics.has(m.key) ? typeof m.value !== 'string' || m.value.length > 100 :
            !isNumber(m.value) || m.value < (m.key === 'temperatureC' ? -80 : 0) || m.value > 1e10)) invalid();
      if (m.key === 'networkState' && !['online', 'offline'].includes(m.value)) invalid();
      return metric(m.key, typeof m.value === 'string' ? cleanName(m.value) : m.value);
    });
    if (new Set(metrics.map(m => m.key)).size !== metrics.length) invalid();
    return { kind: row.kind, name: cleanName(row.name), status: row.status, reason: row.reason, metrics };
  });
  return { format: input.format, version: 1, platform: input.platform, collected: input.collected, quick: input.quick,
    ...(input.source ? { source: input.source } : {}), checks };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { values: options } = parseArgs({ options: { quick: { type: 'boolean' }, help: { type: 'boolean' } } });
    if (options.help) console.log('Usage: node benchnext-hardware.mjs [--quick] > report.json');
    else console.log(JSON.stringify(await collectHardware(options), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
