(() => {
  const byId = (id) => document.getElementById(id);
  const search = byId('pkgSearch'),
    sort = byId('sort'),
    expand = byId('expandAll');
  const chips = [...document.querySelectorAll('[data-filter]')];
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
  function updateExpand() {
    const list = visible();
    expand.hidden = !list.length;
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
  // A single click isolates a platform. Additional clicks build a selection.
  const selected = new Set();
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
          (!selected.size || selected.has(r.platform)) && words.every((w) => r.text.includes(w));
        if (r.row.hidden === match) r.row.hidden = !match;
        if (match) matches++;
      }
      if (f.node.hidden === Boolean(matches)) f.node.hidden = !matches;
      count += matches;
      if (query) open(f, !!matches);
      else if (beforeSearch) open(f, beforeSearch.has(f));
    }
    if (!query) beforeSearch = null;
    chips.forEach((b) =>
      b.setAttribute(
        'aria-pressed',
        String(selected.size ? selected.has(b.dataset.filter) : b.dataset.filter === 'all'),
      ),
    );
    const n = visible().length;
    byId('resultCount').textContent =
      count + (count === 1 ? ' file in ' : ' files in ') + n + (n === 1 ? ' folder' : ' folders');
    byId('nothing').hidden = !!count || !folders.length;
    byId('reset').hidden = !query && !selected.size;
    updateExpand();
  };
  const top = () => {
    const y = byId('libraryStart').getBoundingClientRect().top + window.scrollY;
    if (window.scrollY > y) window.scrollTo({ top: y, behavior: 'instant' });
  };
  chips.forEach(
    (b) =>
      (b.onclick = () => {
        const p = b.dataset.filter;
        if (p === 'all') selected.clear();
        else if (selected.has(p)) selected.delete(p);
        else selected.add(p);
        if (selected.size === chips.length - 1) selected.clear();
        top();
        apply();
      }),
  );
  byId('reset').onclick = () => {
    selected.clear();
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
  byId('showQueue').onclick = () => byId('queueToggle').click();
  apply();
})();
