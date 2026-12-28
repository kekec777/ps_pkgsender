'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(process.env.PS3_GAME_DIR || '/pkg_sender/PS3Games');
const key = (s) => crypto.createHash('sha256').update(s).digest('hex');
const safe = (name) => name !== '.' && name !== '..' && !/[\\/\x00-\x1f]/.test(name);
const stem = (name) => path.parse(name).name.toLowerCase();
// Only combine siblings. A title ID alone cannot distinguish games from DLC.
function groupPackages(games, licences) {
  const groups = new Map(),
    singles = new Map(),
    consumed = new Set();
  const identity = (game, title) => JSON.stringify([path.dirname(game.relative), title.toLowerCase()]);
  for (const game of games) {
    if (game.type !== 'PKG') continue;
    const name = path.parse(game.name).name;
    const part = name.match(/^(.+)_(\d{2,3})$/);
    if (!part) {
      const id = identity(game, name);
      singles.set(id, singles.has(id) ? null : game);
      continue;
    }
    const id = identity(game, part[1]);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push({ game, index: Number(part[2]), title: part[1] });
  }
  for (const [id, items] of groups) {
    items.sort((a, b) => a.index - b.index);
    if (items.length < 2 || singles.has(id)) continue;
    const first = items[0].game;
    if (items.some((part, i) => part.index !== i)) {
      for (const { game } of items)
        game.warning =
          'Missing or duplicate package number. Check the files before transferring individually.';
      continue;
    }
    first.bundleTitle = items[0].title;
    first.parts = items.map(({ game }) => ({ ...game }));
    for (const { game } of items.slice(1)) consumed.add(game);
    const matches = licences.filter((l) => stem(l.name) === first.bundleTitle.toLowerCase());
    const candidates = new Set([
      ...matches.map((m) => m.id),
      ...items.map((p) => p.game.match).filter(Boolean),
    ]);
    first.match = candidates.size === 1 ? [...candidates][0] : null;
  }
  return require('./ps3-groups').group(games.filter((game) => !consumed.has(game)));
}

const isContentId = (value) => /^[A-Z]{2}\d{4}-[A-Z]{4}\d{5}_\d{2}-[A-Z0-9_]{16}$/i.test(value);
// Only read the public package header. Never modify source files.
function identify(game, licences) {
  const header = Buffer.alloc(0x60);
  const fd = fs.openSync(local(game), 'r');
  try {
    if (
      fs.readSync(fd, header, 0, header.length, 0) !== header.length ||
      header.readUInt32BE(0) !== 0x7f504b47
    )
      return;
  } finally {
    fs.closeSync(fd);
  }
  const id = header.toString('latin1', 0x30, 0x60).split('\0')[0];
  if (!isContentId(id)) return;
  game.contentId = id;
  const matches = licences.filter((item) => stem(item.name) === id.toLowerCase());
  if (matches.length === 1) {
    game.match = matches[0].id;
    game.idMatch = true;
  }
}

