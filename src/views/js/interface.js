(() => {
  const $ = (id) => document.getElementById(id);
  const themes = [
    ['pkgsender', 'Aurora', '#0a1021', '#121d34', '#91bdff', '#2863d5', '#4a40ad'],
    ['lagoon', 'Lagoon', '#061c22', '#0b2b35', '#65ebdf', '#087b77', '#155bb7'],
    ['orchid', 'Orchid', '#190d26', '#291837', '#e3adff', '#9941bc', '#be336c'],
    ['ember', 'Ember', '#201213', '#341d20', '#ffb18b', '#bb4930', '#9c2654'],
    ['dark', 'Midnight', '#06080c', '#101318', '#b1c6e7', '#38527a', '#202635'],
    ['light', 'Daylight', '#eef4fb', '#ffffff', '#2256a9', '#2763c5', '#a4ccff'],
  ];
  const photos = [
    ['space', 'Space', 'space.jpg'],
    ['abstract', 'Abstract', 'abstract.jpg'],
    ['scifi', 'Sci-fi', 'scifi.jpg'],
    ['gta', 'GTA', 'gta.jpg'],
    ['gow', 'God of War', 'god-of-war.jpg'],
    ['tlou', 'The Last of Us', 'the-last-of-us.jpg'],
    ['mgs', 'Metal Gear Solid', 'metal-gear-solid.jpg'],
    ['halloween', 'Halloween', 'halloween.jpg'],
    ['christmas', 'Christmas', 'christmas.jpg'],
    ...[1, 2, 3, 4, 5].map((n) => [
      'ps' + n,
      'PlayStation ' + n,
      'playstation-' + n + (n === 1 ? '.png' : '.jpg'),
    ]),
  ];
  const get = (key, defaultValue) => {
    try {
      return localStorage.getItem(key) ?? defaultValue;
    } catch {
      return defaultValue;
    }
  };
  const put = (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {}
  };
  const dialog = document.createElement('dialog');
  dialog.id = 'appearancePanel';
  dialog.setAttribute('aria-labelledby', 'appearanceTitle');
  dialog.innerHTML = `
    <header><div><h2 id="appearanceTitle">Themes</h2><p>Applies to every page in this browser.</p></div>
      <button id="themeClose" aria-label="Close themes"><i class="fa-solid fa-xmark"></i></button></header>
    <div class="themeBody">
      <h3>Colour</h3><div id="paletteGrid"></div>
      <h3>Wallpaper</h3><div id="imageGrid"></div>
    </div>
    <footer><label for="wallStrength">Wallpaper brightness</label>
      <input id="wallStrength" type="range" min="10" max="90" step="5">
      <output for="wallStrength" id="lightValue"></output></footer>`;
  document.body.append(dialog);
  const slider = $('wallStrength');
  let chosen,
    loaded = false;
  function apply(name) {
    const photo = photos.find((t) => t[0] === name);
    const palette = themes.find((t) => t[0] === name) || themes[0];
    chosen = photo || palette;
    document.body.dataset.theme = chosen[0];
    document.body.classList.toggle('wallpaper', !!photo);
    const [, , bg, card, accent, primary, second] = palette;
    const style = document.body.style;
    for (const [key, value] of Object.entries({
      base: bg,
      card,
      tint: accent,
      primary,
      second,
      wall: photo ? 'url("/public/theme-images/' + photo[2] + '")' : 'none',
    })) {
      style.setProperty('--ui-' + key, value);
    }
    $('activeSwatch').style.background = photo ? 'var(--ui-wall) center/cover' : primary;
    $('appearance').title = chosen[1];
    slider.disabled = !photo;
    dialog
      .querySelectorAll('[data-palette]')
      .forEach((button) =>
        button.setAttribute('aria-pressed', String(button.dataset.palette === chosen[0])),
      );
  }
  function brightness(value) {
    slider.value = value;
    $('lightValue').value = slider.value + '%';
    document.body.style.setProperty('--wall-dim', String(1 - Number(slider.value) / 100));
  }
  brightness(get('pkgsender-brightness', '55'));
  slider.oninput = () => {
    brightness(slider.value);
    put('pkgsender-brightness', slider.value);
  };
  function showThemes() {
    if (!loaded) {
      for (const row of [...themes, ...photos]) {
        const button = document.createElement('button');
        const image = row.length === 3;
        button.dataset.palette = row[0];
        const swatch = document.createElement('span');
        swatch.style.background = image
          ? 'url("/public/theme-images/' + row[2] + '") center/cover'
          : 'linear-gradient(125deg,' + row[2] + ',' + row[5] + ' 58%,' + row[6] + ')';
        button.append(swatch, document.createTextNode(row[1]));
        button.onclick = () => {
          apply(row[0]);
          put('pkgsender-theme', row[0]);
          window.logActivity('Theme changed to ' + row[1], 'success');
        };
        $(image ? 'imageGrid' : 'paletteGrid').append(button);
      }
      loaded = true;
    }
    apply(chosen[0]);
    dialog.showModal();
  }
  $('appearance').onclick = showThemes;
  if ($('chooseTheme')) $('chooseTheme').onclick = showThemes;
  $('themeClose').onclick = () => dialog.close();
  dialog.onclick = (e) => {
    const r = dialog.getBoundingClientRect();
    if (
      e.target === dialog &&
      (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    )
      dialog.close();
  };
  window.addEventListener('storage', (e) => {
    if (e.key === 'pkgsender-theme') apply(e.newValue);
    if (e.key === 'pkgsender-brightness') brightness(e.newValue || 55);
  });
  apply(get('pkgsender-theme', 'pkgsender'));

  const dock = document.createElement('aside');
  dock.id = 'activityDock';
  dock.setAttribute('aria-label', 'Activity');
  dock.innerHTML = `<section id="activityPanel" hidden>
      <header><strong>Activity log</strong><button id="clearActivity">Clear</button>
        <button id="hideActivity" aria-label="Minimize activity"><i class="fa-solid fa-chevron-down"></i></button></header>
      <ol id="activityRows"></ol>
    </section>
    <div id="activityBrief" hidden>
      <button id="activityMessage" aria-controls="activityPanel"></button>
      <button id="activityDismiss" aria-label="Dismiss notification"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <button id="activityToggle" aria-expanded="false" aria-controls="activityPanel"><i class="fa-solid fa-wave-square"></i> Activity <span id="eventCount"></span></button>
    <span id="announceAction" role="status"></span>`;
  document.body.append(dock);
  const panel = $('activityPanel'),
    toggle = $('activityToggle'),
    rows = $('activityRows'),
    brief = $('activityBrief');
  const storageKey = 'sender-activity-v5';
  const page = document.querySelector('#navigation [aria-current]')?.textContent.trim() || 'Library';
  let entries = [],
    timer,
    lastResultAt = 0;
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (Array.isArray(saved)) entries = saved.slice(0, 60);
  } catch {}
  function render() {
    $('eventCount').textContent = entries.length || '';
    rows.replaceChildren();
    if (!entries.length) rows.textContent = 'No recent activity.';
    for (const event of entries) {
      const li = document.createElement('li'),
        meta = document.createElement('small'),
        msg = document.createElement('div');
      li.dataset.level = event.type;
      meta.textContent = event.page + '  ·  ' + new Date(event.at).toLocaleTimeString();
      msg.textContent = event.message;
      li.append(meta, msg);
      if (event.reload && event.path === location.pathname) {
        const refresh = document.createElement('button');
        refresh.textContent = 'Refresh library';
        refresh.onclick = () => location.reload();
        li.append(refresh);
      }
      rows.append(li);
    }
  }
  function display(open) {
    panel.hidden = !open;
    brief.hidden = true;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      render();
      rows.scrollTop = 0;
      const queue = $('installQueueBox');
      if (queue && !queue.hidden) $('installQueueClose').click();
    }
  }
  function persist() {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(entries));
    } catch {}
    $('eventCount').textContent = entries.length || '';
    if (!panel.hidden) {
      const offset = rows.scrollTop;
      render();
      rows.scrollTop = offset;
    }
  }
  toggle.onclick = () => display(panel.hidden);
  $('activityMessage').onclick = () => display(true);
  $('hideActivity').onclick = () => display(false);
  $('activityDismiss').onclick = () => (brief.hidden = true);
  $('clearActivity').onclick = () => {
    entries = [];
    persist();
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) display(false);
  });
  window.logActivity = (text, type = 'info', options = {}) => {
    const message = String(text || '')
      .trim()
      .slice(0, 4096);
    if (!message || message === 'Ready.') return;
    const prev = entries[0],
      at = Date.now();
    const group = options.group || (/\d+%/.test(message) ? 'percent' : '');
    if (prev?.page === page && prev.message === message && at - prev.at < 2000) return;
    if (group && prev?.page === page && prev.group === group && at - prev.at < 30000) entries.shift();
    const event = {
      message,
      type: type || 'info',
      page,
      at,
      group,
      path: location.pathname,
      reload: !!options.reload,
    };
    entries.unshift(event);
    entries.length = Math.min(60, entries.length);
    persist();
    const refresh = /^(Loading payload list|Reading PS5|PS5 online|\d+ saved files loaded)/i.test(
      message,
    );
    if (options.quiet || (refresh && at - lastResultAt < 3500)) return;
    if (!refresh && ['error', 'success'].includes(type)) lastResultAt = at;
    $('announceAction').textContent = message;
    if (!panel.hidden) return;
    if (options.reload) {
      display(true);
      return;
    }
    brief.dataset.level = event.type;
    $('activityMessage').textContent = message;
    brief.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => (brief.hidden = true), type === 'error' ? 9500 : 4400);
  };
  render();
  document.addEventListener('pointerdown', (event) => {
    if (!dock.contains(event.target) && !event.target.closest('dialog')) brief.hidden = true;
  });
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[download],.link-card');
    if (link)
      window.logActivity(
        (link.hasAttribute('download') ? 'Download requested · ' : 'Opened · ') +
          (link.closest('.payload-item')?.querySelector('strong')?.textContent ||
            link.querySelector('strong')?.textContent ||
            link.textContent.trim()),
        'info',
      );
  });
  function observe(id, callback) {
    const node = $(id);
    if (!node) return;
    let last = node.textContent;
    new MutationObserver(() => {
      if (last === node.textContent) return;
      last = node.textContent;
      callback(last);
    }).observe(node, { childList: true, subtree: true, characterData: true });
  }
  observe('bulkHomebrewStatus', (text) =>
    window.logActivity(text, $('bulkHomebrewStatus').classList.contains('error') ? 'error' : 'info', {
      group: 'import',
    }),
  );
  observe('ps5EngineUpdateStatus', (text) =>
    window.logActivity(text, /failed|error|unavailable/i.test(text) ? 'error' : 'info', {
      quiet: /^idle$|up.to.date/i.test(text),
    }),
  );
  if ($('pldmgrLink') && $('statusBox'))
    observe('statusBox', (text) => window.logActivity(text, 'info', { group: 'host' }));
  observe('repairSummary', (text) =>
    window.logActivity(text + ' ' + $('repairDetail').textContent, 'info', { group: 'repair' }),
  );
  const queue = $('installQueueBox');
  if (queue)
    new MutationObserver(() => {
      if (!queue.hidden) display(false);
    }).observe(queue, { attributes: true, attributeFilter: ['hidden'] });
})();
