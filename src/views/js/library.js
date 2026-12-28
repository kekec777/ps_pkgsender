(() => {
  const byId = (id) => document.getElementById(id);
  const search = byId('pkgSearch'),
    sort = byId('sort'),
    expand = byId('expandAll');
  const normalize = (s) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const folders = [...document.querySelectorAll('.pkg-folder')].map((node, index) => ({
    node,
    index,
    name: node.dataset.folder,
    button: node.querySelector('.accordion-button'),
    panel: node.querySelector('.accordion-collapse'),
    rows: [...node.querySelectorAll('.pkg-row')].map((row) => ({
      row,
      platform: row.dataset.platform || node.dataset.platform,
      text: normalize(
        [node.dataset.folder, row.dataset.search, row.querySelector('.pkg-title').textContent].join(' '),
      ),
    })),
  }));
  const visible = () => folders.filter((f) => !f.node.hidden);
  function open(f, state) {
    if (f.panel.classList.contains('show') === state) return;
    f.panel.classList.toggle('show', state);
    f.button.classList.toggle('collapsed', !state);
    f.button.setAttribute('aria-expanded', String(state));
  }
  const switchers = [...document.querySelectorAll('[data-layout]')];
  const layoutKey = 'layout:' + location.pathname;
  const groups = [];
  const stemOf = (name) =>
    normalize(name)
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const packages = folders
    .flatMap((folder) =>
      folder.rows.map((item) => {
        const name = item.row
          .querySelector('.pkg-title')
          .textContent.trim()
          .replace(/\.pkg$/i, '');
        const stem = stemOf(name);
        return {
          folder,
          item,
          name,
          stem,
          bytes: Number(item.row.dataset.bytes),
          key: item.platform + '/' + stem,
        };
      }),
    )
    .filter((p) => ['ps4', 'ps5'].includes(p.item.platform));
  // A real top-level game folder defines a card, including nested DLC folders.
  // Root-level files have synthetic folders and still need filename matching.
  const updatePattern =
    /^(?:(.+?) )?((?:update|patch)(?: (?:v|ver|version)? ?\d+(?: \d+)*)?|(?:v|ver|version) ?\d+(?: \d+)*)$/;
  const byDirectory = new Map();
  const loose = [];
  for (const pkg of packages) {
    const parts = (pkg.item.row.dataset.relative || '').split(/[\\/]/);
    pkg.update = pkg.stem.match(updatePattern);
    if (parts.length === 1) {
      loose.push(pkg);
      continue;
    }
    const key = pkg.item.platform + '/' + parts[0];
    if (!byDirectory.has(key)) byDirectory.set(key, { name: stemOf(parts[0]), files: [] });
    byDirectory.get(key).files.push(pkg);
  }
  function baseRank(pkg, folder) {
    const stem = pkg.stem;
    if (stem && stem === folder) return 6;
    if (pkg.update || /\b(dlc\d*|patch|update|backport|add ?ons?|expansion|dev mode)\b/.test(stem))
      return 0;
    if (/\bbase(?: game)?$/.test(stem)) return 5;
    if (/(?:cusa|ppsa)\d{5}$/.test(stem)) return 4;
    if (/(?:cusa|ppsa)\d{5} /.test(stem)) return 1;
    return 2;
  }
  for (const { name, files } of byDirectory.values()) {
    if (files.length < 2) continue;
    const base = files.reduce((best, file) => {
      const delta = baseRank(file, name) - baseRank(best, name);
      return delta > 0 || (delta === 0 && file.bytes > best.bytes) ? file : best;
    });
    for (const file of files) if (file !== base) file.parent = base;
  }
  const bases = new Map();
  for (const pkg of loose) bases.set(pkg.key, bases.has(pkg.key) ? null : pkg);
  for (const pkg of loose) {
    const match =
      pkg.update ||
      pkg.stem.match(/^(.+?) (?:dlc\d*|add ?ons?|expansion)(?: |$)/) ||
      pkg.stem.match(/^(.+?(?:ppsa|cusa)\d{5}) (?:[a-z0-9 ]*pack[a-z0-9 ]*|[a-z][a-z0-9]*0{3,})$/);
    if (!match?.[1]) continue;
    const base = bases.get(pkg.item.platform + '/' + match[1]);
    if (base && base !== pkg) pkg.parent = base;
  }
  for (const pkg of packages) {
    const base = pkg.parent;
    if (!base || base.parent) continue;
    if (!base.panel) {
      base.panel = document.createElement('details');
      base.panel.className = 'addons';
      base.toggle = document.createElement('summary');
      base.panel.append(base.toggle);
      addBatchButton(base);
      base.lines = document.createElement('div');
      base.lines.className = 'addonList';
      base.panel.append(base.lines);
      base.item.row.append(base.panel);
      base.children = [];
      groups.push(base);
    }
    const line = document.createElement('div');
    line.className = 'addonLine';
    const name = document.createElement('strong');
    const suffix = pkg.name.toLowerCase().startsWith(base.name.toLowerCase())
      ? pkg.name.slice(base.name.length)
      : pkg.name;
    name.textContent =
      suffix
        .replace(/^[ _.\-]+/, '')
        .replace(/([a-z])0{3,}$/i, '$1')
        .replace(/[_]+/g, ' ')
        .replace(/([A-Z])PACK$/, '$1 PACK')
        .trim() || pkg.name;
    if (pkg.update) {
      pkg.item.text += ' update patch';
      const version = suffix.replace(/^[ _.-]+/, '').replace(/_/g, ' ');
      name.textContent = /^(update|patch)/i.test(version) ? version : 'Update ' + version;
    }
    name.title = pkg.name + '.pkg';
    const size = document.createElement('small');
    size.textContent = pkg.item.row.querySelector('.pkg-meta').textContent.trim();
    const install = document.createElement('button');
    install.type = 'button';
    install.className = 'btn green';
    install.textContent = 'Install';
    install.setAttribute('aria-label', 'Install ' + pkg.name);
    const form = pkg.item.row.querySelector('.install-form');
    const original = form.querySelector('button');
    install.onclick = () => {
      if (!original.disabled) form.requestSubmit(original);
    };
    new MutationObserver(() => {
      install.disabled = original.disabled;
    }).observe(original, { attributes: true, attributeFilter: ['disabled'] });
    line.append(name, size, install);
    base.lines.append(line);
    base.children.push({ pkg, line });
    pkg.item.row.classList.add('addonSource');
  }
  function addBatchButton(base) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn green installExtras';
    const result = document.createElement('small');
    result.setAttribute('role', 'status');
    result.className = 'batchResult';
    base.panel.append(button, result);
    base.batchButton = button;
    button.onclick = async () => {
      if (button.disabled) return;
      const selected = base.children.filter((child) => !child.line.hidden);
      if (!selected.length) return;
      const target = window.PKGSENDER_CONSOLE.label;
      const scope = selected.length === base.children.length ? 'all' : 'the matching';
      if (
        !confirm(
          'Queue ' +
            scope +
            ' ' +
            selected.length +
            ' DLC / update packages for ' +
            base.name +
            ' on ' +
            target +
            '? The base game is excluded.',
        )
      )
        return;
      const pathOf = (pkg) => pkg.item.row.querySelector('input[name="filepath"]').value;
      const files = selected.map((child) => pathOf(child.pkg));
      button.disabled = true;
      result.textContent = 'Queueing…';
      try {
        const { queued, skipped } = await window.queueAddons(pathOf(base), files);
        result.textContent = queued + ' queued' + (skipped ? ' · ' + skipped + ' already active' : '');
        window.logActivity(base.name + ' · ' + result.textContent, 'success');
      } catch (error) {
        result.textContent = error.message + ' Check the queue before retrying.';
        window.logActivity(result.textContent, 'error');
      } finally {
        button.disabled = false;
      }
    };
  }

  const selection = window.gameSelection(folders, groups);
  let grid = false;
  function setLayout(mode) {
    grid = mode === 'grid';
    byId('accordion_pkgs')?.classList.toggle('coverGrid', grid);
    for (const button of switchers) {
      button.setAttribute('aria-pressed', String(button.dataset.layout === mode));
    }
    updateExpand();
  }
  for (const button of switchers) {
    button.onclick = () => {
      top();
      setLayout(button.dataset.layout);
      apply();
      try {
        localStorage.setItem(layoutKey, button.dataset.layout);
      } catch {}
    };
  }
  try {
    if (localStorage.getItem(layoutKey) === 'grid') setLayout('grid');
  } catch {}
  function updateExpand() {
    const list = visible();
    expand.hidden = grid || !list.length;
    expand.textContent = list.every((f) => f.panel.classList.contains('show'))
      ? 'Collapse all'
      : 'Expand all';
  }
  const folderByNode = new Map(folders.map((f) => [f.node, f]));
  byId('accordion_pkgs')?.addEventListener('click', (event) => {
    if (event.target.closest('.folder-cover')) return;
    const button = event.target.closest('.accordion-button');
    if (!button) return;
    const folder = folderByNode.get(button.closest('.pkg-folder'));
    open(folder, !folder.panel.classList.contains('show'));
    updateExpand();
  });
  expand.onclick = () => {
    const list = visible();
    const state = list.some((f) => !f.panel.classList.contains('show'));
    list.forEach((f) => open(f, state));
    updateExpand();
  };
  let beforeSearch;

  const apply = () => {
    const query = normalize(search.value.trim());
    const words = query.split(/\s+/);
    if (query && !beforeSearch)
      beforeSearch = new Set(folders.filter((f) => f.panel.classList.contains('show')));
    let count = 0;
    for (const f of folders) {
      let matches = 0;
      for (const r of f.rows) {
        const match =
          words.every((w) => /^\d+$/.test(w)
            ? r.text.replace(/\bps[1-5]\b/g,'').includes(w)
            : r.text.includes(w));
        if (r.row.hidden === match) r.row.hidden = !match;
        if (match) matches++;
      }
      if (f.node.hidden === Boolean(matches)) f.node.hidden = !matches;
      count += matches;
      if (query) open(f, !!matches);
      else if (beforeSearch) open(f, beforeSearch.has(f));
    }
    if (grid) {
      for (const base of groups) {
        const matchedBase = !base.item.row.hidden;
        let shown = 0;
        for (const { pkg, line } of base.children) {
          line.hidden = pkg.item.row.hidden;
          if (!line.hidden) shown++;
        }
        if (base.toggle.textContent !== 'DLC / Update · ' + shown) base.lines.scrollTop = 0;
        base.panel.hidden = !shown;
        base.batchButton.hidden = shown < 2;
        base.batchButton.textContent =
          (shown === base.children.length ? 'Install all' : 'Install matching') + ' (' + shown + ')';
        base.toggle.textContent = 'DLC / Update · ' + shown;
        if (!matchedBase && shown) {
          base.item.row.hidden = false;
          base.folder.node.hidden = false;
          base.panel.open = true;
        }
      }
    }
    selection?.refresh();
    if (!query) beforeSearch = null;
    const n = visible().length;
    byId('resultCount').textContent =
      count + (count === 1 ? ' file in ' : ' files in ') + n + (n === 1 ? ' folder' : ' folders');
    byId('nothing').hidden = !!count || !folders.length;
    byId('reset').hidden = !query;
    updateExpand();
  };
  const top = () => {
    const y = byId('libraryStart').getBoundingClientRect().top + window.scrollY;
    if (window.scrollY > y) window.scrollTo({ top: y, behavior: 'instant' });
  };
  byId('reset').onclick = () => {

    search.value = '';
    top();
    apply();
    search.focus();
  };
  let frame;
  search.oninput = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      top();
      apply();
    });
  };
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  const orders = {
    default: (a, b) => a.index - b.index,
    az: (a, b) => collator.compare(a.name, b.name),
    za: (a, b) => collator.compare(b.name, a.name),
    count: (a, b) => b.rows.length - a.rows.length,
  };
  sort.onchange = () => {
    top();
    const list = byId('accordion_pkgs');
    if (list)
      list.append(
        ...folders
          .slice()
          .sort(orders[sort.value])
          .map((f) => f.node),
      );
    try {
      localStorage.setItem('sort:' + location.pathname, sort.value);
    } catch {}
  };
  try {
    const saved = localStorage.getItem('sort:' + location.pathname);
    if (Object.hasOwn(orders, saved)) {
      sort.value = saved;
      sort.onchange();
    }
  } catch {}
  const drawer = byId('drawer');
  document.addEventListener('keydown', (e) => {
    if (drawer.open || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') {
      if (e.target === search && byId('imageModal').hidden) {
        e.preventDefault();
        search.value = '';
        apply();
      }
    }
    if (
      e.key === '/' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.target.closest('input,select,textarea,[contenteditable]') &&
      byId('imageModal').hidden
    ) {
      e.preventDefault();
      document.querySelector('.manageTabs [data-view=library]').click();
      search.focus();
      search.select();
    }
  });
  const discs = [...document.querySelectorAll('[data-disc-size]')];
  if (discs.length) {
    const totals = document.querySelectorAll('[data-total]');
    function size(bytes) {
      const i = Math.min(4, Math.floor(Math.log10(Math.max(1, bytes)) / 3));
      return Number((bytes / 1000 ** i).toFixed(2)) + ' ' + ['B', 'kB', 'MB', 'GB', 'TB'][i];
    }
    totals.forEach((el) => (el.textContent = 'Measuring…'));
    fetch('/api/ps5/ps3/sizes')
      .then((res) => res.json())
      .catch(() => ({}))
      .then((data) => {
        let extra = 0,
          incomplete = false;
        for (const disc of discs) {
          const bytes = data[disc.dataset.discSize];
          if (!Number.isFinite(bytes)) {
            disc.textContent = 'Size unavailable';
            incomplete = true;
            continue;
          }
          disc.textContent = size(bytes+Number(disc.closest('.pkg-row').dataset.bytes));
          extra += bytes;
        }
        totals.forEach(
          (el) =>
            (el.textContent = size(Number(el.dataset.total) + extra) + (incomplete ? ' (partial)' : '')),
        );
      });
  }
  byId('showQueue').onclick = () => byId('queueToggle').click();
  apply();
})();
