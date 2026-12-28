'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const { artwork, titleKey } = require('./cover-match');

const digest = (value) => crypto.createHash('sha256').update(value).digest('hex');
const maxBytes = 10 * 1024 * 1024;
const platforms = new Set(['all', 'ps1', 'ps2', 'ps3', 'ps4', 'ps5', 'retro', 'switch']);
const hosts = new Set([
  'api.nlib.cc',
  'art.gametdb.com',
  'image.api.playstation.com',
  'thumbnails.libretro.com',
  'shared.akamai.steamstatic.com',
  'upload.wikimedia.org',
  'cdn2.steamgriddb.com',
  'cdn.cloudflare.steamstatic.com',
  'raw.githubusercontent.com',
  'cdn.steamgriddb.com',
]);
function safeImage(url) {
  try {
    const u = new URL(url);
    return (
      u.protocol === 'https:' &&
      !u.port &&
      !u.username &&
      !u.password &&
      (hosts.has(u.hostname) || /\.playstation\.(net|com)$/.test(u.hostname))
    );
  } catch {
    return false;
  }
}
function imageType(data) {
  if (!Buffer.isBuffer(data) || data.length < 32 || data.length > maxBytes)
    throw Error('Choose an image up to 10 MB.');
  if (data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (data[0] === 255 && data[1] === 216 && data[2] === 255) return 'jpg';
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  throw Error('Expected a JPEG, PNG or WebP image.');
}
async function request(url, headers = {}, limit = 2 * 1024 * 1024) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'PKG-Sender/4 (cover search)', ...headers },
    redirect: 'error',
    signal: AbortSignal.timeout(8500),
  });
  if (!response.ok) throw Error('Source returned HTTP ' + response.status);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw Error('Source response too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function json(url, headers) {
  return JSON.parse((await request(url, headers)).toString());
}
async function fetchImage(url) {
  if (!safeImage(url)) throw Error('Unsupported artwork source.');
  const data = await request(url, {}, maxBytes);
  imageType(data);
  return data;
}
async function steam(q) {
  const result = await json(
    'https://store.steampowered.com/api/storesearch/?l=english&cc=US&term=' + encodeURIComponent(q),
  );
  return result.items
    .filter((x) => x.type === 'app' && Number.isSafeInteger(x.id))
    .slice(0, 7)
    .map((x) => ({
      title: x.name,
      source: 'Steam',
      url:
        'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/' +
        x.id +
        '/library_600x900.jpg',
    }));
}
async function wiki(q) {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: q + ' video game',
    gsrlimit: 8,
    prop: 'pageimages',
    piprop: 'original',
    pilicense: 'any',
    format: 'json',
  });
  const data = await json('https://en.wikipedia.org/w/api.php?' + params);
  return Object.values(data.query?.pages || {})
    .sort((a, b) => a.index - b.index)
    .filter(
      (x) =>
        x.original &&
        /\.(jpg|jpeg|png|webp)(\?|$)/i.test(x.original.source) &&
        x.original.width <= x.original.height * 1.35,
    )
    .map((x) => ({
      title: x.title.replace(/ \((?:\d{4} )?video game\)$/i, ''),
      source: 'Wikipedia',
      url: x.original.source,
      manualOnly: !/(cover|box[ _-]?art|boxshot)/i.test(x.original.source),
    }));
}
module.exports = function installCovers(app, helpers) {
  const {
    getLibrary,
    platformOf,
    systemOf,
    loadIndex,
    searchName,
    extractId,
    gridSearch,
    loadMap,
    findStore,
  } = helpers;
  const directory = path.join(__dirname, 'public', 'cover-picks');
  const manifest = path.join(__dirname, '.cover-picks.json');
  let picks = {};
  let storageError = false;
  try {
    if (fs.existsSync(manifest)) picks = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    if (!picks || typeof picks !== 'object' || Array.isArray(picks)) throw Error('Invalid manifest');
  } catch {
    picks = {};
    storageError = true;
    console.error('Cannot load .cover-picks.json. Existing selections left intact.');
  }
  const tickets = new Map();
  let job = null,
    mapCache;
  function readPick(key) {
    const record = picks[key];
    return record &&
      /^[a-f0-9]{64}\.(jpg|png|webp)$/.test(record.file) &&
      fs.existsSync(path.join(directory, record.file))
      ? record
      : null;
  }
  function save(keys, data, manual) {
    const file = digest(data) + '.' + imageType(data);
    fs.mkdirSync(directory, { recursive: true });
    if (!fs.existsSync(path.join(directory, file))) {
      const tmp = path.join(directory, '.' + crypto.randomUUID());
      fs.writeFileSync(tmp, data, { flag: 'wx' });
      fs.renameSync(tmp, path.join(directory, file));
    }
    const next = { ...picks };
    for (const key of keys) {
      if (manual || !readPick(key)?.manual) next[key] = { file, manual };
    }
    persist(next);
    return '/public/cover-picks/' + file;
  }
  function persist(next) {
    if (storageError)
      throw Error('Restore .cover-picks.json from backup and restart before saving changes.');
    const tmp = manifest + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 });
    fs.renameSync(tmp, manifest);
    for (const key of Object.keys(picks)) if (!next[key]) delete picks[key];
    Object.assign(picks, next);
  }
  function decorate(dir) {
    const first = dir.pkgs[0];
    const folderKey = digest(JSON.stringify(['folder', platformOf(first), first.root || dir.root]));
    dir.coverKey = folderKey;
    const folder = readPick(folderKey);
    if (folder) {
      dir.folderThumbUrl = '/public/cover-picks/' + folder.file;
      dir.hasPick = true;
    }
    for (const pkg of dir.pkgs) {
      pkg.coverKey = digest(JSON.stringify(['game', platformOf(pkg), pkg.relativePath || pkg.filepath]));
      pkg.coverQuery = searchName(pkg) || pkg.name;
      pkg.firstInFolder = pkg === first;
      const pick = readPick(pkg.coverKey);
      if (pick) {
        pkg.imgUrl = '/public/cover-picks/' + pick.file;
        pkg.hasPick = true;
      }
    }
    dir.folderFallbackThumbUrl = first.imgUrl || dir.folderFallbackThumbUrl;
    return dir;
  }
  function locate(type, key) {
    for (const dir of getLibrary(type)) {
      const pkg = dir.pkgs.find((x) => x.coverKey === key);
      if (pkg) return { dir, pkg };
    }
    throw Error('Game no longer in this library. Refresh the page.');
  }
  async function libretro(pkg, q) {
    const system = systemOf({ ...pkg, platform: platformOf(pkg) });
    if (!system) return [];
    const index = await loadIndex(system);
    const term = titleKey(q);
    const terms = term.split(' ');
    return index
      .filter((x) => terms.every((t) => x.key.includes(t)))
      .sort(
        (a, b) =>
          Number(b.key === term) - Number(a.key === term) ||
          helpers.regionScore(b.filename, pkg.name) - helpers.regionScore(a.filename, pkg.name) ||
          a.filename.length - b.filename.length,
      )
      .slice(0, 8)
      .map((x) => ({ source: 'Libretro', title: x.filename, match: x.key, url: x.url }));
  }
  async function exactId(pkg, q) {
    if (!['ps4', 'ps5'].includes(platformOf(pkg)) && !extractId(q)) return [];
    const id = extractId(q) || (q === pkg.coverQuery && (extractId(pkg.name) || extractId(pkg.root)));
    if (!id) return [];
    if (artwork[id]) return [{ ...artwork[id], source: 'PlayStation · ' + id, exact: true }];
    if (/^CUSA/.test(id)) {
      if (!mapCache || Date.now() > mapCache.until)
        mapCache = { until: Date.now() + 3600000, task: loadMap().catch(() => ({})) };
      const url = (await mapCache.task)[id];
      if (safeImage(url)) return [{ source: 'PS4 · ' + id, title: pkg.coverQuery, url, exact: true }];
    }
    if (/^(PPSA|CUSA)/.test(id)) {
      const result = await findStore(id);
      if (safeImage(result.url))
        return [{ title: pkg.coverQuery, source: 'PlayStation · ' + id, url: result.url, exact: true }];
    }
    return [];
  }
  async function candidates(pkg, q, automatic = false, skipId = false) {
    const direct = skipId ? [] : platformArtwork(pkg, q);
    if (automatic && direct.length) return direct;
    const key = titleKey(q);
    if (!key) return direct;
    const exactTask = exactId(pkg, q).catch(() => []);
    const exact = automatic ? await exactTask : [];
    if (automatic && exact.length) return exact;
    const localTask = libretro(pkg, q).catch(() => []);
    const local = automatic ? await localTask : [];
    const matches = (x) => !x.manualOnly && titleKey(x.match || x.title) === key;
    if (automatic && local.some(matches)) return local.filter(matches).slice(0, 3);
    const known = Object.values(artwork)
      .filter((x) => !automatic && titleKey(x.title).includes(key))
      .map((x) => ({ ...x, source: 'PlayStation' }));
    const sources = [
      exactTask,
      localTask,
      steam(q),
      wiki(q),
      gridSearch({ ...pkg, platform: platformOf(pkg), searchTitle: q }).then((x) =>
        x.url ? [{ title: q, source: 'SteamGridDB', url: x.url }] : [],
      ),
    ];
    const remote = (await Promise.allSettled(sources)).flatMap((x) =>
      x.status === 'fulfilled' ? x.value : [],
    );
    const unique = new Map();
    for (const item of [...direct, ...known, ...remote]) {
      if (!safeImage(item.url) || unique.has(item.url)) continue;
      if (automatic && !item.exact && !matches(item)) continue;
      if (
        automatic &&
        !item.exact &&
        ['ps1', 'ps2', 'retro'].includes(platformOf(pkg)) &&
        item.source === 'Steam'
      )
        continue;
      unique.set(item.url, item);
    }
    return [...unique.values()].sort((a, b) => Number(matches(b)) - Number(matches(a))).slice(0, 22);
  }
  const api = '/api/covers/';
  const wrap = (handler) => async (req, res) => {
    try {
      res.set('Cache-Control', 'no-store');
      await handler(req, res);
    } catch (error) {
      res.status(400).json({
        message: error.code
          ? 'Could not save artwork. Check the source volume permissions.'
          : error.message,
      });
    }
  };
  const consoleType = (req) => (req.query.console === 'ps5' ? 'ps5' : 'ps4');
  app.get(
    api + 'search',
    wrap(async (req, res) => {
      const query = String(req.query.q || '').trim();
      if (!query || query.length > 160) throw Error('Enter a title or ID up to 160 characters.');
      const { pkg } = locate(consoleType(req), req.query.game);
      const rows = await candidates(pkg, query);
      const results = rows.map(({ title, source, url }) => {
        const token = crypto.randomUUID();
        tickets.set(token, { url, game: pkg.coverKey, expires: Date.now() + 900000 });
        if (tickets.size > 1500) tickets.delete(tickets.keys().next().value);
        return { title, source, url, token };
      });
      res.json({ results });
    }),
  );
  app.post(
    api + 'pick',
    express.raw({ type: ['image/jpeg', 'image/webp', 'image/png'], limit: maxBytes }),
    wrap(async (req, res) => {
      const { pkg, dir } = locate(consoleType(req), req.query.game);
      const keys = [pkg.coverKey];
      if (req.query.folder === '1') keys.push(dir.coverKey);
      if (req.body?.reset === true) {
        const next = { ...picks };
        for (const key of keys) delete next[key];
        persist(next);
        return res.json({ reset: true });
      }
      let data = req.body;
      if (!Buffer.isBuffer(data)) {
        const ticket = tickets.get(req.body?.token);
        if (!ticket || ticket.game !== pkg.coverKey || ticket.expires < Date.now())
          throw Error('Search again to refresh these results.');
        data = await fetchImage(ticket.url);
      }
      res.json({ url: save(keys, data, true) });
    }),
  );
  async function run(state, items) {
    try {
      for (const { pkg, keys } of items) {
        if (state.stop) break;
        state.current = pkg.name;
        const available = keys.filter((k) => !readPick(k)?.manual);
        let status = 'protected';
        if (available.length) {
          status = 'unmatched';
          const options = await candidates(pkg, pkg.coverQuery, true).catch(() => []);
          for (const choice of options) {
            if (state.stop) break;
            let data;
            try {
              data = await loadChoice(choice);
            } catch {
              status = 'failed';
              continue;
            }
            if (state.stop) break;
            const targets = available.filter((k) => !readPick(k)?.manual);
            if (targets.length) {
              save(targets, data, false);
              status = 'updated';
            } else status = 'protected';
            break;
          }
        }
        if (state.stop) break;
        state[status]++;
        state.done++;
        if (status === 'failed' || status === 'unmatched') state.review.push(pkg.name);
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    } catch {
      state.error = 'Repair interrupted. Check storage permissions and retry.';
    } finally {
      state.running = false;
      state.current = '';
    }
  }
  app.get(api + 'repair', (_req, res) => res.set('Cache-Control', 'no-store').json(job || {}));
  app.post(
    api + 'repair',
    wrap(async (req, res) => {
      if (req.body?.stop === true) {
        if (job?.running) job.stop = true;
        return res.json(job || {});
      }
      if (job?.running) return res.status(409).json({ message: 'A repair is already running.' });
      const platform = req.body?.platform;
      if (!platforms.has(platform)) throw Error('Choose a platform.');
      const items = [];
      for (const dir of getLibrary(consoleType(req)))
        for (const pkg of dir.pkgs) {
          if (
            platform !== 'all' &&
            platformOf(pkg) !== platform &&
            !(platform === 'retro' && pkg.platform === 'retro')
          )
            continue;
          items.push({ pkg, keys: pkg.firstInFolder ? [pkg.coverKey, dir.coverKey] : [pkg.coverKey] });
        }
      job = {
        running: true,
        total: items.length,
        done: 0,
        updated: 0,
        protected: 0,
        unmatched: 0,
        failed: 0,
        review: [],
        current: '',
        stop: false,
      };
      res.json(job);
      void run(job, items);
    }),
  );
  function platformArtwork(pkg, q) {
    const platform = platformOf(pkg);
    if (!['ps3', 'switch'].includes(platform)) return [];
    const fallback = q === pkg.coverQuery || q === pkg.searchTitle;
    const source = [q, ...(fallback ? [pkg.name, pkg.root, pkg.ps3Serial] : [])].join(' ');
    const pattern =
      platform === 'ps3'
        ? /(?:^|[^a-z0-9])((?:NP[A-Z]{2}|B[CL][A-Z]{2})[-_ ]?\d{5})(?!\d)/gi
        : /(?:^|[^a-f0-9])(0100[a-f0-9]{12})(?![a-f0-9])/gi;
    const ids = new Set(
      Array.from(source.matchAll(pattern), (m) => m[1].toUpperCase().replace(/[-_ ]/g, '')),
    );
    if (ids.size !== 1) return [];
    const [id] = ids;
    const result = (source, url) => ({ title: q || id, source: source + ' · ' + id, url, exact: true });
    if (platform === 'switch') return [result('Nlib', 'https://api.nlib.cc/nx/' + id + '/icon/512')];
    const options = [
      result(
        'aldostools',
        'https://raw.githubusercontent.com/aldostools/Resources/main/COV/' + id + '.JPG',
      ),
    ];
    if (id.startsWith('B'))
      options.push(
        result(
          'GameTDB',
          'https://art.gametdb.com/ps3/cover/' +
            ({ U: 'US', J: 'JA', E: 'EN' }[id[2]] || 'EN') +
            '/' +
            id +
            '.jpg',
        ),
      );
    return options;
  }
  // Many DLC packages share a title. Keep a bounded cache of validated artwork.
  const recent = new Map();
  async function loadChoice(choice) {
    const old = recent.get(choice.url);
    if (old && old.until > Date.now()) return old.bytes;
    const bytes = await fetchImage(choice.url);
    if (bytes.length <= 512 * 1024) {
      if (recent.size >= 24) recent.delete(recent.keys().next().value);
      recent.set(choice.url, { bytes, until: Date.now() + 300000 });
    }
    return bytes;
  }
  async function automaticCover(item) {
    const direct = platformArtwork(item, item.searchTitle);
    let error;
    async function first(options) {
      for (const choice of options) {
        try {
          return { ...choice, bytes: await loadChoice(choice) };
        } catch (e) {
          error = choice.source + ' — ' + e.message;
        }
      }
    }
    const match = await first(direct);
    if (match) return match;
    const options = await candidates(item, item.searchTitle, true, true);
    return (
      (await first(options.slice(0, 4))) || { url: null, reason: error || 'No exact artwork match' }
    );
  }

  return { decorate, automaticCover };
};
