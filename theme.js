// Light or dark: follows the device until the visitor picks one with the header button, then remembers it here.
(() => {
  const root = document.documentElement, device = matchMedia('(prefers-color-scheme: dark)');
  let saved = null, button;
  try { saved = localStorage.getItem('theme'); } catch {} // storage can be blocked, the button still works
  const isDark = () => (saved ? saved === 'dark' : device.matches);
  function apply() {
    root.dataset.theme = isDark() ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]').content = isDark() ? '#0d1111' : '#f1f3f2';
    button?.setAttribute('aria-pressed', isDark());
  }
  apply();
  device.addEventListener('change', apply);
  addEventListener('storage', e => { if (e.key === 'theme') { saved = e.newValue; apply(); } });
  document.addEventListener('DOMContentLoaded', () => {
    button = document.createElement('button');
    button.className = 'theme';
    button.type = 'button';
    button.setAttribute('aria-label', 'Dark mode');
    document.querySelector('header').append(button);
    apply();
    button.addEventListener('click', () => {
      saved = isDark() ? 'light' : 'dark';
      try { localStorage.setItem('theme', saved); } catch {}
      if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(apply);
      else apply();
    });
  });
})();
