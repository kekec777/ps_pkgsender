(() => {
  const $ = (id) => document.getElementById(id);
  const list = $('homebrewList') || $('payloadList');
  const home = !!$('homebrewList');
  const query = $('managerQuery'),
    filter = $('managerFilter'),
    host = $('ps5Host'),
    port = $('ps5Port');
  function label() {
    $('hostLabel').textContent =
      (host.value.trim() || 'Set PS5 address') +
      ($('payloadList') && port?.value ? ' · ' + port.value : '');
  }
  if (host && $('hostLabel')) {
    host.addEventListener('input', label);
    port?.addEventListener('input', label);
    label();
  }
  $('homeTheme')?.addEventListener('click', () => $('appearance').click());
  const tabs = [...document.querySelectorAll('.manageTabs button')];
  function view(name) {
    document
      .querySelectorAll('[data-pane]')
      .forEach((pane) => (pane.hidden = pane.dataset.pane !== name));
    tabs.forEach((tab) => tab.setAttribute('aria-pressed', String(tab.dataset.view === name)));
  }
  document.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => view(b.dataset.view)));
  if ($('options')) {
    function showSettings() {
      if (location.hash === '#settings') view('settings');
    }
    showSettings();
    window.addEventListener('hashchange', showSettings);
    document.querySelectorAll('[data-view]').forEach((button) =>
      button.addEventListener('click', () => {
        if (button.dataset.view !== 'settings' && location.hash === '#settings')
          history.replaceState(null, '', location.pathname + location.search);
      }),
    );
  }
  if (host) {
    async function syncAddress() {
      try {
        const response = await fetch('/api/ps5ip', { cache: 'no-store' });
        if (!response.ok) throw new Error();
        const { variable } = await response.json();
        if (typeof variable !== 'string' || variable === host.value) return;
        host.value = variable;
        host.dispatchEvent(new Event('input'));
        if ($('payloadHost')) $('payloadHost').textContent = variable || 'PS5-IP';
        const refresh =
          $('refreshRomsBtn') || $('refreshGamesBtn') || $('refreshBtn') || $('ps3Refresh');
        if (refresh) refresh.click();
      } catch {
        window.logActivity?.(
          'Could not check the shared PS5 address. Verify the target before sending.',
        );
      }
    }
    window.addEventListener('focus', syncAddress);
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) syncAddress();
    });
  }
  if (!query) return;
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') list?.querySelectorAll('details[open]').forEach((m) => (m.open = false));
    if (
      event.key === '/' &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.target.closest('input,select,textarea,dialog')
    ) {
      event.preventDefault();
      view('library');
      query.focus();
      query.select();
    }
  });

  if (!list) {
    const container = document.querySelector('.remote-list,.links-grid');
    let entries = [],
      sections = [];
    function groupSystems() {
      const rows = [...container.querySelectorAll(':scope > [data-system]')];
      if (!rows.length) return;
      const groups = new Map();
      for (const row of rows) {
        const raw = row.dataset.system;
        const key =
          {
            psx: 'PS1',
            ps1: 'PS1',
            psp: 'PSP',
            ps2: 'PS2',
            gen: 'Gen',
            megadrive: 'Gen',
            genesis: 'Gen',
          }[raw.toLowerCase()] || raw.toUpperCase();
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
      }
      sections = [];
      for (const [name, items] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
        const box = document.createElement('details'),
          title = document.createElement('summary');
        box.open = true;
        box.className = 'systemShelf';
        box.append(title, ...items);
        container.append(box);
        sections.push({ box, title, name, items });
      }
    }
    function applySearch() {
      const words = query.value.toLowerCase().trim().split(/\s+/);
      let matches = 0;
      for (const { row, text, format } of entries) {
        row.hidden =
          !!(filter?.value && filter.value !== format) || !words.every((word) => text.includes(word));
        if (!row.hidden) matches++;
      }
      for (const { box, title, name, items } of sections) {
        const n = items.filter((row) => !row.hidden).length;
        title.textContent = name + ' · ' + n;
        box.hidden = !n;
        if (n && (query.value || filter?.value)) box.open = true;
      }
      $('libraryCount').textContent = entries.length || '';
      $('managerHint').textContent = entries.length
        ? matches + ' of ' + entries.length + (filter ? ' files' : ' services')
        : '';
      $('managerEmpty').hidden = !entries.length || matches > 0;
    }
    function indexRows() {
      if (!container.querySelector('.systemShelf')) sections = [];
      groupSystems();
      entries = Array.from(container.querySelectorAll('.remote-item,.link-card'), (row) => {
        const name = row.querySelector('strong').textContent;
        const format = name.match(/\.([a-z0-9]{1,8})$/i)?.[1].toUpperCase() || 'Other';
        if (filter && !row.querySelector('.fileGlyph')) {
          const icon = document.createElement('span');
          icon.className = 'fileGlyph';
          icon.innerHTML = '<i class="fa-solid fa-gamepad"></i>';
          if (row.dataset.cover) {
            const cover = new Image();
            cover.loading = 'lazy';
            cover.alt = '';
            cover.onerror = () => cover.remove();
            cover.src = row.dataset.cover;
            icon.append(cover);
            icon.classList.add('remoteCover');
          }
          row.prepend(icon);
        }
        return { row, format, text: (row.textContent + ' ' + (row.dataset.system || '')).toLowerCase() };
      });
      if (filter && entries.length) {
        const selected = filter.value;
        filter.length = 1;
        for (const ext of [...new Set(entries.map((entry) => entry.format))].sort())
          filter.add(new Option(ext, ext, false, ext === selected));
      }
      applySearch();
    }
    new MutationObserver(indexRows).observe(container, { childList: true });
    query.oninput = applySearch;
    if (filter) filter.onchange = applySearch;
    indexRows();
    return;
  }
  function filterRows() {
    const items = [...list.querySelectorAll(':scope > [data-tags]')];
    const words = query.value.trim().toLowerCase().split(/\s+/);
    let count = 0;
    for (const row of items) {
      const text = row.querySelector('.homebrew-name,.payload-name').textContent.toLowerCase();
      row.hidden = !(
        words.every((word) => text.includes(word)) &&
        (!filter.value || row.dataset.tags.split(' ').includes(filter.value))
      );
      if (!row.hidden) count++;
    }
    $('libraryCount').textContent = items.length;
    $('managerHint').textContent = count + ' of ' + items.length + (home ? ' apps' : ' files');
    $('managerEmpty').hidden = count > 0 || !items.length;
  }
  let lastCheck = 0;
  if (!home)
    window.checkPayloadPresence = async () => {
      const revision = ++lastCheck;
      const rows = [...list.querySelectorAll('[data-filename]')];
      if (!rows.length) return;
      let names;
      try {
        const response = await fetch('/api/ps5/payloads/remote', { cache: 'no-store' });
        const data = await response.json();
        if (response.ok && data.ok && Array.isArray(data.payloads)) {
          names = new Set(
            data.payloads.map((entry) => (entry.localName || entry.name || '').toLowerCase()),
          );
        }
      } catch {}
      if (revision !== lastCheck) return;
      for (const row of rows) {
        const installed = names?.has(row.dataset.filename.toLowerCase());
        const type = row.dataset.tags.split(' ')[0];
        row.dataset.tags = type + ' ' + (!names ? 'unknown' : installed ? 'installed' : 'localonly');
        const badge = row.querySelector('.fileBadge');
        if (!badge) continue;
        badge.textContent = !names ? 'Unknown' : installed ? 'Installed' : 'Server only';
        badge.title = !names
          ? 'Could not read the PS5 payload folder'
          : 'Checked by filename in the PS5 payload folder';
      }
      filterRows();
    };
  function decorate(row) {
    if (!row.dataset.tags || row.dataset.styled) return;
    row.dataset.styled = '1';
    const tags = row.dataset.tags.split(' ');
    const icon = document.createElement('span');
    icon.className = 'fileGlyph';
    const glyph = document.createElement('i');
    glyph.className =
      'fa-solid ' + (home ? (tags.includes('exfat') ? 'fa-hard-drive' : 'fa-cube') : 'fa-file-code');
    icon.append(glyph);
    row.prepend(icon);
    const badge = document.createElement('span');
    badge.className = 'fileBadge';
    badge.textContent = home ? row.dataset.presence : 'Checking…';
    row.querySelector('strong').after(badge);
    const actions = row.querySelector('.homebrew-actions,.payload-actions');
    const more = document.createElement('details');
    more.className = 'extraActions';
    more.innerHTML =
      '<summary aria-label="More actions" title="More actions"><i class="fa-solid fa-ellipsis"></i></summary><div></div>';
    for (const control of [...actions.children]) {
      if (home && control.disabled && !tags.includes('local') && control.dataset.action === 'sync')
        control.hidden = true;
      if (home && tags.includes('exfat') && control.disabled) control.hidden = true;
      if (['sync', 'check', 'send'].includes(control.dataset.action)) continue;
      more.lastChild.append(control);
    }
    if (more.lastChild.querySelector('button:not([hidden]),a')) actions.append(more);
    more.addEventListener('toggle', () => {
      if (!more.open) return;
      const menu = more.lastChild;
      more.classList.remove('above');
      if (
        menu.getBoundingClientRect().bottom > innerHeight - 65 &&
        more.getBoundingClientRect().top > menu.offsetHeight + 12
      )
        more.classList.add('above');
    });
  }
  new MutationObserver((records) => {
    for (const record of records)
      for (const child of record.addedNodes)
        if (child.nodeType === 1 && child.parentElement === list) decorate(child);
    filterRows();
  }).observe(list, { childList: true, subtree: true });
  query.oninput = filterRows;
  filter.onchange = filterRows;
  document.addEventListener('click', (event) => {
    for (const more of list.querySelectorAll('details[open]')) {
      if (!more.contains(event.target) || event.target.closest('button,a')) more.open = false;
    }
  });
  const file = $('homebrewFile') || $('payloadFile');
  if (!home)
    file.addEventListener('change', () => {
      if (file.files.length) window.logActivity('Selected ' + file.files[0].name);
    });
})();
