'use strict';
const fs = require('node:fs');
const path = require('node:path');
module.exports = function libraryPaths(app, defaults, busy, onChange, formats) {
  const file = path.join(__dirname, '.library-paths.json');
  const current = { ...defaults };
  function validate(key, value, roots = current) {
    if (!['ps4', 'ps5'].includes(key)) return validatePath(key, value, roots);
    const folders = Array.isArray(value) ? value : [value];
    if (!folders.length || folders.length > 64) throw Error('Choose between 1 and 64 scan paths.');
    const clean = folders.map((folder) => validatePath(key, folder, roots));
    if (new Set(clean).size !== clean.length) throw Error('Remove duplicate scan paths.');
    return clean;
  }
  function validatePath(key, value, roots) {
    if (!Object.hasOwn(defaults, key) || typeof value !== 'string')
      throw Error('Unknown library or path.');
    const folder = value.trim().replace(/\/+$/, '');
    const native = ['ps4', 'ps5'].includes(key);
    if (
      folder !== defaults[key] &&
      (folder.length > 240 ||
        (!/^\/(?:data|mnt\/usb\d+)\/[^/]+\/[^/]+/.test(folder) &&
          !(native && /^\/(?:mnt\/ext\d+\/)?user\/app$/.test(folder))) ||
        folder
          .split('/')
          .slice(1)
          .some(
            (part) =>
              !part ||
              part === '.' ||
              part === '..' ||
              part.trim() !== part ||
              /[\\:\x00-\x1f]/.test(part),
          ) ||
        /^\/data\/homebrew\/[^/]+$/i.test(folder))
    )
      throw Error(
        native
          ? 'Use a scan path such as /user/app or /mnt/ext1/user/app.'
          : 'Use a dedicated game folder such as /data/emulator/games or /mnt/usb0/library/games.',
      );
    if (!native)
      for (const other of ['ps3', 'retro', 'switch']) {
        const root = roots[other];
        if (
          other !== key &&
          ((folder + '/').startsWith(root + '/') || (root + '/').startsWith(folder + '/'))
        )
          throw Error('Choose a separate folder for each library.');
      }
    return folder;
  }
  function initial(key, folder) {
    if (Array.isArray(folder))
      return folder.map((path) => ({ system: key.toUpperCase(), path, extensions: ['.pkg'] }));
    if (key === 'ps3') {
      const base = folder.endsWith('/rpcs3/games')
        ? path.dirname(folder)
        : '/data/homebrew/PPSA99303/rpcs3';
      return [
        { system: 'PS5SX3', path: base + '/dev_hdd0/game', extensions: ['.bin', '.enc', '.pbp'] },
        { system: 'PS3 discs', path: folder, extensions: ['.bin', '.enc', '.pbp'] },
      ];
    }
    return [{ system: key === 'retro' ? 'Retro' : 'Switch', path: folder, extensions: formats[key] }];
  }
  const rules = {},
    presets = {};
  function normalize(key, input, roots) {
    if (!Array.isArray(input) || !input.length || input.length > 64)
      throw Error('Use 1 to 64 scan paths.');
    const seen = new Set();
    return input.map((entry) => {
      const system = String(entry?.system ?? '').trim();
      if (!system || system.length > 64 || /[\x00-\x1f]/.test(system))
        throw Error('Enter a system name for each path.');
      const folder = validatePath(key, entry.path, roots);
      if (seen.has(folder)) throw Error('Combine extensions for duplicate scan paths.');
      seen.add(folder);
      const extensions = [
        ...new Set(
          (Array.isArray(entry.extensions) ? entry.extensions.join(',') : String(entry.extensions || ''))
            .split(',')
            .map((ext) => ext.trim().toLowerCase())
            .filter(Boolean)
            .map((ext) => (ext.startsWith('.') ? ext : '.' + ext)),
        ),
      ];
      if (
        !extensions.length ||
        extensions.length > 256 ||
        extensions.some((ext) => !/^\.[a-z0-9][a-z0-9_-]{0,15}$/.test(ext))
      )
        throw Error('Enter comma-separated extensions such as .iso,.cue.');
      return { system, path: folder, extensions };
    });
  }
  let stored = {};
  if (fs.existsSync(file)) {
    const { scanRules = {}, ...saved } = JSON.parse(fs.readFileSync(file, 'utf8'));
    stored = scanRules;
    // Validate the final configuration together, even if a former default has been reused.
    const restored = { ...defaults, ...saved };
    for (const [key, value] of Object.entries(saved)) current[key] = validate(key, value, restored);
  }
  for (const key of Object.keys(defaults)) {
    presets[key] = initial(key, defaults[key]);
    rules[key] = normalize(key, stored[key] || initial(key, current[key]), current);
  }
  onChange(current);
  app.post('/api/library/:key/path', (req, res) => {
    const key = req.params.key;
    if (!req.is('application/json')) return res.sendStatus(415);
    if (busy()) return res.status(409).json({ message: 'Wait for the send queue to finish.' });
    let folder, entries;
    try {
      if (!Object.hasOwn(defaults, key)) throw Error('Unknown library.');
      const native = Array.isArray(defaults[key]);
      entries = normalize(key, req.body?.rules, current);
      folder = native ? entries.map((e) => e.path) : validate(key, req.body?.folder);
      if (!native) {
        const proposed = { ...current, [key]: folder };
        for (const other of ['ps3', 'retro', 'switch']) {
          if (other === key) continue;
          for (const row of rules[other]) {
            validatePath(other, row.path, proposed);
            if (
              entries.some(
                (e) =>
                  (e.path + '/').startsWith(row.path + '/') || (row.path + '/').startsWith(e.path + '/'),
              )
            )
              throw Error('Scan paths must be separate from the ' + other + ' library.');
          }
        }
      }
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
    if (
      JSON.stringify(req.body.previous) !== JSON.stringify(current[key]) ||
      JSON.stringify(req.body.previousRules) !== JSON.stringify(rules[key])
    )
      return res.status(409).json({ message: 'Settings changed. Reload this page.' });
    try {
      const next = { ...current, [key]: folder };
      fs.writeFileSync(
        file + '.tmp',
        JSON.stringify({
          scanRules: { ...rules, [key]: entries },
          ...Object.fromEntries(
            Object.entries(next).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(defaults[k])),
          ),
        }),
        { mode: 0o600 },
      );
      fs.renameSync(file + '.tmp', file);
      current[key] = folder;
      rules[key] = entries;
      onChange(current);
      res.json({ folder, rules: entries });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: 'Cannot save paths. Check the container’s src permissions.' });
    }
  });
  return { current, defaults, rules, presets };
};
