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
  const selected = new Set();
  const visible = () => [...$('onItems').querySelectorAll('input[type=checkbox]')];
  function selection() {
    const boxes = visible(),
      checked = boxes.filter((b) => b.checked).length;
    $('selectionBar').hidden = !boxes.length && !selected.size;
    $('selectionCount').textContent =
      selected.size +
      ' selected' +
      (selected.size > checked ? ' · ' + (selected.size - checked) + ' hidden by search' : '');
    $('selectVisible').checked = !!boxes.length && checked === boxes.length;
    $('selectVisible').indeterminate = checked > 0 && checked < boxes.length;
    $('selectVisible').disabled = !boxes.length || deleting;
    $('clearSelection').disabled = $('deleteSelected').disabled = !selected.size || deleting;
  }
  $('selectVisible').onchange = (e) => {
    for (const box of visible()) {
      box.checked = e.target.checked;
      if (box.checked) selected.add(box.value);
      else selected.delete(box.value);
    }
    selection();
  };
  $('clearSelection').onclick = () => {
    selected.clear();
    for (const box of visible()) box.checked = false;
    selection();
  };
  $('deleteSelected').onclick = () => remove(rows.filter((row) => selected.has(row.token)));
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
      if (row.token) {
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.value = row.token;
        box.checked = selected.has(row.token);
        box.setAttribute('aria-label', 'Select ' + row.name);
        box.onchange = () => {
          if (box.checked) selected.add(row.token);
          else selected.delete(row.token);
          selection();
        };
        item.append(box);
      }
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
          remove([row]);
        };
        item.append(button);
      }
      list.append(item);
    }
    selection();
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
    if (deleting || $('confirmDelete').open) return;
    const id = ++generation;
    $('checkGames').disabled = true;
    $('installState').textContent = 'Checking PS5…';
    $('scanStatus').textContent = 'Checking PS5…';
    $('onItems').replaceChildren();
    selected.clear();
    selection();
    $('rescan').disabled = $('onSearch').disabled = true;
    try {
      const data = await request(endpoint);
      if (id !== generation) return;
      currentAddr = data.addr;
      lastRead = Date.now();
      warnings = data.warnings || [];
      rows = data.entries || data.games || data.roms;
      $('scanPath').textContent = data.folder || data.remoteRoot || destination?.defaultValue || '';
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
  document.querySelector('[data-view="installed"]').addEventListener('click', () => {
    if (!selected.size) load();
  });
  let deleting = false,
    lastRead = 0;
  function badges(entries) {
    const map = new Map(entries.map((row) => [key === 'ps3' ? row.type + row.id : row.id, row]));
    // Alternate roots can contain the same ROM. Only infer matches unique on both sides.
    const roms = new Map(),
      local = new Set();
    const romKey = (name, size) => JSON.stringify([name.split('/').pop().toLowerCase(), Number(size)]);
    for (const entry of entries) {
      if (entry.type !== 'ROM' || !Number(entry.size)) continue;
      const id = romKey(entry.name, entry.size);
      roms.set(id, roms.has(id) ? null : entry);
    }
    if (roms.size)
      for (const row of document.querySelectorAll('.pkg-row')) {
        const id = romKey(row.dataset.installedKey, row.dataset.bytes);
        if (local.has(id)) roms.delete(id);
        local.add(id);
      }
    const installedRows = new Set();
    const baseFolders = new Set();
    for (const el of document.querySelectorAll('.installedTag')) el.remove();
    function tag(el, text) {
      const label = node('span', text);
      label.className = 'installedTag';
      el.append(label);
    }
    for (const row of document.querySelectorAll('.pkg-row')) {
      const prefix = key === 'ps3' ? (row.querySelector('[data-disc-size]') ? 'disc' : 'PS5SX3') : '';
      const hit =
        map.get(prefix + row.dataset.installedKey) ||
        (roms.size && roms.get(romKey(row.dataset.installedKey, row.dataset.bytes)));
      if (!hit) continue;
      if (hit.type === 'ROM' && Number(hit.size) !== Number(row.dataset.bytes)) continue;
      if (key === 'ps3' && (row.querySelector('[data-disc-size]') !== null) !== (hit.type === 'disc'))
        continue;
      installedRows.add(row);
      // A standalone PS4 release can include a version suffix in its filename.
      const isExtra =
        ['ps4', 'ps5'].includes(key) &&
        (row.classList.contains('addonSource') ||
          /(?:^|[ _.-])(update|patch|dlc)/i.test(row.dataset.relative) ||
          (key === 'ps5' && /(?:^|[ _.-])v\d/i.test(row.dataset.relative)));
      if (!isExtra) baseFolders.add(row.closest('.pkg-folder'));
      tag(row.querySelector('.pkg-platform-row'), isExtra ? 'Base installed' : 'Installed');
      const cover = row.querySelector('.cover-button')?.dataset.image;
      if (cover && !hit.cover && !isExtra) hit.cover = cover;
    }
    // Count the entire folder, even when search hides some rows.
    for (const folder of document.querySelectorAll('.pkg-folder')) {
      const header = folder.querySelector('.folder-count');
      const rows = [...folder.querySelectorAll('.pkg-row')];
      const count = rows.filter((row) => installedRows.has(row)).length;
      if (key === 'retro') {
        const total = header.querySelector('.romCount');
        const partial = count > 0 && count < rows.length;
        if (total) {
          total.textContent = rows.length + (rows.length === 1 ? ' game' : ' games');
          total.hidden = partial;
        }
        if (partial) {
          tag(header, count + ' of ' + rows.length + ' installed');
          continue;
        }
      }
      if (baseFolders.has(folder)) tag(header, 'Installed');
      else if (count && key === 'ps4') tag(header, 'Base installed');
    }
  }
  async function remove(items) {
    if (deleting || !items.length) return;
    const dialog = $('confirmDelete'),
      multi = items.length > 1;
    dialog.querySelector('h2').textContent = multi
      ? 'Delete ' + items.length + ' games from PS5?'
      : 'Delete game from PS5?';
    dialog.querySelector('[value=delete]').textContent = multi
      ? 'Delete ' + items.length + ' games'
      : 'Delete game';
    $('deleteName').textContent = 'PS5 · ' + currentAddr;
    $('deletePath').replaceChildren();
    for (const row of items) $('deletePath').append(node('strong', row.name), node('small', row.path));
    $('deleteEffect').textContent =
      key === 'ps3'
        ? 'Close PS5SX3 first. Selected game folders include installed updates and DLC. Separate saves, licences and source packages stay on the PS5. Pending packages may install again.'
        : items[0].type === 'ROM'
          ? 'Only the listed ROM files will be removed.'
          : 'Selected titles and their associated game content will be uninstalled.';
    dialog.returnValue = 'cancel';
    dialog.showModal();
    await new Promise((resolve) => dialog.addEventListener('close', resolve, { once: true }));
    if (dialog.returnValue !== 'delete') return;
    deleting = true;
    errorNote.textContent = '';
    $('onItems').inert = $('onSearch').disabled = $('rescan').disabled = $('checkGames').disabled = true;
    selection();
    let done = 0;
    try {
      for (const row of items) {
        $('scanStatus').textContent =
          'Deleting ' + (done + 1) + ' of ' + items.length + ' · ' + row.name;
        const data = await request(url + '/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confirm: true, token: row.token }),
        });
        done++;
        window.logActivity(data.message, 'success');
      }
    } catch (error) {
      errorNote.textContent =
        'Stopped at ' +
        items[done]?.name +
        '. ' +
        done +
        ' of ' +
        items.length +
        ' deletions confirmed. ' +
        error.message;
      window.logActivity(errorNote.textContent, 'error');
    } finally {
      deleting = false;
      $('onItems').inert = false;
      await load();
      if (done === items.length && multi)
        window.logActivity('Deleted ' + done + ' games from PS5.', 'success');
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
    if (!selected.size && Date.now() - lastRead > 60000 && !$('rescan').disabled) load();
  });
  load();

  const fields = $('scanFields');
  let saved = JSON.parse(fields.dataset.current);
  const defaults = JSON.parse(fields.dataset.default);
  const values = () =>
    Array.from(fields.children, (row) =>
      Object.fromEntries(
        Array.from(row.querySelectorAll('input,textarea'), (el) => [el.name, el.value.trim()]),
      ),
    );
  function showPaths(paths) {
    fields.replaceChildren();
    for (const entry of paths) {
      const row = node('div', '');
      function field(name, title, placeholder, max) {
        const label = node('label', title);
        const input = document.createElement(name === 'extensions' ? 'textarea' : 'input');
        input.className = 'form-control';
        input.name = name;
        input.value = Array.isArray(entry[name]) ? entry[name].join(',') : entry[name];
        input.required = true;
        input.maxLength = max;
        input.placeholder = placeholder;
        input.spellcheck = false;
        input.autocomplete = 'off';
        if (name === 'extensions')
          input.rows = Math.min(5, Math.max(1, Math.ceil(input.value.length / 32)));
        label.append(input);
        row.append(label);
      }
      field('system', 'System name', key === 'retro' ? 'PlayStation 1' : defaults[0].system, 64);
      field('path', 'PS5 path', key === 'retro' ? destination.value + '/psx' : defaults[0].path, 240);
      field(
        'extensions',
        'Extensions',
        key === 'retro' ? '.chd,.iso,.cue' : defaults[0].extensions.join(','),
        4608,
      );
      const remove = node('button', '×');
      remove.type = 'button';
      remove.className = 'btn secondary';
      remove.disabled = paths.length === 1;
      remove.setAttribute('aria-label', 'Remove scan path ' + (fields.childElementCount + 1));
      remove.onclick = () => {
        row.remove();
        showPaths(values());
        $('pathStatus').textContent = 'Save to apply changes.';
      };
      row.append(remove);
      fields.append(row);
    }
    $('addPath').disabled = paths.length >= 64;
  }
  showPaths(saved);
  $('addPath').onclick = () => {
    const entries = values();
    const psx =
      key === 'retro' &&
      destination.value &&
      !entries.some((row) => row.path === destination.value + '/psx');
    entries.push(
      psx
        ? { system: 'PlayStation 1', path: destination.value + '/psx', extensions: '.chd,.iso,.cue' }
        : {
            system: key === 'retro' ? '' : defaults[0].system,
            path: '',
            extensions: key === 'retro' ? '' : defaults[0].extensions,
          },
    );
    showPaths(entries);
    fields.lastElementChild.querySelector('input').select();
    $('pathStatus').textContent = 'Save to apply changes.';
  };
  $('resetPath').onclick = () => {
    showPaths(defaults);
    if (destination) destination.value = destination.dataset.default;
    $('pathStatus').textContent = 'Save to apply the defaults.';
  };
  form.oninput = () => {
    $('pathStatus').textContent = 'Save to apply changes.';
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const rules = values(),
      previous = destination ? destination.defaultValue : saved.map((row) => row.path);
    const controls = Array.from(form.elements).filter((el) => !el.disabled);
    controls.forEach((el) => (el.disabled = true));
    try {
      const data = await request(url + '/path', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder: destination?.value, previous, previousRules: saved, rules }),
      });
      saved = data.rules;
      showPaths(saved);
      const changed = destination && destination.defaultValue !== data.folder;
      if (destination) destination.value = destination.defaultValue = data.folder;
      $('savedPath').textContent = destination ? data.folder : data.folder.join(' · ');
      $('pathStatus').textContent = 'Paths saved.';
      if (changed) {
        location.hash = 'settings';
        location.reload();
        return;
      }
      load();
    } catch (error) {
      $('pathStatus').textContent = error.message;
    } finally {
      controls.forEach((el) => (el.disabled = false));
    }
  };
})();
