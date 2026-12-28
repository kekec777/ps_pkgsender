'use strict';
const crypto = require('node:crypto');
const path = require('node:path').posix;
const safe = (name) =>
  typeof name === 'string' &&
  name === name.trim() &&
  name !== '.' &&
  name !== '..' &&
  !!name &&
  !/[\/\\\x00-\x1f]/.test(name);
const pattern = { ps4: /^CUSA\d{5}$/, ps5: /^PPSA\d{5}$/ };
const ps3Id = /^[A-Z]{4}\d{5}$|^[A-Z]{5}\d{4}$/;
function metadata(data) {
  if (data.length < 20 || data.readUInt32LE(0) !== 0x46535000) return {};
  const keys = data.readUInt32LE(8),
    values = data.readUInt32LE(12),
    count = data.readUInt32LE(16);
  if (count > 256 || 20 + count * 16 > keys || keys > values || values > data.length) return {};
  const out = Object.create(null);
  for (let i = 20; i < 20 + count * 16; i += 16) {
    const start = keys + data.readUInt16LE(i),
      end = data.indexOf(0, start);
    const from = values + data.readUInt32LE(i + 12),
      length = data.readUInt32LE(i + 4);
    if (end < start || end >= values || from + length > data.length) continue;
    const key = data.toString('ascii', start, end);
    out[key] = data
      .toString('utf8', from, from + length)
      .split('\0')[0]
      .trim();
  }
  return out;
}
module.exports = function inventory(app, api) {
  const tickets = new Map();
  let deleting = false;
  const list = async (addr, folder) => (await api.list(addr, folder, { limit: 10000 })).entries;
  async function native(key, addr, roots, warnings, target) {
    const apps = await api.request(
      '/api/ps5/apps/installed?addr=' + encodeURIComponent(addr),
      {},
      30000,
    );
    if (!Array.isArray(apps.titles)) throw Error('PS5 installed titles unavailable.');
    if (apps.incomplete) warnings.push('The console returned a partial list.');
    const folders = new Map();
    for (const rule of roots) {
      const root = rule.path;
      try {
        for (const entry of await list(addr, root)) {
          if (
            !entry.isDir ||
            entry.isLink ||
            !pattern[key].test(entry.name) ||
            (target && entry.name !== target.id)
          )
            continue;
          const paths = folders.get(entry.name) || [];
          paths.push({ folder: root + '/' + entry.name, rule });
          folders.set(entry.name, paths);
        }
      } catch (e) {
        warnings.push(root + ' — ' + e.message);
      }
    }
    const rows = [];
    for (const game of apps.titles) {
      const id = game.title_id;
      if (
        !pattern[key].test(id) ||
        game.system ||
        game.app ||
        game.image_backed ||
        game.source ||
        !folders.has(id)
      )
        continue;
      const paths = folders.get(id);
      const verified = [];
      const systems = new Set();
      for (const { folder, rule } of paths) {
        try {
          const files = (await list(addr, folder)).filter((f) => !f.isDir && f.size > 0);
          if (
            files.some((f) => f.name === 'app.pkg') &&
            files.some((f) => rule.extensions.includes(path.extname(f.name).toLowerCase()))
          ) {
            verified.push(folder);
            systems.add(rule.system);
          }
        } catch (e) {
          warnings.push(folder + ' — unavailable');
        }
      }
      if (!verified.length) continue;
      rows.push({
        id,
        system: [...systems].join(' · '),
        name: game.title_name || id,
        path: verified.join(' · '),
        type: 'package',
        removable: true,
      });
    }
    return rows;
  }
  async function ps3(addr, rules, warnings, target) {
    const rows = [];
    let readable = 0;
    for (const { path: dir, system, extensions } of rules) {
      if (target && path.dirname(target.path) !== dir) continue;
      let files;
      try {
        files = await list(addr, dir);
        readable++;
      } catch (e) {
        warnings.push(dir + ' — ' + e.message);
        continue;
      }
      const disc = !dir.endsWith('/dev_hdd0/game');
      for (const entry of files) {
        if (!entry.isDir || !safe(entry.name) || (!disc && !ps3Id.test(entry.name))) continue;
        const folder = dir + '/' + entry.name;
        if (entry.isLink || (target && folder !== target.path)) continue;
        const base = folder + (disc ? '/PS3_GAME' : '');
        try {
          let removable = true;
          if (disc) {
            const contents = await list(addr, folder);
            if (!contents.some((e) => e.isDir && e.name === 'PS3_GAME')) continue;
            removable = contents.every(
              (e) => !e.isDir || ['PS3_GAME', 'PS3_UPDATE', 'PS3_EXTRA'].includes(e.name),
            );
          }
          const sfo = (await list(addr, base)).find((f) => !f.isDir && f.name === 'PARAM.SFO');
          if (!sfo || sfo.size < 20 || sfo.size > 131072) continue;
          const meta = metadata(await api.sfo(addr, base + '/PARAM.SFO'));
          if (!ps3Id.test(meta.TITLE_ID) || (!disc && meta.TITLE_ID !== entry.name)) continue;
          if (disc ? meta.CATEGORY !== 'DG' : !['HG', '2P', '1P', 'MN', 'PE'].includes(meta.CATEGORY))
            continue;
          if (
            !(await list(addr, base + '/USRDIR')).some(
              (f) =>
                !f.isDir &&
                /^(EBOOT\.BIN|ISO\.BIN\.ENC|EBOOT\.PBP)$/i.test(f.name) &&
                f.size > 0 &&
                extensions.includes(path.extname(f.name).toLowerCase()),
            )
          )
            continue;
          rows.push({
            id: meta.TITLE_ID,
            system,
            name: meta.TITLE || entry.name,
            path: folder,
            type: disc ? 'disc' : 'PS5SX3',
            removable,
            modifiedAt: entry.modifiedAt,
          });
        } catch (e) {
          warnings.push(entry.name + ' — unable to verify game');
        }
      }
    }
    if (!readable) throw Error(warnings.join(' · '));
    return { entries: rows };
  }
  async function scan(key, addr, target) {
    const roots = api.rules()[key],
      warnings = [];
    let data;
    if (key === 'ps3') data = await ps3(addr, roots, warnings, target);
    else if (Object.hasOwn(pattern, key))
      data = { entries: await native(key, addr, roots, warnings, target) };
    else if (key === 'switch' || key === 'retro') {
      const entries = new Map(),
        exclude = new Set(roots.map((r) => r.path));
      let readable = 0;
      for (const rule of roots) {
        try {
          if (target && !target.path.startsWith(rule.path + '/')) continue;
          const files = await api.roms(
            key,
            addr,
            rule.path,
            rule.extensions,
            exclude,
            warnings,
            target?.path,
          );
          readable++;
          for (const f of files) {
            if (
              !f.path.startsWith(rule.path + '/') ||
              f.path !== path.normalize(f.path) ||
              !f.path.split('/').slice(1).every(safe)
            )
              continue;
            const system =
              key === 'retro' && rule.system === 'Retro' && rule.path === api.roots().retro
                ? f.system
                : rule.system;
            entries.set(f.path, { ...f, system, id: f.path, type: 'ROM', removable: true });
          }
        } catch (e) {
          warnings.push(rule.path + ' — ' + e.message);
        }
      }
      if (!readable) throw Error(warnings.join(' · '));
      data = { entries: target ? [...entries.values()] : api.images([...entries.values()], key) };
    } else throw Error('Unknown library.');
    if (addr !== api.address() || roots !== api.rules()[key]) throw Error('Settings changed. Refresh.');
    data.entries.sort((a, b) => a.system.localeCompare(b.system) || a.name.localeCompare(b.name));
    return { ...data, folder: roots.map((r) => r.path).join(' · '), warnings };
  }
  const signature = (key, addr, row) =>
    JSON.stringify([key, addr, row.type, row.id, row.path, row.name, row.size, row.modifiedAt]);
  app.get('/api/library/:key/installed', async (req, res) => {
    try {
      const key = req.params.key,
        addr = api.address();
      const data = await scan(key, addr);
      for (const [token, ticket] of tickets) if (ticket.until < Date.now()) tickets.delete(token);
      for (const row of data.entries) {
        if (!row.removable) continue;
        const token = crypto.randomUUID();
        tickets.set(token, {
          signature: signature(key, addr, row),
          rules: api.rules()[key],
          addr,
          id: row.id,
          path: row.path,
          until: Date.now() + 900000,
        });
        if (tickets.size > 20000) tickets.delete(tickets.keys().next().value);
        row.token = token;
      }
      res.set('Cache-Control', 'no-store').json({ ...data, addr });
    } catch (e) {
      res.status(400).json({ message: e.message });
    }
  });
  app.post('/api/library/:key/delete', async (req, res) => {
    if (!req.is('application/json') || req.headers['sec-fetch-site'] === 'cross-site')
      return res.sendStatus(415);
    const key = req.params.key,
      token = req.body?.token,
      ticket = tickets.get(token);
    if (!ticket || ticket.until < Date.now() || req.body.confirm !== true)
      return res.status(409).json({ message: 'Refresh the list and confirm the game again.' });
    if (deleting || api.busy())
      return res.status(409).json({ message: 'Wait for all transfers and deletions to finish.' });
    deleting = true;
    tickets.delete(token);
    try {
      const addr = api.address();
      if (ticket.rules !== api.rules()[key] || addr !== ticket.addr)
        throw Error('Settings changed. Refresh first.');
      const { entries } = await scan(key, addr, ticket);
      const row = entries.find(
        (item) => item.removable && signature(key, addr, item) === ticket.signature,
      );
      if (!row || api.busy() || addr !== api.address())
        throw Error('Game, console or queue changed. Refresh first.');
      if (Object.hasOwn(pattern, key)) {
        const result = await api.request(
          '/api/ps5/app/unregister',
          { method: 'POST', body: JSON.stringify({ addr, title_id: row.id }) },
          120000,
        );
        if (
          !result.ok ||
          result.sony_uninstall_refused ||
          result.still_present ||
          result.unverified ||
          result.managed_by === 'shadowmount'
        )
          throw Error('Console did not confirm removal. Refresh to check the title.');
        const check = await api.request(
          '/api/ps5/apps/installed?addr=' + encodeURIComponent(addr),
          {},
          30000,
        );
        if (
          !Array.isArray(check.titles) ||
          check.incomplete ||
          check.titles.some((t) => t.title_id === row.id)
        )
          throw Error('Uninstall requested. Removal could not be verified.');
      } else {
        const result = await api.remove(addr, row.path);
        if (
          result.response?.ok === false ||
          (await list(addr, path.dirname(row.path))).some((f) => f.name === path.basename(row.path))
        )
          throw Error('Could not verify removal. Refresh before retrying.');
      }
      res.json({ message: 'Deleted ' + row.name + ' from PS5.' });
    } catch (e) {
      res.status(409).json({ message: e.message });
    } finally {
      deleting = false;
    }
  });
};
