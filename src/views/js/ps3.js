(() => {
  const $ = (id) => document.getElementById(id);
  const element = (tag, cls, text) => {
    const node = document.createElement(tag);
    node.className = cls;
    if (text) node.textContent = text;
    return node;
  };
  async function request(action, options) {
    const response = await fetch('/api/ps5/ps3/' + action, options);
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'PS3 request failed');
    return data;
  }
  let games = [],
    revision = 0;
  function cover(url) {
    const icon = element('span', 'fileGlyph remoteCover');
    icon.append(element('i', 'fa-solid fa-compact-disc'));
    if (url) {
      const img = new Image();
      img.loading = 'lazy';
      img.alt = '';
      img.onerror = () => img.remove();
      img.src = url;
      icon.append(img);
    }
    return icon;
  }
  function draw(target, items) {
    const list = $(target);
    list.replaceChildren();
    if (!items.length) {
      list.append(element('div', 'empty', 'No packages or folders found.'));
      return;
    }
    for (const type of ['Disc', 'PKG', 'RAP']) {
      const group = items.filter((g) => g.type === type);
      if (!group.length) continue;
      const section = element('details', 'systemShelf');
      section.open = type !== 'RAP';
      section.append(
        element(
          'summary',
          '',
          { Disc: 'Disc folders', PKG: 'Packages', RAP: 'Licences' }[type] + ' · ' + group.length,
        ),
      );
      for (const game of group) {
        const row = element('div', 'remote-item'),
          body = element('div', 'discInfo');
        const match = games.find((g) => g.name === game.name && g.type === type);
        row.append(cover(match?.cover), body);
        body.append(element('strong', '', game.name));
        if (game.size) body.append(element('div', 'muted', game.size));
        section.append(row);
      }
      list.append(section);
    }
  }
  async function scan() {
    const token = ++revision,
      list = $('ps3Remote');
    list.textContent = 'Reading console folder…';
    try {
      const [remote, library] = await Promise.all([
        request('remote'),
        request('library').catch(() => ({ games: [] })),
      ]);
      if (token !== revision) return;
      games = library.games;
      draw('ps3Remote', remote.entries);
    } catch (error) {
      if (token === revision) list.textContent = error.message;
    }
  }
  $('ps3Scan').onclick = scan;
  $('ps5Host').addEventListener('input', scan);
  scan();
})();