function scan() {
  const games = [],
    licences = [];
  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const disc = entries.some((e) => e.isDirectory() && e.name === 'PS3_GAME');
    if (disc) {
      if (dir === root) throw new Error('Mount the parent of the disc folder as PS3Games.');
      add(dir, 'Disc', games);
      return;
    }
    for (const e of entries) {
      if (e.name.startsWith('.') || !safe(e.name) || e.isSymbolicLink()) continue;
      const file = path.join(dir, e.name);
      if (e.isDirectory()) walk(file);
      else if (e.isFile() && /\.pkg$/i.test(e.name)) add(file, 'PKG', games);
      else if (e.isFile() && /\.rap$/i.test(e.name)) add(file, 'RAP', licences);
    }
  }
  function add(file, type, array) {
    const relative = path.relative(root, file);
    array.push({ id: key(relative), name: path.basename(file), relative, type });
  }
  walk(root);
  const names = new Map();
  for (const entry of games.concat(licences)) {
    const id = entry.name.toLowerCase();
    names.set(id, (names.get(id) || 0) + 1);
  }
  for (const game of games) {
    game.conflict = names.get(game.name.toLowerCase()) > 1;
    if (game.type !== 'PKG') continue;
    const matches = licences.filter((item) => stem(item.name) === stem(game.name));
    const nearby = matches.filter((item) => path.dirname(item.relative) === path.dirname(game.relative));
    game.match = nearby.length === 1 ? nearby[0].id : matches.length === 1 ? matches[0].id : null;
  }
  return {
    games: groupPackages(games, licences).sort((a, b) => a.name.localeCompare(b.name)),
    licences,
  };
}
function local(entry) {
  const file = path.join(root, entry.relative);
  if (fs.realpathSync(file) !== path.join(fs.realpathSync(root), entry.relative))
    throw new Error('Linked files cannot be transferred.');
  return file;
}
async function validateTree(dir) {
  for (const e of await fs.promises.readdir(dir, { withFileTypes: true })) {
    if (!safe(e.name) || !(e.isFile() || e.isDirectory()))
      throw new Error('Disc folder contains an unsupported file or link.');
    if (e.isDirectory()) await validateTree(path.join(dir, e.name));
  }
}
module.exports = function (app, api) {
  let artwork = new Map();
  app.get('/ps5/ps3/console', (req, res) =>
    res.render('ps3', {
      navigation: api.navigation('ps3', false),
      mobileBar: api.mobileBar,
      host: api.host(),
      target: api.target(),
    }),
  );
  function catalogue() {
    const library = scan();
    const icons = new Map();
    for (const game of library.games) {
      game.cover = api.cover(game.name);
      const base = game.type === 'Disc' ? game.relative : game.relative.slice(0, -4);
      const images = ['.png', '.jpg', '.jpeg', '.webp'].map((ext) => base + ext);
      if (game.type === 'Disc') images.unshift(path.join(base, 'PS3_GAME', 'ICON0.PNG'));
      const image = images.find((relative) => fs.existsSync(path.join(root, relative)));
      if (image) {
        icons.set(game.id, image);
        game.cover = '/api/ps5/ps3/icon/' + game.id;
      }
      if (game.type === 'Disc' && game.parts)
        game.bytes = game.parts.slice(1).reduce((sum, p) => sum + fs.statSync(local(p)).size, 0);
      if (game.type === 'PKG') {
        game.bytes = (game.parts || [game]).reduce((sum, p) => sum + fs.statSync(local(p)).size, 0);
        game.size = api.format(game.bytes);
      }
    }
    artwork = icons;
    return library;
  }
  app.get('/api/ps5/ps3/library', (req, res) => {
    try {
      const library = catalogue();
      for (const rap of library.licences) rap.contentNamed = isContentId(stem(rap.name));
      for (const game of library.games) {
        game.cover = api.selectedCover(game);
        if (game.type === 'PKG') identify(game, library.licences);
      }
      res.json(library);
    } catch (e) {
      res.status(400).json({
        message: e.code === 'ENOENT' ? 'PS3 library unavailable. Check the PS3Games mount.' : e.message,
      });
    }
  });
  app.get('/api/ps5/ps3/icon/:id', (req, res) => {
    try {
      const relative = artwork.get(req.params.id);
      if (!relative) return res.sendStatus(404);
      res.sendFile(local({ relative }));
    } catch {
      res.sendStatus(404);
    }
  });
  app.get('/api/ps5/ps3/remote', async (req, res) => {
    try {
      const listing = await api.list(api.address(api.host()), api.target());
      res.json({
        entries: listing.entries
          .filter((e) => safe(e.name) && (e.isDir || /\.(pkg|rap)$/i.test(e.name)))
          .map((e) => ({
            name: e.name,
            size: e.isDir ? '' : e.sizeLabel,
            type: e.isDir ? 'Disc' : path.extname(e.name).slice(1).toUpperCase(),
          })),
      });
    } catch (e) {
      res.status(400).json({ message: e.message });
    }
  });
  let opening = false;
  const active = () =>
    api.jobs().filter((j) => j.consoleType === 'ps3' && ['running', 'queued'].includes(j.status));
  async function openEmulator(host) {
    if (!host || host !== api.host()) throw Error('Check the PS5 address and refresh the page.');
    if (opening) throw Error('Launch already requested.');
    opening = true;
    try {
      const data = await api.request(
        '/api/ps5/app/launch',
        { method: 'POST', body: JSON.stringify({ addr: api.address(host), title_id: 'PPSA99303' }) },
        30000,
      );
      if (!data.ok) throw Error(data.error || data.message || 'PS5Upload could not launch PPSA99303.');
    } finally {
      opening = false;
    }
  }
  app.post('/api/ps5/ps3/open', async (req, res) => {
    if (!req.is('application/json')) return res.sendStatus(415);
    if (active().length) return res.status(409).json({ message: 'Wait for PS3 transfers to finish.' });
    try {
      await openEmulator(req.body.host);
      res.json({ ok: true });
    } catch (error) {
      res.status(400).json({ message: error.message });
    }
  });

  function prepare(body, { games, licences }, json) {
    const host = api.host();
    if (!host || body?.host !== host)
      throw new Error('Check the shared PS5 address and refresh this page.');

    const game = games.find((g) => g.id === body.id);
    if (!game) throw new Error('Game no longer in library.');
    const rap = body.licence ? licences.find((l) => l.id === body.licence) : null;
    if (body.licence && (!rap || game.type !== 'PKG')) throw new Error('Invalid licence selection.');
    const parts = game.parts || [game];
    if (
      game.parts &&
      (JSON.stringify(body.parts) !== JSON.stringify(parts.map((p) => p.id)) ||
        body.target !== api.target())
    )
      throw Error('Packages or destination changed. Refresh first.');
    if (!game.parts && body.parts) throw Error('Package set changed. Refresh first.');
    if (body.skipExtras && game.parts) game.parts = parts.filter((p) => !p.extra);
    for (const part of parts) local(part);
    const filepath = local(game);
    const launch = body.launch === true;
    if ((launch || body.target) && body.target !== api.target())
      throw Error('Destination changed. Refresh first.');
    if (launch && (!json || (game.type !== 'PKG' && !game.parts?.some((p) => p.extra)) || game.warning))
      throw Error('Check the package set first.');
    if (active().some((j) => j.ps3.launch) || opening)
      throw Error('Wait for PS5SX3 to open before sending another game.');
    let rapName = rap?.name;
    if (rap) {
      if (fs.statSync(local(rap)).size !== 16)
        throw Error('Invalid RAP size. Choose a 16-byte licence file.');
      identify(game, licences);
      if (body.useContentId) {
        if (!game.contentId || body.useContentId !== game.contentId || isContentId(stem(rap.name)))
          throw Error('Check the licence and refresh the library.');
        rapName = game.contentId + '.rap';
      }
    }
    const busy = api
      .jobs()
      .some(
        (j) =>
          j.consoleType === 'ps3' &&
          ['running', 'queued'].includes(j.status) &&
          (j.ps3.game.parts || [j.ps3.game]).some((p) =>
            parts.some((other) => other.name.toLowerCase() === p.name.toLowerCase()),
          ),
      );
    if (busy) throw new Error('This game is already in the queue.');
    return {
      consoleType: 'ps3',
      host,
      filepath,
      title: game.bundleTitle || game.name,
      platformLabel: 'PS3',
      ps3: { game, rap, rapName, launch },
    };
  }
  app.post('/api/ps5/ps3/transfer', (req, res) => {
    try {
      const job = api.enqueue(prepare(req.body, scan(), req.is('application/json')));
      res.status(202).json({ id: job.id });
    } catch (error) {
      res.status(400).json({ message: error.message });
    }
  });
  app.post('/api/ps5/ps3/batch', (req, res) => {
    try {
      const { games, host, target } = req.body || {};
      if (
        !req.is('application/json') ||
        req.headers['sec-fetch-site'] === 'cross-site' ||
        !Array.isArray(games) ||
        !games.length ||
        target !== api.target()
      )
        throw Error('Check the game selection and destination.');
      const library = scan(),
        names = new Set(),
        ids = new Set();
      const jobs = games.map((input) => {
        if (ids.has(input.id)) throw Error('Duplicate game.');
        ids.add(input.id);
        const job = prepare({ ...input, host, target, launch: false }, library, true);
        const game = job.ps3.game;
        if (game.warning) throw Error(game.name + ' · ' + game.warning);
        for (const part of game.parts || [game]) {
          const name = part.name.toLowerCase();
          if (names.has(name)) throw Error('Two games use the same destination: ' + part.name);
          names.add(name);
        }
        return job;
      });
      for (const job of jobs) api.enqueue(job);
      res.status(202).json({ queued: jobs.length, skipped: 0 });
    } catch (error) {
      res.status(400).json({ message: error.message });
    }
  });
  async function transfer(job) {
    const { game, rap, rapName, launch } = job.ps3;
    const addr = api.address(job.host);
    const dest = api.target() + '/' + game.name;
    const file = local(game);
    const progress = (_, message) => {
      job.message = message;
    };
    if (game.type === 'Disc') {
      await validateTree(file);
      await api.mkdir(addr, dest);
      const start = await api.request(
        '/api/transfer/dir',
        {
          method: 'POST',
          body: JSON.stringify({
            src_dir: file,
            dest_root: dest,
            addr,
            tx_id: null,
            excludes: [],
            bandwidth_cap_mbps: null,
          }),
        },
        30000,
      );
      const id = start.job_id || start.jobId || start.id || start.job;
      if (!id) throw new Error('No directory transfer job ID returned.');
      await api.poll(id, Math.max(api.timeout, 12 * 3600000), () => {
        job.message = 'Copying disc folder ' + game.name;
      });
    }
    if (game.type === 'PKG' || game.parts) {
      const parts = (game.parts || [game]).filter((p) => p.type === 'PKG');
      for (const [index, part] of parts.entries()) {
        const label = index + 1 + '/' + parts.length + ' · ' + part.name;
        job.message = label;
        try {
          await api.transfer(local(part), api.target() + '/' + part.name, job.host, (_, msg) =>
            progress(null, label + ' · ' + msg),
          );
        } catch (error) {
          throw Error(label + ' failed. Remaining files skipped. ' + error.message);
        }
      }
      if (rap) await api.transfer(local(rap), api.target() + '/' + rapName, job.host, progress);
    }
    if (launch) {
      try {
        await openEmulator(job.host);
      } catch (error) {
        throw Error('Files copied. PS5SX3 launch failed. ' + error.message);
      }
      return {
        message: 'Files copied. PS5SX3 launch requested. Check installation progress on the PS5.',
      };
    }
    return {
      message:
        'Copied ' +
        (game.parts ? game.parts.length + ' items for ' + game.bundleTitle : game.name) +
        (rap ? ' and ' + rapName : '') +
        ' to PS5SX3.',
    };
  }
  // Disc trees can contain thousands of files. Measure off the render path.
  const sizes = new Map();
  async function measure(dir) {
    let bytes = 0;
    for (const entry of await fs.promises.readdir(dir, { withFileTypes: true })) {
      const child = path.join(dir, entry.name);
      if (entry.isDirectory()) bytes += await measure(child);
      else if (entry.isFile()) bytes += (await fs.promises.stat(child)).size;
    }
    return bytes;
  }
  app.get('/api/ps5/ps3/sizes', async (req, res) => {
    try {
      const results = {};
      for (const disc of scan().games.filter((game) => game.type === 'Disc')) {
        const folder = local(disc);
        let cached = sizes.get(disc.id);
        if (!cached || cached.expires < Date.now()) {
          cached = { expires: Date.now() + 60000, value: measure(folder) };
          sizes.set(disc.id, cached);
        }
        try {
          results[disc.id] = await cached.value;
        } catch {
          sizes.delete(disc.id);
          results[disc.id] = null;
        }
      }
      res.json(results);
    } catch (e) {
      res.status(400).json({ message: e.message });
    }
  });
  function packageTitleId(relative) {
    const game = { relative };
    try {
      identify(game, []);
      return game.contentId?.slice(7, 16);
    } catch {
      // Offline mounts and unreadable headers can still use a filename search.
      return undefined;
    }
  }
  return { transfer, catalogue, root, packageTitleId };
};
