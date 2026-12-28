function createPayloadLibrary({
  requestJson,
  loadPayloads,
  getCleanPs5Host,
  checkPayloadUpdatesBtn,
  updateAllPayloadsBtn,
  payloadUpdateStatus,
  payloadEngineVersion,
}) {
  const rows = new Map();
  let busy = false;
  const endpoint = '/api/ps5/payload-updates/';
  const post = (path, data) =>
    requestJson(endpoint + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  const verified = () =>
    [...rows.values()].map((entry) => entry.result).filter((row) => row?.status === 'update-available');
  function status(message, error = false) {
    payloadUpdateStatus.textContent = message;
    payloadUpdateStatus.classList.toggle('failed', error);
    window.logActivity(message, error ? 'error' : 'info');
  }
  function controls() {
    checkPayloadUpdatesBtn.disabled = busy;
    const count = verified().length;
    updateAllPayloadsBtn.disabled = busy || !count;
    for (const entry of rows.values()) {
      entry.check.disabled = entry.source.disabled = entry.download.disabled = busy;
    }
  }
  async function run(task) {
    if (busy) return;
    busy = true;
    controls();
    try {
      await task();
    } catch (e) {
      status(e.message, true);
    } finally {
      busy = false;
      controls();
    }
  }
  function show(entry, result) {
    entry.result = result;
    const row = result || entry.file;
    entry.repo.textContent = row.repo
      ? 'GitHub: ' + row.repo + ' · Asset: ' + (row.assetHint || 'Auto')
      : '';
    entry.info.textContent = '';
    entry.release.hidden = !result?.releaseUrl;
    if (result?.releaseUrl) entry.release.href = result.releaseUrl;
    if (!result) return;
    const label = result.status === 'asset-ambiguous' ? 'Choose a file' : result.status.replaceAll('-', ' ');
    entry.info.textContent =
      label[0].toUpperCase() +
      label.slice(1) +
      (result.latest ? ' · Local: ' + result.current + ' · Latest: ' + result.latest : '') +
      (result.asset ? ' · ' + result.asset : '') +
      (result.message ? ' · ' + result.message : '');
    entry.info.classList.toggle('available', result.status === 'update-available');
  }
  async function check(entry) {
    const name = entry?.file.name;
    if (entry) show(entry, null);
    else for (const item of rows.values()) show(item, null);
    status(name ? 'Checking ' + name + '…' : 'Checking all saved files…');
    const data = await requestJson(
      endpoint + 'check' + (name ? '?filename=' + encodeURIComponent(name) : ''),
      { cache: 'no-store' },
    );
    if (entry && rows.get(name) !== entry) return;
    for (const row of data.payloads) {
      const item = rows.get(row.name);
      if (item) show(item, row);
    }
    if (data.engine) {
      payloadEngineVersion.textContent =
        'Engine: ' +
        (data.engine.installed || 'Unknown') +
        ' · Latest release: ' +
        (data.engine.latest || 'Unknown') +
        ' · ';
      const link = document.createElement('a');
      link.textContent = 'Releases';
      link.href = 'https://github.com/phantomptr/ps5upload/releases/latest';
      link.target = '_blank';
      link.rel = 'noopener';
      payloadEngineVersion.append(link);
    }
    if (entry) status(name + ' · ' + entry.info.textContent, entry.result?.status === 'error');
    else {
      const count = verified().length;
      const missing = data.payloads.filter((r) => r.status === 'source-needed').length;
      status(data.payloads.length + ' checked · ' + count + ' verified update' + (count === 1 ? '' : 's') +
        ' · ' + missing + ' without a source');
    }
    return entry?.result;
  }
  function edit(entry) {
    window.senderEditors.source(entry.file.name, entry.file, false, async (values) => {
      await post('source', { filename: entry.file.name, ...values });
      await loadPayloads();
      status('Source ' + (values.repo ? 'saved' : 'cleared') + ' for ' + entry.file.name);
    });
  }
  async function apply(row, assetName, host) {
    return post('apply', {
      filename: row.name,
      assetName,
      force: row.status !== 'update-available',
      host,
    });
  }
  async function download(entry) {
    if (!entry.file.repo) return edit(entry);
    const row = entry.result || (await check(entry));
    if (!row) return;
    let asset = row.asset;
    if (row.status === 'asset-ambiguous') {
      const dialog = document.createElement('dialog');
      dialog.className = 'senderEditor';
      dialog.innerHTML =
        '<form method="dialog"><h2>Choose release file</h2><label>Matching files<select></select></label><footer><button class="btn secondary" value="cancel">Cancel</button><button class="btn green" value="select">Review update</button></footer></form>';
      const select = dialog.querySelector('select');
      for (const item of row.candidates) select.add(new Option(item.name, item.name));
      document.body.append(dialog);
      await new Promise((resolve) => {
        dialog.onclose = resolve;
        dialog.showModal();
      });
      dialog.remove();
      if (dialog.returnValue !== 'select') return;
      asset = select.value;
    } else if (!['update-available', 'version-unknown'].includes(row.status)) {
      status(entry.file.name + ' · ' + entry.info.textContent, row.status === 'error');
      return;
    }
    if (rows.get(row.name) !== entry) return;
    const host = getCleanPs5Host();
    if (
      !confirm(
        'Download ' +
          asset +
          ' from ' +
          row.repo +
          ' and sync it to ' +
          host +
          '? ' +
          (row.status === 'update-available' ? '' : 'A newer version could not be verified. ') +
          'The original local file will be backed up.',
      )
    )
      return;
    status('Updating ' + row.name + '…');
    const result = await apply(row, asset, host);
    await loadPayloads();
    status(result.message || 'Updated ' + asset);
  }
  function bind(item, file) {
    const actions = item.querySelector('.payload-actions');
    const title = item.querySelector('.payload-name');
    function detail() {
      const node = document.createElement('small');
      node.className = 'muted';
      title.append(node);
      return node;
    }
    const entry = { file, repo: detail(), info: detail() };
    rows.set(file.name, entry);
    const release = document.createElement('a');
    release.textContent = 'Release';
    release.className = 'btn secondary';
    release.target = '_blank';
    release.rel = 'noopener';
    entry.release = release;
    function button(action, label, handler) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.action = action;
      b.className = 'btn secondary';
      b.textContent = label;
      b.onclick = handler;
      return b;
    }
    entry.source = button('source', 'Set source', () => edit(entry));
    entry.check = button('check', 'Check updates', () =>
      file.repo ? run(() => check(entry)) : edit(entry),
    );
    entry.download = button('update', 'Download update', () => run(() => download(entry)));
    actions.prepend(entry.check, entry.source, entry.download, release);
    show(entry, null);
    entry.check.disabled = entry.source.disabled = entry.download.disabled = busy;
  }
  checkPayloadUpdatesBtn.onclick = () => run(() => check());
  updateAllPayloadsBtn.onclick = () =>
    run(async () => {
      const updates = verified(),
        host = getCleanPs5Host();
      if (
        !updates.length ||
        !confirm(
          'Update ' +
            updates.length +
            ' verified payloads across the library and sync each one to ' +
            host +
            '? Original files will be backed up.',
        )
      )
        return;
      const failures = [];
      for (const [index, row] of updates.entries()) {
        status('Updating ' + (index + 1) + '/' + updates.length + ' · ' + row.name);
        try {
          await apply(row, row.asset, host);
        } catch (e) {
          failures.push(row.name + ' · ' + e.message);
        }
      }
      await loadPayloads();
      status(
        'Updated ' +
          (updates.length - failures.length) +
          ' of ' +
          updates.length +
          ' payloads.' +
          (failures.length ? ' Failed: ' + failures.join(', ') : ''),
        !!failures.length,
      );
    });
  return {
    bind,
    reset() {
      rows.clear();
      controls();
      payloadUpdateStatus.textContent = '';
    },
  };
}
