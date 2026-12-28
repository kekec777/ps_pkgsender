(() => {
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  function editor({ title, subtitle, fields = [], action, save, danger = false }) {
    const dialog = el('dialog', null, 'senderEditor');
    const form = el('form'),
      heading = el('h2', title);
    heading.id = 'senderEditorTitle';
    dialog.setAttribute('aria-labelledby', heading.id);
    form.append(heading, el('p', subtitle));
    for (const field of fields) {
      const label = el('label', field.label);
      const input = el(field.options ? 'select' : 'input');
      input.name = field.name;
      input.required = !!field.required;
      if (field.options) for (const [value, name] of field.options) input.add(new Option(name, value));
      else {
        input.maxLength = field.max || 120;
        input.placeholder = field.placeholder || '';
        input.spellcheck = false;
        input.autocomplete = 'off';
      }
      input.value = field.value ?? field.options?.[0]?.[0] ?? '';
      label.append(input);
      if (field.help) label.append(el('small', field.help));
      form.append(label);
    }
    const message = el('p', null, 'editorError');
    message.setAttribute('role', 'alert');
    const buttons = el('footer'),
      cancel = el('button', 'Cancel', 'btn secondary'),
      submit = el('button', action, danger ? 'btn red' : 'btn green');
    cancel.type = 'button';
    cancel.onclick = () => dialog.close();
    submit.type = 'submit';
    buttons.append(cancel, submit);
    form.append(message, buttons);
    dialog.append(form);
    document.body.append(dialog);
    dialog.onclose = () => dialog.remove();
    dialog.oncancel = (e) => {
      if (submit.disabled) e.preventDefault();
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const data = Object.fromEntries([...new FormData(form)].map(([key, v]) => [key, v.trim()]));
      for (const control of form.elements) control.disabled = true;
      message.textContent = '';
      submit.textContent = 'Working…';
      try {
        await save(data);
        dialog.close();
      } catch (error) {
        message.textContent = error.message;
        submit.textContent = action;
        for (const control of form.elements) control.disabled = false;
      }
    };
    dialog.showModal();
  }
  window.senderEditors = {
    source(name, source, home, save) {
      editor({
        title: 'GitHub source',
        subtitle: name,
        action: 'Save source',
        save,
        fields: [
          {
            name: 'repo',
            label: 'GitHub repository',
            value: source?.repo,
            placeholder: 'owner/repository or GitHub URL',
            max: 300,
            help: 'Clear the repository to remove this source.',
          },
          {
            name: 'assetHint',
            label: 'Asset filename or prefix (optional)',
            value: source?.assetHint,
            max: home ? 120 : 100,
            placeholder: home ? 'Example.zip or Example.pkg' : 'Example.elf',
            help: home
              ? 'Leave blank to show ZIP and PKG releases.'
              : 'Leave blank to detect compatible payloads.',
          },
        ],
      });
    },
    release(name, release, save) {
      editor({
        title: 'Download update',
        subtitle: name + ' · ' + release.latest,
        action: 'Download',
        save,
        fields: [
          {
            name: 'asset',
            label: 'Release file',
            options: release.candidates.map((item) => [
              item.name,
              item.name + ' · ' + (item.size / 1048576).toFixed(2) + ' MB',
            ]),
            help: 'ZIP files replace the local app folder after backup. PKG files download to your browser. Nothing is sent to the PS5.',
          },
        ],
      });
    },
    async download(url, values, status) {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (response.ok && response.headers.get('Content-Disposition')?.startsWith('attachment')) {
        const link = el('a');
        link.download = values.asset;
        link.href = URL.createObjectURL(await response.blob());
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        status('Sent ' + values.asset + ' to your browser downloads.', 'success');
        return;
      }
      const result = await response.json();
      if (!response.ok || !result.ok) throw Error(result.message || 'Download failed.');
      status(result.message, 'success');
    },
  };
  const add = document.getElementById('addLink');
  if (!add) return;
  const grid = document.querySelector('.links-grid'),
    list = document.getElementById('serviceList'),
    host = document.getElementById('ps5Host'),
    note = document.getElementById('serviceNote');
  let state;
  async function request(options) {
    const response = await fetch('/api/ps5/links', { cache: 'no-store', ...options });
    const data = await response.json();
    if (!response.ok) throw Error(data.message || 'Unable to save links.');
    state = data;
    render();
  }
  async function save(links) {
    await request({
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: state.version, links }),
    });
    window.logActivity?.('Links saved.', 'success');
  }
  function edit(index) {
    const current = state.links[index];
    editor({
      title: current ? 'Edit link' : 'Add link',
      subtitle: 'PS5 links',
      action: 'Save link',
      fields: [
        {
          name: 'name',
          label: 'Name',
          value: current?.name,
          required: true,
          max: 80,
          placeholder: 'My service',
        },
        {
          name: 'url',
          label: 'Web address',
          value: current?.url,
          required: true,
          max: 2048,
          placeholder: 'http://{ps5}:8080/',
          help: 'Use {ps5} for the shared console address, a full HTTP or HTTPS URL, or a local path like /ps5upload.',
        },
        { name: 'description', label: 'Description (optional)', value: current?.description, max: 240 },
        {
          name: 'icon',
          label: 'Icon',
          value: current?.icon,
          options: [
            ['link', 'Link'],
            ['globe', 'Globe'],
            ['gamepad', 'Gamepad'],
            ['server', 'Server'],
            ['house', 'Home'],
            ['folder-open', 'Folder'],
            ['list-check', 'List'],
            ['upload', 'Upload'],
            ['download', 'Download'],
            ['gear', 'Settings'],
            ['tv', 'TV'],
            ['code', 'Code'],
          ],
        },
      ],
      save: async (link) => {
        const links = state.links.slice();
        links[index] = link;
        await save(links);
      },
    });
  }
  function render() {
    if (!state) return;
    grid.replaceChildren();
    list.replaceChildren();
    add.disabled = false;
    const address = host.value
      .trim()
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .replace(/:\d+$/, '');
    document.getElementById('serviceEmpty').hidden = state.links.length > 0;
    note.textContent = state.links.length ? '' : 'No links yet. Add a link to get started.';
    state.links.forEach((link, index) => {
      const url = link.url.replace(/\{ps5\}/i, address);
      const card = el('a', null, 'link-card'),
        icon = el('span', null, 'link-icon');
      icon.append(el('i', null, 'fa-solid fa-' + link.icon));
      card.append(icon, el('strong', link.name), el('small', link.description || link.url));
      if (/\{ps5\}/i.test(link.url) && !address) {
        card.title = 'Set the shared PS5 address first';
        card.setAttribute('aria-disabled', 'true');
        card.append(el('small', card.title));
      } else {
        card.href = url;
        card.title = card.href;
        if (!url.startsWith('/')) {
          card.target = '_blank';
          card.rel = 'noopener noreferrer';
        }
      }
      const addressText = el('span', url);
      addressText.hidden = true;
      card.append(addressText);
      grid.append(card);
      const row = el('div', null, 'serviceRow'),
        details = el('div'),
        change = el('button', 'Edit', 'btn secondary'),
        remove = el('button', 'Delete', 'btn red');
      details.append(el('strong', link.name), el('small', link.url));
      change.onclick = () => edit(index);
      remove.onclick = () =>
        editor({
          title: 'Delete link?',
          subtitle: link.name + ' · ' + link.url,
          action: 'Delete link',
          danger: true,
          save: () => save(state.links.filter((_, i) => i !== index)),
        });
      row.append(details, change, remove);
      list.append(row);
    });
  }
  host.addEventListener('input', render);
  add.onclick = () => edit(state.links.length);
  request().catch((error) => {
    const empty = document.getElementById('serviceEmpty');
    empty.hidden = false;
    empty.textContent = note.textContent = error.message;
  });
})();
