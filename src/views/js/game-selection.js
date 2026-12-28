window.gameSelection = function (folders, groups) {
  if (!folders.length) return;
  const $ = (id) => document.getElementById(id);
  function node(tag, text, cls) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  const platform = $('pathForm').dataset.platform;
  const native = ['ps4', 'ps5'].includes(platform),
    ps3 = platform === 'ps3';
  const verb = native ? 'Install' : 'Transfer';
  const bar = node('div', '', 'pickBar');
  bar.innerHTML =
    '<label><input type="checkbox"> Select visible</label><span role="status"></span><button type="button" class="btn secondary">Clear selection</button><button type="button" class="btn green"></button>';
  document.querySelector('.shelf').append(bar);
  const all = bar.querySelector('input'),
    count = bar.querySelector('span'),
    clear = bar.querySelector('.secondary'),
    send = bar.querySelector('.green');
  send.textContent = verb + ' selected';
  const grouped = new Map(groups.map((g) => [g.item, g])),
    owners = new Map(),
    selected = new Set(),
    games = [],
    headers = [];
  const file = (item) => item.row.querySelector('input[name=filepath]').value;
  const title = (item) =>
    item.row.querySelector('.pkg-title').getAttribute('title') ||
    item.row.querySelector('.pkg-title').textContent.trim();
  const rank = (p) => (p.update || /\b(upd|patch|update)\b/i.test(p.stem) ? 0 : 1);
  function box(label, cls) {
    const b = node('input', '', cls);
    b.type = 'checkbox';
    b.setAttribute('aria-label', 'Select ' + label);
    return b;
  }
  for (const folder of folders)
    for (const item of folder.rows) {
      if (item.row.classList.contains('addonSource')) continue;
      const group = grouped.get(item);
      const extras = (group?.children || [])
        .map((c) => c.pkg)
        .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { numeric: true }))
        .map((p) => p.item);
      const name = title(item),
        checkbox = box(name, 'pickGame');
      const game = { item, name, extras, checkbox, parts: [item, ...extras] };
      games.push(game);
      for (const part of game.parts) owners.set(part, game);
      item.row.querySelector('.pkg-info').prepend(checkbox);
      checkbox.onchange = () => toggle([game], checkbox.checked);
    }
  const matches = (g) => g.parts.some((p) => !p.row.hidden);
  for (const f of folders) {
    const members = [...new Set(f.rows.map((item) => owners.get(item)).filter(Boolean))];
    if (!members.length) continue;
    const header = f.node.querySelector('.accordion-header');
    const checkbox = box(f.name, 'pickFolder');
    header.prepend(checkbox);
    checkbox.onchange = () => toggle(members.filter(matches), checkbox.checked);
    headers.push({ checkbox, members });
    if (members.length === 1) {
      const g = members[0];
      g.item.row.classList.add('singlePick');
      const bundle =
        ps3 && (g.item.row.dataset.parts?.includes('|') || g.item.row.querySelector('.ps3Extras'));
      if ((bundle || g.extras.length) && g.item.row.closest('.pkg-folder') === f.node) {
        const button = node('button', verb + ' all', 'btn secondary pickAll');
        button.type = 'button';
        button.onclick = () =>
          bundle ? g.item.row.querySelector('.install-form').requestSubmit() : review([g]);
        header.append(button);
      }
    }
  }
  function toggle(items, state) {
    for (const game of items) state ? selected.add(game) : selected.delete(game);
    refresh();
  }
  function mark(input, items) {
    const n = items.filter((g) => selected.has(g)).length;
    input.disabled = !items.length;
    input.indeterminate = n > 0 && n < items.length;
    input.checked = n > 0 && n === items.length;
  }
  function refresh() {
    const shown = games.filter(matches);
    mark(all, shown);
    for (const { checkbox, members } of headers) mark(checkbox, members.filter(matches));
    for (const game of games) game.checkbox.checked = selected.has(game);
    const hidden = [...selected].filter((g) => !matches(g)).length;
    count.textContent =
      selected.size + ' selected' + (hidden ? ' · ' + hidden + ' hidden by search' : '');
    send.disabled = clear.disabled = !selected.size;
  }
  all.onchange = () => toggle(games.filter(matches), all.checked);
  clear.onclick = () => toggle([...selected], false);
  send.onclick = () => review([...selected]);
  async function review(items) {
    if (!items.length || document.querySelector('dialog[open]')) return;
    const host = $('currentps4ipadrdiv').textContent.trim();
    const dialog = node('dialog', '', 'gameReview');
    dialog.innerHTML =
      '<form><h2></h2><p></p><label hidden>Include <select><option value="all">Base games, updates and DLC</option><option value="base">Base games only</option><option value="extras">Updates and DLC only</option></select></label><div class="pickList"></div><p role="status"></p><footer><button type="button" class="btn secondary">Cancel</button><button type="submit" class="btn green">Queue</button></footer></form>';
    const form = dialog.firstChild,
      scope = form.querySelector('select'),
      list = form.querySelector('.pickList'),
      error = form.querySelector('[role=status]'),
      submit = form.querySelector('[type=submit]'),
      cancel = form.querySelector('[type=button]');
    const target = $('destination')?.defaultValue;
    form.querySelector('h2').textContent = verb + ' on PS5 · ' + host;
    form.querySelector('p').textContent = native
      ? 'Base games are queued first, then updates and DLC. Review all files, including those hidden by search.'
      : 'Transfer to ' +
        target +
        '. Existing files may be replaced.' +
        (ps3 ? ' Open PS5SX3 after transfers finish to import pending packages and licences.' : '');
    scope.parentElement.hidden = !items.some((g) => g.extras.length);
    document.body.append(dialog);
    dialog.onclose = () => dialog.remove();
    cancel.onclick = () => dialog.close();
    submit.disabled = true;
    dialog.showModal();
    const selection = { platform, host, target };
    const choices = [];
    function draw() {
      list.replaceChildren();
      const files = [];
      for (const game of items) {
        const parts =
          scope.value === 'base' ? [game.item] : scope.value === 'extras' ? game.extras : game.parts;
        if (!parts.length) continue;
        const block = node('section', '');
        block.append(node('strong', game.name));
        if (game.extras.length) for (const part of parts) block.append(node('small', title(part)));
        else block.append(node('small', game.item.row.dataset.relative));
        list.append(block);
        files.push(...parts.map(file));
      }
      selection.files = [...new Set(files)];
      submit.disabled = !files.length;
      submit.textContent =
        'Queue ' + selection.files.length + (selection.files.length === 1 ? ' file' : ' files');
    }
    if (!ps3) {
      scope.onchange = draw;
      draw();
    } else {
      try {
        list.textContent = 'Checking package order…';
        const response = await fetch('/api/ps5/ps3/library', { cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw Error(data.message || 'Library unavailable.');
        list.replaceChildren();
        for (const item of items) {
          const id = item.item.row.querySelector('form').dataset.ps3;
          const game = data.games.find((g) => g.id === id);
          if (!game || game.warning)
            throw Error(item.name + ' · ' + (game?.warning || 'Refresh this library.'));
          const block = node('section', '');
          block.append(node('strong', game.bundleTitle || game.relative));
          for (const part of game.parts || []) block.append(node('small', part.name));
          const licence = node('select', '');
          if (game.type === 'PKG') {
            const label = node('label', 'RAP licence');
            licence.add(new Option('No RAP file', ''));
            for (const rap of data.licences)
              licence.add(new Option(rap.relative, rap.id, false, game.match === rap.id));
            label.append(licence);
            block.append(label);
          }
          choices.push({ id, licence, parts: game.parts?.map((p) => p.id) });
          list.append(block);
        }
        submit.textContent = 'Queue ' + items.length + (items.length === 1 ? ' game' : ' games');
        submit.disabled = false;
      } catch (e) {
        error.textContent = e.message;
        return;
      }
    }
    let busy = false;
    dialog.oncancel = (e) => {
      if (busy) e.preventDefault();
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (busy || submit.disabled) return;
      if (ps3) selection.games = choices.map((c) => ({ ...c, licence: c.licence.value }));
      busy = true;
      for (const control of form.elements) control.disabled = true;
      try {
        const result = await window.queueGames(selection);
        const message =
          result.queued +
          ' queued' +
          (result.skipped ? ' · ' + result.skipped + ' already active or duplicate' : '');
        toggle(scope.value === 'extras' ? items.filter((game) => game.extras.length) : items, false);
        dialog.close();
        window.logActivity(message, 'success');
      } catch (e) {
        busy = false;
        error.textContent = e.message + ' Check the queue before retrying.';
        for (const control of form.elements) control.disabled = false;
      }
    };
  }
  return { refresh };
};
