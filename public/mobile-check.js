'use strict';

const terms = {
  en: {
    theme:'Theme', system:'System', light:'Light', dark:'Dark', title:'Phone & tablet diagnostics', intro:'Run the checks on this device, export a JSON report, and attach it to the device in BenchNext.',
    privacy:'Camera and microphone stay in this browser. Nothing is recorded or uploaded.',
    export:'Export report', locale:'Language', step:'Not tested', pass:'Passed', fail:'Fault found', info:'Measured', unavailable:'Unavailable',
    mobileTouch:'Touch & multitouch', touch:'Swipe across every cell, then touch with two fingers at once.',
    coverage:'Grid coverage', touchPoints:'Simultaneous touches', touchOnly:'Use the touchscreen to measure touch coverage.', clear:'Reset touch test',
    mobileScreen:'Display quality', screen:'Look for lines, dead pixels and uneven lighting on solid colors.', colors:'Open color test',
    next:'Next color', close:'Close', full:'Full screen', white:'White', black:'Black', red:'Red', green:'Green', blue:'Blue',
    mobileCameraFront:'Front camera', mobileCameraRear:'Rear camera', camera:'Open the live image and check focus, color and defects.', preview:'Open camera',
    mobileMic:'Microphone', mic:'Start the level meter and speak for four seconds. Check that the level rises.', measure:'Measure microphone',
    mobileAudio:'Speakers', audio:'Play a short tone and listen for dropouts or distortion.', tone:'Play tone',
    mobileVibration:'Vibration', vibration:'Run a short vibration and check that you feel it.', pulse:'Vibrate',
    mobileMotion:'Motion sensor', motion:'Start the check, then tilt and rotate the device for six seconds.', movement:'Read motion',
    mobileConnectivity:'Connectivity & ports', connections:'Use system settings to verify Wi-Fi, Bluetooth, location and cellular where supported. Connect a known-good charging cable and verify charging.',
    seen:'Browser network state', online:'Online reported', offline:'Offline reported', insecure:'Browser permissions may require HTTPS. Open the hosted page if you cannot start a test.',
    pending:'Test running…', blocked:'The browser did not expose this test or access was declined.',
    decision:'Confirm result', noMotion:'No motion samples were exposed.', motionCount:'Motion samples', peak:'Audio peak',
    sent:'Report prepared for download.', noTests:'Run at least one check before exporting.', resolution:'Video resolution'
  },
  it: {
    theme:'Tema', system:'Sistema', light:'Chiaro', dark:'Scuro', title:'Diagnostica telefoni e tablet', intro:'Esegui i controlli su questo dispositivo, esporta il report JSON e allegalo al dispositivo in BenchNext.',
    privacy:'Fotocamera e microfono restano in questo browser. La pagina non registra né invia audio o video.',
    export:'Esporta report', locale:'Lingua', step:'Da verificare', pass:'Superata', fail:'Difetto rilevato', info:'Misurata', unavailable:'Non disponibile',
    mobileTouch:'Touch e multitouch', touch:'Passa il dito su tutte le celle, poi tocca con due dita contemporaneamente.',
    coverage:'Copertura della griglia', touchPoints:'Tocchi simultanei', touchOnly:'Usa il touchscreen per misurare la copertura.', clear:'Azzera test touch',
    mobileScreen:'Qualità dello schermo', screen:'Cerca righe, pixel difettosi e illuminazione irregolare sui colori pieni.', colors:'Apri test colori',
    next:'Colore successivo', close:'Chiudi', full:'Schermo intero', white:'Bianco', black:'Nero', red:'Rosso', green:'Verde', blue:'Blu',
    mobileCameraFront:'Fotocamera anteriore', mobileCameraRear:'Fotocamera posteriore', camera:'Apri l’anteprima e controlla messa a fuoco, colori e difetti.', preview:'Apri fotocamera',
    mobileMic:'Microfono', mic:'Avvia il misuratore e parla per quattro secondi. Controlla che il livello salga.', measure:'Misura microfono',
    mobileAudio:'Altoparlanti', audio:'Riproduci un tono breve e ascolta eventuali distorsioni o interruzioni.', tone:'Riproduci tono',
    mobileVibration:'Vibrazione', vibration:'Avvia una breve vibrazione e verifica di sentirla.', pulse:'Attiva vibrazione',
    mobileMotion:'Sensore di movimento', motion:'Avvia il controllo, poi inclina e ruota il dispositivo per sei secondi.', movement:'Leggi movimento',
    mobileConnectivity:'Connettività e porte', connections:'Verifica Wi-Fi, Bluetooth, posizione e rete mobile nelle impostazioni, dove disponibili. Collega un cavo funzionante e verifica la ricarica.',
    seen:'Stato di rete del browser', online:'Online secondo il browser', offline:'Offline secondo il browser',
    insecure:'Alcuni controlli richiedono HTTPS. Se il browser li blocca, apri la pagina ospitata.',
    pending:'Verifica in corso…', blocked:'Il browser non rende disponibile il test, oppure il permesso è stato negato.',
    decision:'Conferma esito', noMotion:'Nessun dato di movimento disponibile.', motionCount:'Campioni di movimento',
    peak:'Picco audio', sent:'Report pronto per il download.', noTests:'Esegui almeno una verifica prima di esportare.', resolution:'Risoluzione video'
  }
};
const query = new URLSearchParams(location.search);
let lang = query.get('lang') === 'it' || (query.get('lang') !== 'en' && navigator.language.startsWith('it')) ? 'it' : 'en';
const text = key => terms[lang][key];
const root = document.querySelector('#mobile');
const tests = [
  ['mobileTouch','touch',''], ['mobileScreen','screen','colors'], ['mobileCameraFront','camera','preview'],
  ['mobileCameraRear','camera','preview'], ['mobileMic','mic','measure'], ['mobileAudio','audio','tone'],
  ['mobileVibration','vibration','pulse'], ['mobileMotion','motion','movement'], ['mobileConnectivity','connections','']
];
const results = new Map(), measurement = new Map();
const contacts = new Map(), covered = new Set();
const patterns = ['white','black','red','green','blue'];
let maxTouches = 0, colorIndex = 0, activeStream = null, monitor = null, runVersion = 0, motionCleanup;
const percent = value => Math.round(value) + '%';
const field = (key, value) => ({ key, value });
function record(kind, status, reason, metrics = []) {
  results.set(kind, { kind, status, reason, name: '', metrics });
  update(kind);
}
function update(kind) {
  const card = document.getElementById(kind);
  const state = results.get(kind)?.status || 'step';
  const badge = card.querySelector('.status');
  badge.className = 'status ' + state;
  badge.textContent = text(state);
}
function say(kind, value) {
  document.querySelector('#' + kind + ' .readings').textContent = value;
}
function overallNotice(key) { document.querySelector('#notice').textContent = text(key); }
function button(action, label, css = '', extra = '') {
  return '<button type="button" class="' + css + '" data-action="' + action + '" ' + extra + '>' + text(label) + '</button>';
}
function decisions(kind) {
  return '<div class="actions outcomes" role="group" aria-label="' + text('decision') + '" hidden>' +
    (kind === 'mobileTouch' ? '' : button('pass','pass')) + button('fail','fail') + '</div>';
}
function permitDecision(kind) { document.querySelector('#' + kind + ' .outcomes').hidden = false; }
function render() {
  document.documentElement.lang = lang;
  document.title = 'BenchNext · ' + text('title');
  root.innerHTML = '<section class="hero"><div class="brand"><b>BenchNext</b><div class="actions"><select data-theme-choice aria-label="' +
    text('theme') + '">' + ['system','light','dark'].map(value => '<option value="' + value + '">' + text(value) + '</option>').join('') +
    '</select><select id="language" aria-label="' + text('locale') +
    '"><option value="en">EN</option><option value="it">IT</option></select></div></div><h1>' + text('title') +
    '</h1><p>' + text('intro') + '</p><p>' + text('privacy') + '</p>' +
    (!isSecureContext ? '<p>' + text('insecure') + '</p>' : '') +
    '<div class="actions">' + button('export','export') + '</div><p id="notice" role="status"></p></section><div class="grid">' +
    tests.map(([id, hint, start]) => '<article class="card" id="' + id + '"><header><h2>' + text(id) + '</h2><span class="status"></span></header><p>' +
      text(hint) + '</p>' + (id === 'mobileTouch' ? '<div class="touch-grid" aria-label="' + text('coverage') + '">' +
      '<span aria-hidden="true"></span>'.repeat(35) + '</div>' + button('clear','clear') : '') +
      (start ? '<div class="actions">' + button('start',start,'primary') + '</div>' : '') +
      (id.startsWith('mobileCamera') ? '<video class="video" hidden muted autoplay playsinline></video>' +
        button('stop','close','camera-stop','hidden') : '') +
      (id === 'mobileMic' ? '<meter hidden min="0" max="100" value="0" aria-label="' + text('peak') + '"></meter>' : '') +
      '<small class="readings" role="status"></small>' + (id === 'mobileMotion' ? '' : decisions(id)) + '</article>').join('') +
    '</div><dialog id="colors" aria-label="' + text('mobileScreen') + '"><div class="screen-strip"><p role="status"></p><div class="actions">' +
    button('color','next','primary') + button('full','full') + button('close','close') + button('passScreen','pass') + button('failScreen','fail') +
    '</div></div></dialog>';
  document.querySelector('#language').value = lang;
  document.querySelector('[data-theme-choice]').value = window.benchTheme.get();
  for (const [kind] of tests) {
    update(kind);
    if (kind !== 'mobileMotion' && (measurement.has(kind) || results.has(kind))) permitDecision(kind);
  }
  say('mobileConnectivity', text('seen') + ' · ' + text(navigator.onLine ? 'online' : 'offline'));
  permitDecision('mobileConnectivity');
  if (covered.size) paintCoverage();
}
function paintCoverage() {
  const cells = document.querySelectorAll('.touch-grid span');
  cells.forEach((element, index) => element.classList.toggle('seen', covered.has(index)));
  say('mobileTouch', text('coverage') + ' · ' + percent(covered.size / 35 * 100) + '   |   ' + text('touchPoints') + ' · ' + maxTouches);
}
function touchInput(event) {
  const board = event.target.closest('.touch-grid');
  if (!board) return;
  if (event.pointerType !== 'touch') { if (event.type === 'pointerdown') say('mobileTouch', text('touchOnly')); return; }
  if (event.type === 'pointerdown') {
    board.setPointerCapture(event.pointerId);
    contacts.set(event.pointerId, null);
    maxTouches = Math.max(maxTouches, contacts.size);
  } else if (!contacts.has(event.pointerId)) return;
  if (['pointerup','pointercancel','lostpointercapture'].includes(event.type)) {
    contacts.delete(event.pointerId);
    return;
  }
  const bounds = board.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width, y = (event.clientY - bounds.top) / bounds.height;
  if (x < 0 || x >= 1 || y < 0 || y >= 1) { contacts.set(event.pointerId, null); return; }
  const index = Math.floor(y * 7) * 5 + Math.floor(x * 5);
  covered.add(index);
  contacts.set(event.pointerId, index);
  const metrics = [field('coverage',Math.round(covered.size / 35 * 100)), field('touchPoints',maxTouches)];
  measurement.set('mobileTouch', metrics);
  if (results.get('mobileTouch')?.status !== 'fail') {
    record('mobileTouch', covered.size === 35 && maxTouches >= 2 ? 'pass' : 'info', 'mobileMeasured', metrics);
  }
  paintCoverage();
  permitDecision('mobileTouch');
}
for (const name of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture']) root.addEventListener(name, touchInput);

function showColor() {
  const dialog = document.querySelector('#colors');
  const color = patterns[colorIndex];
  dialog.dataset.color = color;
  dialog.querySelector('p').textContent = text(color) + ' · ' + (colorIndex + 1) + '/' + patterns.length;
}

function stopLive() {
  runVersion++;
  activeStream?.getTracks().forEach(track => track.stop());
  activeStream = null;
  root.querySelectorAll('.camera-stop').forEach(button => { button.hidden = true; });
  root.querySelectorAll('video').forEach(video => { video.srcObject = null; video.hidden = true; });
  monitor?.close().catch(() => {});
  monitor = null;
  motionCleanup?.();
  motionCleanup = undefined;
}
function unsupported(kind, key = 'blocked') {
  record(kind, 'unavailable', 'mobileUnavailable');
  say(kind, text(key));
}
async function camera(kind, token) {
  const facingMode = { exact: kind === 'mobileCameraFront' ? 'user' : 'environment' };
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode }, audio: false });
  if (token !== runVersion) { stream.getTracks().forEach(track => track.stop()); return; }
  activeStream = stream;
  const video = document.querySelector('#' + kind + ' video');
  video.srcObject = stream; video.hidden = false;
  document.querySelector('#' + kind + ' .camera-stop').hidden = false;
  const {width,height} = stream.getVideoTracks()[0].getSettings();
  const dimensions = width && height ? width + '×' + height : '';
  measurement.set(kind, dimensions ? [field('resolution',dimensions)] : []);
  say(kind, dimensions ? text('resolution') + ' · ' + dimensions : '');
  permitDecision(kind);
}
const audioContext = () => new (window.AudioContext || window.webkitAudioContext)();
async function microphone(kind, token) {
  monitor = audioContext();
  const context = monitor;
  await context.resume();
  if (token !== runVersion) return;
  const stream = await navigator.mediaDevices.getUserMedia({audio:true});
  if (token !== runVersion) { stream.getTracks().forEach(track => track.stop()); return; }
  activeStream = stream;
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);
  const meter = document.querySelector('#mobileMic meter');
  let peak = 0;
  meter.hidden = false;
  const start = performance.now();
  function frame(at) {
    if (token !== runVersion) return;
    analyser.getFloatTimeDomainData(buffer);
    const rms = Math.sqrt(buffer.reduce((sum, value) => sum + value * value, 0) / buffer.length);
    const level = Math.min(100, Math.round(rms * 100));
    peak = Math.max(peak,level);
    meter.value = level;
    if (at - start < 4000) requestAnimationFrame(frame);
    else {
      meter.value = peak;
      measurement.set(kind,[field('peakLevel',peak)]);
      say(kind,text('peak') + ' · ' + percent(peak));
      permitDecision(kind);
      stopLive();
    }
  }
  requestAnimationFrame(frame);
}
async function speaker(kind, token) {
  monitor = audioContext();
  const context = monitor;
  await context.resume();
  if (token !== runVersion) return;
  const oscillator = context.createOscillator(), gain = context.createGain();
  gain.gain.setValueAtTime(.10,context.currentTime);
  gain.gain.linearRampToValueAtTime(0,context.currentTime + .7);
  oscillator.frequency.setValueAtTime(440,context.currentTime);
  oscillator.frequency.setValueAtTime(660,context.currentTime + .35);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + .7);
  oscillator.onended = () => {
    if (token !== runVersion) return;
    measurement.set(kind,[]); say(kind,''); permitDecision(kind); stopLive();
  };
}
async function motion(kind, token) {
  if (!window.DeviceMotionEvent) return unsupported(kind);
  if (typeof DeviceMotionEvent.requestPermission === 'function' &&
      await DeviceMotionEvent.requestPermission() !== 'granted') {
    if (token === runVersion) unsupported(kind);
    return;
  }
  if (token !== runVersion) return;
  let count = 0;
  const observe = event => {
    const readings = [event.accelerationIncludingGravity, event.rotationRate];
    if (readings.some(row => row && [row.x,row.y,row.z,row.alpha,row.beta,row.gamma].some(Number.isFinite))) count++;
  };
  window.addEventListener('devicemotion', observe);
  const timer = setTimeout(() => {
    if (token !== runVersion) return;
    stopLive();
    if (!count) return unsupported(kind,'noMotion');
    record(kind,'info','mobileMeasured',[field('sensorSamples',count)]);
    say(kind,text('motionCount') + ' · ' + count);
  },6000);
  motionCleanup = () => { clearTimeout(timer); window.removeEventListener('devicemotion',observe); };
}
async function start(kind) {
  stopLive();
  const token = runVersion;
  if (kind === 'mobileScreen') {
    colorIndex = 0;
    const dialog = document.querySelector('#colors');
    dialog.showModal(); showColor(); return;
  }
  say(kind,text('pending'));
  try {
    if (kind.startsWith('mobileCamera')) await camera(kind,token);
    if (kind === 'mobileMic') await microphone(kind,token);
    if (kind === 'mobileAudio') await speaker(kind,token);
    if (kind === 'mobileMotion') await motion(kind,token);
    if (kind === 'mobileVibration') {
      if (!navigator.vibrate?.([100,70,100])) return unsupported(kind);
      measurement.set(kind,[]); say(kind,''); permitDecision(kind);
    }
  } catch {
    if (token === runVersion) { stopLive(); unsupported(kind); }
  }
}
function saveOutcome(kind, status) {
  const metrics = kind === 'mobileConnectivity' ? [field('networkState',navigator.onLine ? 'online' : 'offline')] : measurement.get(kind) || [];
  record(kind,status,'mobileManual',metrics);
  stopLive();
}
function platform() {
  if (/android/i.test(navigator.userAgent)) return 'android';
  if (/ipad|iphone|ipod/i.test(navigator.userAgent) || (/mac/i.test(navigator.platform) && navigator.maxTouchPoints > 1)) return 'ios';
  return 'other';
}
function download() {
  if (!results.size) return overallNotice('noTests');
  const system = {kind:'system',name:'',status:'info',reason:'browserReading',metrics:[
    field('resolution',screen.width + '×' + screen.height),field('pixelRatio',devicePixelRatio)
  ]};
  const report = {format:'benchnext-hardware',version:1,source:'browser',platform:platform(),
    quick:false,collected:new Date().toISOString(),checks:[system,...results.values()]};
  const url = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  const link = Object.assign(document.createElement('a'),{href:url,download:'benchnext-mobile-report.json'});
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url),1000);
  overallNotice('sent');
}
root.addEventListener('click', async event => {
  const target = event.target.closest('button[data-action]');
  if (!target) return;
  const action = target.dataset.action, kind = target.closest('.card')?.id, dialog = document.querySelector('#colors');
  if (action === 'export') return download();
  if (action === 'start') return start(kind);
  if (action === 'stop') return stopLive();
  if (action === 'clear') {
    covered.clear(); contacts.clear(); maxTouches = 0; results.delete(kind); measurement.delete(kind);
    target.closest('.card').querySelector('.outcomes').hidden = true;
    paintCoverage(); update(kind); return;
  }
  if (action === 'pass' || action === 'fail') return saveOutcome(kind,action);
  if (action === 'passScreen' || action === 'failScreen') {
    saveOutcome('mobileScreen',action === 'passScreen' ? 'pass' : 'fail'); dialog.close(); return;
  }
  if (action === 'close') return dialog.close();
  if (action === 'color') { colorIndex = (colorIndex + 1) % patterns.length; return showColor(); }
  if (action === 'full') { try { await dialog.requestFullscreen(); } catch {} }
});
root.addEventListener('change', event => {
  if (event.target.id !== 'language') return;
  stopLive(); contacts.clear(); lang = event.target.value; render();
});
window.addEventListener('pagehide',stopLive);
document.addEventListener('visibilitychange', () => { if (document.hidden) stopLive(); });
render();
