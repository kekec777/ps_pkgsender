(() => {
  'use strict';
  const byId = (id) => document.getElementById(id);
  const consoleConfig = window.PKGSENDER_CONSOLE;
  const consoleLabel = consoleConfig.label;
  const ipOutput = byId('currentps4ipadrdiv');
  const ipInput = byId('newPS4ipadr');
  const ipForm = byId('updateForm');
  const goTopBtn = byId('goTopBtn');

  let liveSource = null;

  const modal = byId('imageModal');
  const preview = byId('modalImage');
  const cleanTitle = (text) => text.replace(/\.pkg\.pkg$/i, '.pkg');
  for (const title of document.querySelectorAll('.pkg-title')) {
    if (/\.pkg\.pkg$/i.test(title.textContent))
      title.title = title.textContent = cleanTitle(title.textContent);
  }
  let previousFocus;
  function closePreview() {
    if (modal.hidden) return;
    modal.hidden = true;
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
    preview.removeAttribute('src');
    previousFocus?.focus({ preventScroll: true });
  }
  document.addEventListener('click', (event) => {
    const cover = event.target.closest('.folder-cover, .cover-button');
    if (!cover || !cover.dataset.image || cover.classList.contains('no-cover')) return;
    previousFocus = document.activeElement;
    preview.src = cover.dataset.image;
    preview.alt = byId('modalCaption').textContent = cleanTitle(cover.dataset.title || 'Cover');
    modal.hidden = false;
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    byId('modalClose').focus();
  });
  byId('modalClose').onclick = closePreview;
  modal.onclick = (event) => {
    if (event.target === modal) closePreview();
  };
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closePreview();
  });

  function updateGoTopButton() {
    if (!goTopBtn) return;
    if (window.scrollY > 280) {
      goTopBtn.classList.add('show');
    } else {
      goTopBtn.classList.remove('show');
    }
  }

  function setupGoTopButton() {
    if (!goTopBtn) return;
    window.addEventListener('scroll', updateGoTopButton, { passive: true });
    goTopBtn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    updateGoTopButton();
  }

  function loadCurrentIp() {
    if (!ipOutput || !ipInput) return;

    requestJson(consoleConfig.ipApi || '/api/ps5ip')
      .then(function (data) {
        ipOutput.textContent = data.variable || 'Not set';
        if (ipInput.value === ipInput.defaultValue)
          ipInput.value = ipInput.defaultValue = data.variable || '';
      })
      .catch(function (error) {
        ipOutput.textContent = 'Error';
        showToast(error.message, 'error');
      });
  }
  if (ipForm) {
    ipForm.addEventListener('submit', function (event) {
      event.preventDefault();
      const button = ipForm.querySelector('button');
      if (button) button.disabled = true;

      const ipPayload = {};
      ipPayload[consoleConfig.ipFieldName || 'newPS4ipadr'] = ipInput.value.trim();

      requestJson(consoleConfig.ipApi || '/api/ps5ip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ipPayload),
      })
        .then(function (data) {
          ipInput.value = ipInput.defaultValue = ipOutput.textContent = data.variable;
          showToast(data.message || consoleLabel + ' IP updated', 'success');
        })
        .catch(function (error) {
          showToast(error.message, 'error');
        })
        .finally(function () {
          if (button) button.disabled = false;
        });
    });
  }
  setupGoTopButton();
  loadCurrentIp();
  if (consoleConfig.ipApi === '/api/ps5ip') {
    window.addEventListener('focus', loadCurrentIp);
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) loadCurrentIp();
    });
  }

  // Shared request and notification helpers.
  function requestJson(url, options) {
    options = options || {};
    options.headers = options.headers || {};
    options.headers.Accept = 'application/json';
    return fetch(url, options).then(function (response) {
      return response.text().then(function (text) {
        let data = {};
        try {
          data = text ? JSON.parse(text) : {};
        } catch (error) {
          data = { message: text };
        }
        if (!response.ok)
          throw new Error(data.message || data.error || 'Request failed (' + response.status + ')');
        return data;
      });
    });
  }

  function coverEndpoint(stream = false) {
    const params = new URLSearchParams({
      console: consoleConfig.type,
      platform: byId('coverPlatformFilter')?.value || 'all',
    });
    return '/api/covers/download-missing' + (stream ? '/stream' : '') + '?' + params;
  }

  function showToast(message, type) {
    window.logActivity(message, type);
  }

  // Cover downloads and optional live event log.
  function coverToastText(data) {
    data = data || {};
    const downloaded = Number(data.downloaded || 0);
    const skipped = Number(data.skipped || 0);
    const failed = Number(data.failed || 0);
    let message = 'Covers downloaded ' + downloaded + ', skipped ' + skipped;
    if (failed > 0) message += ', failed ' + failed;
    return message;
  }

  function showCoverDownloadResult(data, type) {
    window.logActivity(coverToastText(data), type, { reload: Number(data.downloaded) > 0 });
  }

  function formatCoverResultText(item) {
    if (!item) return '';
    const status = item.status ? String(item.status).toUpperCase() : 'INFO';
    const type = item.type ? item.type + ' - ' : '';
    const pkg = item.package || item.name || 'Unknown package';
    const reason = item.shortReason || item.reason || '';
    return status + ': ' + type + pkg + (reason ? ' - ' + reason : '');
  }

  byId('coverDebugClose').onclick = () => {
    byId('liveCoverDebug').checked = false;
    hideDebugBox();
  };
  function showDebugBox(reset) {
    const area = byId('coverDebugStandaloneArea');
    if (!area) return;
    const box = byId('coverDebugBox');
    area.hidden = false;
    if (box) {
      box.hidden = false;
      box.classList.remove('success', 'error');
    }
    if (reset) {
      const summary = byId('coverDebugSummary');
      const status = byId('coverDebugStatus');
      const list = byId('coverDebugList');
      if (summary) summary.textContent = '';
      if (status) status.textContent = '';
      if (list) list.innerHTML = '';
    }
  }

  function hideDebugBox() {
    const area = byId('coverDebugStandaloneArea');
    const box = byId('coverDebugBox');
    if (area) area.hidden = true;
    if (box) box.hidden = true;
  }

  function setDebugSummary(data) {
    const summary = byId('coverDebugSummary');
    data = data || {};
    if (summary)
      summary.textContent =
        'Checked ' +
        (data.checked || 0) +
        '. Downloaded ' +
        (data.downloaded || 0) +
        '. Skipped ' +
        (data.skipped || 0) +
        '. Failed ' +
        (data.failed || 0) +
        '.';
  }

  function setDebugStatus(text) {
    window.logActivity(text, 'info', { group: 'cover-progress' });
    const status = byId('coverDebugStatus');
    if (status) status.textContent = text || '';
  }

  function appendDebugLine(text, type) {
    const list = byId('coverDebugList');
    if (!list || !text) return;
    const li = document.createElement('li');
    li.className = type || '';
    li.textContent = text;
    list.appendChild(li);
    list.scrollTop = list.scrollHeight;
  }

  function finishDownloadButton(button, html) {
    if (!button) return;
    button.disabled = false;
    if (platformSelect) platformSelect.disabled = false;
    button.innerHTML = html;
  }

  function runNormalCoverDownload(button, originalHtml) {
    window.logActivity('Looking for missing covers…');
    hideDebugBox();
    requestJson(coverEndpoint(), { method: 'POST' })
      .then(function (data) {
        const type = Number(data.failed || 0) > 0 ? 'error' : 'success';
        showCoverDownloadResult(data, type);
      })
      .catch(function (error) {
        showToast(error.message || 'Download missing covers failed.', 'error');
      })
      .finally(function () {
        finishDownloadButton(button, originalHtml);
      });
  }

  function runLiveCoverDownload(button, originalHtml) {
    showDebugBox(true);
    setDebugSummary({ checked: 0, downloaded: 0, skipped: 0, failed: 0 });
    setDebugStatus('Starting live cover download...');

    if (liveSource) liveSource.close();
    let finished = false;
    let started = false;
    let currentChecked = 0;
    liveSource = new EventSource(coverEndpoint(true));

    liveSource.onmessage = function (event) {
      let data = {};
      try {
        data = JSON.parse(event.data || '{}');
      } catch (error) {
        return;
      }

      if (data.kind === 'start') {
        started = true;
        currentChecked = data.checked || 0;
        setDebugSummary({ checked: currentChecked, downloaded: 0, skipped: 0, failed: 0 });
        setDebugStatus(
          currentChecked > 0
            ? 'Preparing ' + currentChecked + ' missing file(s)...'
            : 'Nothing to process.',
        );
        return;
      }

      if (data.kind === 'item-start') {
        const countsStart = data.counts || {};
        const itemStart = data.item || {};
        setDebugSummary({
          checked: currentChecked || data.total || 0,
          downloaded: countsStart.downloaded || 0,
          skipped: countsStart.skipped || 0,
          failed: countsStart.failed || 0,
        });
        setDebugStatus(
          'Processing ' +
            (data.index || 0) +
            '/' +
            (data.total || 0) +
            ': ' +
            (itemStart.type || 'item') +
            ' - ' +
            (itemStart.package || ''),
        );
        return;
      }

      if (data.kind === 'item-result') {
        const countsResult = data.counts || {};
        const itemResult = data.item || {};
        setDebugSummary({
          checked: currentChecked || data.total || 0,
          downloaded: countsResult.downloaded || 0,
          skipped: countsResult.skipped || 0,
          failed: countsResult.failed || 0,
        });
        setDebugStatus('Processed ' + (data.index || 0) + '/' + (data.total || 0));
        appendDebugLine(formatCoverResultText(itemResult), itemResult.status || '');
        return;
      }

      if (data.kind === 'done') {
        finished = true;
        if (liveSource) liveSource.close();
        liveSource = null;
        const result = data.result || {};
        const box = byId('coverDebugBox');
        const type = Number(result.failed || 0) > 0 ? 'error' : 'success';
        if (box) box.classList.add(type);
        setDebugSummary(result);
        setDebugStatus('Finished.');
        showCoverDownloadResult(result, type);
        finishDownloadButton(button, originalHtml);
        return;
      }

      if (data.kind === 'error') {
        finished = true;
        if (liveSource) liveSource.close();
        liveSource = null;
        let message = data.message || 'Live cover download failed';
        const boxError = byId('coverDebugBox');
        if (boxError) boxError.classList.add('error');
        setDebugStatus(message);
        appendDebugLine(message, 'failed');
        showToast(message, 'error');
        finishDownloadButton(button, originalHtml);
      }
    };

    liveSource.onerror = function () {
      if (finished) return;
      if (liveSource) liveSource.close();
      liveSource = null;
      let message = started
        ? 'Live debug connection closed before the job finished.'
        : 'Could not start live debug download.';
      setDebugStatus(message);
      appendDebugLine(message, 'failed');
      showToast(message, 'error');
      finishDownloadButton(button, originalHtml);
    };
  }

  const debugToggle = byId('liveCoverDebug');
  if (debugToggle) {
    debugToggle.addEventListener('change', function () {
      if (debugToggle.checked) {
        showDebugBox(false);
        if (!liveSource) setDebugStatus('Live debug enabled. Click Download missing covers to start.');
      } else {
        hideDebugBox();
      }
    });
  }

  const downloadBtn = byId('downloadMissingCovers');
  const platformSelect = byId('coverPlatformFilter');
  if (downloadBtn) {
    downloadBtn.addEventListener('click', function (event) {
      event.preventDefault();

      const originalHtml = downloadBtn.innerHTML;
      downloadBtn.disabled = true;
      if (platformSelect) platformSelect.disabled = true;
      downloadBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Downloading...';

      if (debugToggle && debugToggle.checked) runLiveCoverDownload(downloadBtn, originalHtml);
      else runNormalCoverDownload(downloadBtn, originalHtml);
    });
  }
  // Install queue. Schedule the next poll only after the previous one settles.
  let installQueueHideRequested = false;
  let pollTimer;
  let revision = 0;
  function queueStatusLabel(status) {
    if (status === 'running') return 'Sending';
    if (status === 'queued') return 'Queued';
    if (status === 'done') return 'Done';
    if (status === 'error') return 'Error';
    return status || 'Info';
  }

  function escapeQueueText(value) {
    return String(value || '').replace(/[&<>"']/g, function (char) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      }[char];
    });
  }

  function showInstallQueueBox() {
    const box = byId('installQueueBox');
    if (!box || installQueueHideRequested) return;
    box.hidden = false;
  }

  let previousActive = 0;
  let lastCompleted;
  function renderInstallQueue(queue) {
    const box = byId('installQueueBox');
    const summary = byId('installQueueSummary');
    const list = byId('installQueueList');

    if (!box || !summary || !list || !queue) return;

    const active = Array.isArray(queue.active) ? queue.active : [];
    const recent = Array.isArray(queue.recent) ? queue.recent : [];
    if (previousActive && recent[0] && recent[0].id !== lastCompleted) {
      const completed = recent[0];
      window.logActivity(
        [completed.title, completed.message || completed.error || queueStatusLabel(completed.status)]
          .filter(Boolean)
          .join(' · '),
        completed.status === 'error' ? 'error' : 'success',
      );
    }
    lastCompleted = recent[0]?.id;
    if (previousActive && !active.length) window.dispatchEvent(new Event('inventoryChanged'));
    previousActive = active.length;
    byId('queueCount').textContent = active.length || '';
    const items = active.concat(recent.slice(0, 5));

    summary.textContent = active.length
      ? active.length + ' active item(s). Next items will be sent one by one.'
      : recent.length
        ? 'Queue finished. Showing recent result(s).'
        : 'Queue is empty.';

    list.innerHTML = '';

    items.forEach(function (job) {
      const item = document.createElement('div');
      item.className = 'install-queue-item ' + (job.status || 'info');

      const title = escapeQueueText(job.title || 'Package');
      const meta = escapeQueueText(
        (job.consoleType || '').toUpperCase() + (job.message ? ' - ' + job.message : ''),
      );

      item.innerHTML =
        '<span class="install-queue-state">' +
        escapeQueueText(queueStatusLabel(job.status)) +
        '</span>' +
        '<span class="install-queue-title">' +
        '<strong>' +
        title +
        '</strong>' +
        '<small>' +
        meta +
        '</small>' +
        '</span>';

      list.appendChild(item);
    });

    if (!installQueueHideRequested && active.length) {
      box.hidden = false;
    }
  }
  function updateQueue(queue) {
    ++revision;
    clearTimeout(pollTimer);
    renderInstallQueue(queue);
    if (Number(queue.activeCount) > 0 || queue.active?.length)
      pollTimer = setTimeout(refreshInstallQueue, 2000);
  }
  async function refreshInstallQueue() {
    const request = ++revision;
    clearTimeout(pollTimer);
    try {
      const queue = await requestJson('/api/install-queue');
      if (request === revision) updateQueue(queue);
    } catch {
      if (request === revision)
        byId('installQueueSummary').textContent = 'Queue unavailable. Reopen to retry.';
    }
  }
  byId('openEmulator')?.addEventListener('click', async (e) => {
    const button = e.currentTarget,
      host = ipOutput.textContent.trim();
    if (
      !confirm(
        'Open PS5SX3 on ' +
          host +
          '? This can close the running game and import all pending packages and licences.',
      )
    )
      return;
    button.disabled = true;
    try {
      await requestJson('/api/ps5/ps3/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host }),
      });
      showToast('PS5SX3 launch requested. Check installation progress on your PS5.', 'success');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      button.disabled = false;
    }
  });
  async function transferPS3(id, button) {
    button.disabled = true;
    try {
      const data = await requestJson('/api/ps5/ps3/library');
      const game = data.games.find((g) => g.id === id);
      if (!game) throw new Error('Refresh the library to see current PS3 games.');
      const dialog = byId('ps3Transfer'),
        select = byId('ps3Licence');
      select.replaceChildren(new Option('No RAP file', ''));
      byId('ps3LicenceLabel').hidden = game.type !== 'PKG';
      if (game.type === 'PKG')
        for (const rap of data.licences)
          select.add(new Option(rap.relative, rap.id, false, game.match === rap.id));
      const extras = game.parts?.filter((part) => part.extra) || [];
      byId('withExtras').hidden = !extras.length;
      byId('includeExtras').checked = true;
      byId('launchChoice').hidden = (game.type !== 'PKG' && !extras.length) || !!game.warning;
      byId('launchPs3').checked = false;
      select.onchange = () => {
        const rap = data.licences.find((item) => item.id === select.value);
        const offer = rap && game.contentId && !rap.contentNamed;
        byId('renameRap').hidden = !offer;
        byId('useContentId').checked = false;
        byId('rapDest').textContent = offer ? game.contentId + '.rap' : '';
        byId('rapChoice').textContent = rap
          ? (rap.id === game.match
              ? game.idMatch
                ? 'Content ID match · '
                : 'Filename match · '
              : 'Selected · ') + rap.name
          : 'No licence will be copied.';
      };
      select.onchange();
      byId('ps3Title').textContent = game.bundleTitle || game.relative;
      const order = byId('ps3Order');
      order.hidden = !game.parts;
      order.replaceChildren(
        ...(game.parts || []).map((part) => {
          const li = document.createElement('li');
          li.textContent = part.name;
          return li;
        }),
      );
      dialog.querySelector('[value=transfer]').textContent = game.parts ? 'Transfer all' : 'Transfer';
      byId('includeExtras').onchange = () => {
        const include = byId('includeExtras').checked;
        Array.from(order.children).forEach((li, i) => (li.hidden = game.parts[i].extra && !include));
        if (game.type === 'Disc') {
          byId('launchChoice').hidden = !include;
          if (!include) byId('launchPs3').checked = false;
        }
        dialog.querySelector('[value=transfer]').textContent = include
          ? 'Transfer all'
          : 'Transfer base';
      };
      const target = byId('destination').defaultValue;
      const host = ipOutput.textContent.trim();
      byId('ps3Notice').textContent =
        'Copy ' +
        (game.type === 'Disc' ? 'the entire disc folder' : 'the selected files') +
        ' to ' +
        host +
        ' in ' +
        target +
        '. Existing files with the same names may be replaced. ' +
        (game.warning || '') +
        (game.type === 'PKG' || extras.length
          ? ' Enable Install Packages in PS5SX3 for automatic import on startup.'
          : '');
      dialog.returnValue = '';
      dialog.showModal();
      await new Promise((resolve) => dialog.addEventListener('close', resolve, { once: true }));
      if (dialog.returnValue !== 'transfer') return;
      await requestJson('/api/ps5/ps3/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host,
          id,
          licence: select.value,
          skipExtras: !byId('includeExtras').checked,
          launch: byId('launchPs3').checked,
          useContentId: byId('useContentId').checked ? game.contentId : null,
          parts: game.parts?.map((p) => p.id),
          target,
        }),
      });
      installQueueHideRequested = false;
      showInstallQueueBox();
      refreshInstallQueue();
      showToast('Queued for PS5SX3 · ' + game.name, 'success');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      button.disabled = false;
    }
  }
  document.addEventListener('submit', function (event) {
    const form = event.target.closest('.install-form');
    if (!form) return;

    event.preventDefault();

    if (form.dataset.ps3) return transferPS3(form.dataset.ps3, form.querySelector('button'));
    installQueueHideRequested = false;

    const button = form.querySelector('button');
    const originalHtml = button ? button.innerHTML : '';
    const row = form.closest('.pkg-row');
    const title =
      row && row.querySelector('.pkg-title')
        ? row.querySelector('.pkg-title').textContent.trim()
        : 'PKG';
    const isPs2Upload = row && row.dataset && row.dataset.actionType === 'ps2-upload';

    if (button) {
      button.disabled = true;
      button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Queueing';
    }

    requestJson(consoleConfig.installApi || form.getAttribute('action') || '/api/ps5/install', {
      method: 'POST',
      body: new URLSearchParams(new FormData(form)),
    })
      .then(function (data) {
        let message =
          data.message || (isPs2Upload ? 'Queued for PS2 upload' : 'Queued for ' + consoleLabel);

        showInstallQueueBox();

        if (data.queue) {
          updateQueue(data.queue);
        } else {
          refreshInstallQueue();
        }

        showToast(message + ' - ' + title, 'success');
      })
      .catch(function (error) {
        showToast((error.message || 'Install queue failed') + ' - ' + title, 'error');
      })
      .finally(function () {
        if (button) {
          button.disabled = false;
          button.innerHTML = originalHtml;
        }
      });
  });

  window.queueGames = async (selection) => {
    const data = await requestJson(selection.platform === 'ps3' ? '/api/ps5/ps3/batch' : '/api/install-queue/games', {
      method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(selection)
    });
    installQueueHideRequested=false;
    showInstallQueueBox();
    if(data.queue) updateQueue(data.queue);
    else refreshInstallQueue();
    return data;
  };
  window.queueAddons = async (base, files) => {
    const data = await requestJson('/api/install-queue/addons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consoleType: consoleConfig.type, base, files }),
    });
    installQueueHideRequested = false;
    showInstallQueueBox();
    updateQueue(data.queue);
    return data;
  };

  byId('queueToggle').onclick = function () {
    const box = byId('installQueueBox');
    installQueueHideRequested = !box.hidden;
    box.hidden = installQueueHideRequested;
    if (!box.hidden) refreshInstallQueue();
  };
  const installQueueClose = byId('installQueueClose');
  if (installQueueClose) {
    installQueueClose.addEventListener('click', function () {
      installQueueHideRequested = true;
      const box = byId('installQueueBox');
      if (box) box.hidden = true;
    });
  }

  const installQueueClearDone = byId('installQueueClearDone');
  if (installQueueClearDone) {
    installQueueClearDone.addEventListener('click', function () {
      requestJson('/api/install-queue/clear-completed', { method: 'POST' })
        .then((queue) => {
          updateQueue(queue);
          showToast('Completed entries cleared.', 'success');
        })
        .catch((error) => showToast(error.message, 'error'));
    });
  }

  if (location.hash === '#queue') {
    byId('installQueueBox').hidden = false;
    history.replaceState(null, '', location.pathname + location.search);
  }
  refreshInstallQueue();
})();
