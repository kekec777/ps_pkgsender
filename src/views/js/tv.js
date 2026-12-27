(() => {
  const tv = document.querySelector('[data-view="tv"]');
  const tiles = [...document.querySelectorAll('.tvTiles a')];
  const heading = document.querySelector('.managerHero h1');
  const original = heading.textContent;
  function sync() {
    const active = location.hash === '#tv';
    if (active) tv.click();
    else if (tv.getAttribute('aria-pressed') === 'true')
      document.querySelector('[data-view="library"]').click();
  }
  document.querySelector('.manageTabs').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const active = button === tv;
    heading.textContent = active ? 'TV launcher' : original;
    if (active) tiles[0].focus();
    if (active !== (location.hash === '#tv'))
      history.replaceState(null, '', location.pathname + location.search + (active ? '#tv' : ''));
  });
  document.querySelector('.tvTiles').addEventListener('keydown', (event) => {
    const direction = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    tiles[(tiles.indexOf(event.target) + direction + tiles.length) % tiles.length].focus();
  });
  window.addEventListener('hashchange', sync);
  sync();
})();
