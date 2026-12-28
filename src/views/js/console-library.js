(() => {
  const $ = (id) => document.getElementById(id);
  const form = $('pathForm'),
    key = form.dataset.platform,
    destination = $('destination');
  const url = '/api/library/' + key;
  const endpoint = url + '/installed';
  let warnings = [];
  let rows = [],
    generation = 0;
  const covers = new Map();
  if (key === 'ps3')
    for (const row of document.querySelectorAll('.pkg-row')) {
      for (const name of (row.dataset.parts || '').split('|').filter(Boolean))
        covers.set(name.toLowerCase(), row.querySelector('.cover-button').dataset.image);
      covers.set(
        row.dataset.relative.split('/').pop().toLowerCase(),
        row.querySelector('.cover-button').dataset.image,
      );
    }
  function node(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }
  function render() {
    const query = $('onSearch').value.toLowerCase().trim();
    const list = $('onItems');
    list.replaceChildren();
    let last = '',
      count = 0;
    for (const row of rows) {
      if (![row.name, row.path, row.system, row.type].join(' ').toLowerCase().includes(query)) continue;
      count++;
      if (row.system && last !== row.system) {
        last = row.system;
        list.append(node('h3', last));
      }
      const item = document.createElement('article');
      const cover = row.cover || covers.get(row.name.toLowerCase());
      const icon = node('i', '');
      icon.className = 'fa-solid fa-gamepad';
      if (cover) {
        const img = new Image();
        img.loading = 'lazy';
        img.alt = '';
        img.onerror = () => img.replaceWith(icon);
        img.src = cover;
        item.append(img);
      } else item.append(icon);
      const title = node('strong', row.name);
      title.append(node('small', row.relative || row.path || row.type));
      item.append(title, node('span', row.sizeLabel || row.size || ''));
      if (row.token) {
        const button = node('button', 'Delete game');
        button.type = 'button';
        button.className = 'btn removeGame';
        button.onclick = () => {
          errorNote.textContent = '';
          remove(row);
        };
        item.append(button);
      }
      list.append(item);
    }
    $('scanStatus').textContent = rows.length
      ? count + ' of ' + rows.length + ' entries'
      : 'No matching entries.';
    if (warnings.length) $('scanStatus').textContent += ' · Could not scan ' + warnings.join(' · ');
  }
  async function request(route, options) {
    const response = await fetch(route, { cache: 'no-store', ...options });
    const data = await response.json();
    if (!response.ok || data.ok === false) throw Error(data.message || data.error || 'PS5 unavailable.');
    return data;
  }
  async function load() {
    if (deleting) return;
    const id = ++generation;
    $('checkGames').disabled = true;
    $('installState').textContent = 'Checking PS5…';
    $('scanStatus').textContent = 'Checking PS5…';
    $('onItems').replaceChildren();
    $('rescan').disabled = $('onSearch').disabled = true;
    try {
      const data = await request(endpoint);
      if (id !== generation) return;
      currentAddr = data.addr;
      lastRead = Date.now();
      warnings = data.warnings || [];
      rows = data.entries || data.games || data.roms;
      $('scanPath').textContent = data.folder || data.remoteRoot || destination.defaultValue;
      badges(rows);
      $('installState').textContent =
        rows.length + ' on PS5' + (warnings.length ? ' · Partial scan, see On PS5' : '');
      render();
      $('onSearch').disabled = false;
    } catch (error) {
      if (id === generation) {
        badges([]);
        $('installState').textContent = 'PS5 status unavailable';
      }
      if (id === generation)
        $('scanStatus').textContent = 'Could not read the PS5 folder. ' + error.message;
    } finally {
      if (id === generation) $('checkGames').disabled = $('rescan').disabled = false;
    }
  }
  $('onSearch').oninput = render;
  $('rescan').onclick = load;
  document.querySelector('[data-view="installed"]').addEventListener('click', load);
  let deleting = false,
    lastRead = 0;
  function badges(entries) {
    const map = new Map(entries.map((row) => [key === 'ps3' ? row.type + row.id : row.id, row]));
    for (const el of document.querySelectorAll('.installedTag')) el.remove();
    function tag(el, text) {
      const label = node('span', text);
      label.className = 'installedTag';
      el.append(label);
    }
    for (const row of document.querySelectorAll('.pkg-row')) {
      const prefix = key === 'ps3' ? (row.querySelector('[data-disc-size]') ? 'disc' : 'PS5SX3') : '';
      const hit = map.get(prefix + row.dataset.installedKey);
      if (!hit) continue;
      if (hit.type === 'ROM' && Number(hit.size) !== Number(row.dataset.bytes)) continue;
      if (key === 'ps3' && (row.querySelector('[data-disc-size]') !== null) !== (hit.type === 'disc'))
        continue;
      const isExtra =
        ['ps4', 'ps5'].includes(key) &&
        (row.classList.contains('addonSource') ||
          /(?:^|[ _.-])(update|patch|dlc|v\d)/i.test(row.dataset.relative));
      tag(row.querySelector('.pkg-platform-row'), isExtra ? 'Base installed' : 'Installed');
      const header = row.closest('.pkg-folder').querySelector('.folder-count');
      if (!header.querySelector('.installedTag') && !isExtra) tag(header, 'Installed');
      const cover = row.querySelector('.cover-button')?.dataset.image;
      if (cover && !hit.cover && !isExtra) hit.cover = cover;
    }
  }
  async function remove(row) {
    if (deleting) return;
    const dialog = $('confirmDelete');
    $('deleteName').textContent = row.name;
    $('deletePath').textContent = row.path + ' · ' + currentAddr;
    $('deleteEffect').textContent =
      key === 'ps3'
        ? 'Close PS5SX3 first. This removes this game folder, including its installed updates and DLC. Separate saves, licences and source packages stay on the PS5. Pending packages may install again.'
        : row.type === 'ROM'
          ? 'This removes only the listed ROM file.'
          : 'This uninstalls the selected title and its associated game content from the PS5.';
    dialog.returnValue = 'cancel';
    dialog.showModal();
    await new Promise((resolve) => dialog.addEventListener('close', resolve, { once: true }));
    if (dialog.returnValue !== 'delete') return;
    deleting = true;
    $('scanStatus').textContent = 'Deleting ' + row.name + '…';
    try {
      const data = await request(url + '/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true, token: row.token }),
      });
      window.logActivity(data.message, 'success');
    } catch (error) {
      window.logActivity(error.message, 'error');
      $('deleteError').textContent = error.message;
    } finally {
      deleting = false;
      await load();
    }
  }
  let currentAddr = '';
  const errorNote = node('p', '');
  errorNote.id = 'deleteError';
  errorNote.setAttribute('role', 'alert');
  $('scanStatus').after(errorNote);
  $('checkGames').onclick = load;
  window.addEventListener('inventoryChanged', load);
  window.addEventListener('focus', () => {
    if (Date.now() - lastRead > 60000 && !$('rescan').disabled) load();
  });
  load();

  const fields = $('scanFields');
  let saved = fields ? JSON.parse(fields.dataset.current) : destination.defaultValue;
  function showPaths(paths) {
    fields.replaceChildren();
    for (const folder of paths) {
      const row = node('div', ''),
        input = document.createElement('input'),
        remove = node('button', '×');
      input.className = 'form-control';
      input.value = folder;
      input.required = true;
      input.maxLength = 240;
      input.setAttribute('aria-label', 'Scan path ' + (fields.childElementCount + 1));
      input.placeholder = '/mnt/ext1/user/app';
      remove.type = 'button';
      remove.className = 'btn secondary';
      remove.disabled = paths.length === 1;
      remove.setAttribute('aria-label', 'Remove path ' + (fields.childElementCount + 1));
      remove.onclick = () => {
        row.remove();
        showPaths(values());
        $('pathStatus').textContent = 'Save to apply changes.';
      };
      row.append(input, remove);
      fields.append(row);
    }
    $('addPath').disabled = paths.length >= 16;
  }
  const values = () =>
    fields ? Array.from(fields.querySelectorAll('input'), (i) => i.value) : destination.value;
  if (fields) {
    showPaths(saved);
    $('addPath').onclick = () => {
      showPaths([...values(), '']);
      fields.lastElementChild.firstChild.focus();
      $('pathStatus').textContent = '';
    };
  }
  $('resetPath').onclick = () => {
    if (fields) showPaths(JSON.parse(fields.dataset.default));
    else destination.value = destination.dataset.default;
    $('pathStatus').textContent = 'Save to apply the default.';
  };
  form.oninput = () => ($('pathStatus').textContent = '');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const folder = values();
    const controls = Array.from(form.elements).filter((el) => !el.disabled);
    controls.forEach((el) => (el.disabled = true));
    try {
      const data = await request(url + '/path', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder, previous: saved }),
      });
      saved = data.folder;
      if (fields) showPaths(saved);
      else destination.value = destination.defaultValue = saved;
      $('savedPath').textContent = $('scanPath').textContent = fields ? saved.join(' · ') : saved;
      $('pathStatus').textContent = fields ? 'Paths saved.' : 'Folder saved.';
      load();
    } catch (error) {
      $('pathStatus').textContent = error.message;
    } finally {
      controls.forEach((el) => (el.disabled = false));
    }
  };
})();
