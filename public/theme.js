(() => {
  const modes = ['system', 'light', 'dark'];
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const key = 'bn-theme';
  let current = 'system';
  try { if (modes.includes(localStorage.getItem(key))) current = localStorage.getItem(key); } catch {}
  function apply() {
    const dark = current === 'dark' || (current === 'system' && media.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b111b' : '#f2f5fb');
    document.querySelectorAll('[data-theme-choice]').forEach(control => { control.value = current; });
  }
  function set(mode) {
    if (!modes.includes(mode)) return;
    current = mode;
    try { localStorage.setItem(key, mode); } catch {}
    apply();
  }
  apply();
  media.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      current = modes.includes(event.newValue) ? event.newValue : 'system';
      apply();
    }
  });
  document.addEventListener('change', event => {
    if (event.target.matches('[data-theme-choice]')) set(event.target.value);
  });
  window.benchTheme = { get: () => current };
})();
