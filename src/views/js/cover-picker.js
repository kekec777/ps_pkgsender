(() => {
  const el = (id) => document.getElementById(id);
  const api = '/api/covers/';
  const type = window.PKGSENDER_CONSOLE.type;
  const dialog = el('coverPicker'),
    results = el('coverResults'),
    status = el('pickerStatus');
  const save = el('savePick'),
    reset = el('resetPick'),
    term = el('coverTerm');
  let current,
    selection,
    requestId = 0,
    objectUrl,
    saving = false;
  async function send(path, body) {
    const file = body instanceof File;
    const response = await fetch(
      api + path,
      body
        ? {
            method: 'POST',
            headers: { 'Content-Type': file ? body.type : 'application/json' },
            body: file ? body : JSON.stringify(body),
          }
        : { cache: 'no-store' },
    );
    const data = await response.json().catch(() => ({ message: 'Unable to read server response.' }));
    if (!response.ok) throw Error(data.message || 'Request failed.');
    return data;
  }
  function clear() {
    ++requestId;
    selection = null;
    save.disabled = true;
    results.replaceChildren();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
  function add(item) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'coverChoice';
    card.setAttribute('aria-pressed', 'false');
    const img = new Image();
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.loading = 'lazy';
    img.onerror = () => {
      if (!card.isConnected) return;
      if (selection === item) {
        selection = null;
        save.disabled = true;
      }
      card.remove();
      if (!results.children.length)
        status.textContent = 'No usable images. Try a different title or choose a file.';
    };
    img.src = item.url;
    const title = document.createElement('strong'),
      source = document.createElement('small');
    title.textContent = item.title;
    source.textContent = item.source;
    card.append(img, title, source);
    card.onclick = () => {
      for (const other of results.children) other.setAttribute('aria-pressed', 'false');
      card.setAttribute('aria-pressed', 'true');
      selection = item;
      save.disabled = false;
      status.textContent = 'Selected ' + item.title + ' · ' + item.source;
    };
    results.append(card);
    return card;
  }
  function params() {
    return new URLSearchParams({
      console: type,
      game: current.dataset.game,
      folder: el('alsoFolder').checked ? '1' : '0',
    });
  }
  async function search() {
    if (!term.value.trim() || saving) return;
    clear();
    const ticket = requestId;
    status.textContent = 'Looking for artwork…';
    try {
      const data = await send('search?' + params() + '&q=' + encodeURIComponent(term.value.trim()));
      if (ticket !== requestId) return;
      status.textContent = data.results.length
        ? 'Select an image, then save your choice.'
        : 'No results. Try a shorter title or choose a file.';
      data.results.forEach(add);
    } catch (error) {
      if (ticket === requestId) status.textContent = error.message;
    }
  }
  document.addEventListener('click', (event) => {
    const button = event.target.closest('.editCover');
    if (!button) return;
    current = button;
    term.value = button.dataset.query.slice(0, 160);
    el('pickerGame').textContent = button.closest('.pkg-row').querySelector('.pkg-title').textContent;
    el('alsoFolder').checked = button.dataset.first === 'true';
    const hasFolder = button.closest('.pkg-folder').dataset.folderPicked === 'true';
    const showReset = () => {
      reset.hidden = button.dataset.picked !== 'true' && !(hasFolder && el('alsoFolder').checked);
    };
    el('alsoFolder').onchange = showReset;
    showReset();
    dialog.showModal();
    term.focus({ preventScroll: true });
    term.select();
    search();
  });
  el('coverSearch').onsubmit = (e) => {
    e.preventDefault();
    search();
  };
  el('pickerClose').onclick = () => dialog.close();
  dialog.oncancel = (e) => {
    if (saving) e.preventDefault();
  };
  dialog.onclose = clear;
  el('chooseFile').onclick = () => el('coverFile').click();
  el('coverFile').onchange = (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    clear();
    if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      status.textContent = 'Choose a JPEG, PNG or WebP up to 10 MB.';
      return;
    }
    objectUrl = URL.createObjectURL(file);
    add({ url: objectUrl, title: file.name, source: 'Local image', file }).click();
  };
  async function commit(restore) {
    if (saving || (!restore && !selection)) return;
    if (restore && !confirm('Remove the saved override and show the original artwork?')) return;
    ++requestId;
    const folder = el('alsoFolder').checked;
    saving = true;
    const controls = [...dialog.querySelectorAll('button,input')].filter((c) => !c.disabled);
    controls.forEach((c) => (c.disabled = true));
    status.textContent = 'Saving…';
    try {
      const data = await send(
        'pick?' + params(),
        restore ? { reset: true } : selection.file || { token: selection.token },
      );
      if (restore) {
        window.logActivity('Original cover restored for ' + el('pickerGame').textContent, 'success');
        location.reload();
        return;
      }
      const cover = current.closest('.pkg-row').querySelector('.cover-button');
      const img = cover.querySelector('img') || new Image();
      img.src = data.url;
      img.alt = 'Selected cover';
      if (!img.isConnected) cover.prepend(img);
      cover.dataset.image = data.url;
      cover.classList.remove('no-cover');
      current.dataset.picked = 'true';
      if (folder) {
        const group = current.closest('.pkg-folder');
        group.dataset.folderPicked = 'true';
        const thumbnail = group.querySelector('.folder-cover');
        thumbnail.onerror = null;
        thumbnail.classList.remove('missingCover');
        thumbnail.src = thumbnail.dataset.image = data.url;
      }
      window.logActivity('Cover saved for ' + el('pickerGame').textContent, 'success');
      dialog.close();
    } catch (error) {
      window.logActivity(error.message, 'error');
      status.textContent = error.message + ' Try another image or use a file.';
    } finally {
      saving = false;
      controls.forEach((c) => (c.disabled = false));
    }
  }
  save.onclick = () => commit(false);
  reset.onclick = () => commit(true);
  const repair = el('repairCovers'),
    stop = el('stopRepair'),
    reload = el('reloadCovers');
  const summary = el('repairSummary'),
    panel = el('repairPanel'),
    progress = el('repairProgress');
  const platform = el('coverPlatformFilter');
  let timer;
  function show(state) {
    clearTimeout(timer);
    if (!state.running && state.total === undefined) return;
    panel.hidden = false;
    const label = state.running
      ? state.stop
        ? 'Stopping'
        : 'Repairing'
      : state.stop
        ? 'Stopped'
        : 'Finished';
    summary.textContent = state.error || label + ' · ' + state.done + ' / ' + state.total + ' games';
    progress.max = state.total || 1;
    progress.value = state.done;
    el('repairDetail').textContent = [
      state.updated + ' updated',
      state.protected + ' protected',
      state.unmatched + ' unmatched',
      state.failed + ' failed',
      state.current,
    ]
      .filter(Boolean)
      .join(' · ');
    repair.disabled = state.running;
    stop.hidden = !state.running;
    stop.disabled = state.stop;
    reload.hidden = state.running || !state.updated;
    const review = el('reviewList');
    review.hidden = !state.review.length;
    review.querySelector('ul').replaceChildren(
      ...state.review.map((name) => {
        const li = document.createElement('li');
        li.textContent = name;
        return li;
      }),
    );
    if (state.running) timer = setTimeout(() => poll(false), 1400);
  }
  async function poll(initial) {
    try {
      const state = await send('repair');
      if (!initial || state.running) show(state);
    } catch {
      if (!initial) {
        summary.textContent = 'Status unavailable. Retrying…';
        timer = setTimeout(() => poll(false), 4000);
      }
    }
  }
  repair.onclick = async () => {
    const label = platform?.selectedOptions[0].textContent || 'PS4';
    if (
      !confirm(
        'Recheck ' +
          label +
          ' games in the ' +
          type.toUpperCase() +
          ' library? This includes filtered-out games. Titles are sent to artwork providers. Manual choices and originals are kept.',
      )
    )
      return;
    repair.disabled = true;
    panel.hidden = false;
    summary.textContent = 'Reading library…';
    try {
      show(await send('repair?console=' + type, { platform: platform?.value || 'all' }));
    } catch (error) {
      summary.textContent = error.message;
      window.logActivity(error.message, 'error');
      repair.disabled = false;
      poll(true);
    }
  };
  stop.onclick = async () => {
    try {
      show(await send('repair', { stop: true }));
    } catch (error) {
      summary.textContent = error.message;
      window.logActivity(error.message, 'error');
    }
  };
  reload.onclick = () => location.reload();
  poll(true);
})();
