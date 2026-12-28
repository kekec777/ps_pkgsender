'use strict';
const fs = require('node:fs');
const path = require('node:path');
module.exports = function libraryPaths(app, defaults, busy, onChange) {
  const file = path.join(__dirname, '.library-paths.json');
  const current = { ...defaults };
  function validate(key, value, roots = current) {
    if (!['ps4', 'ps5'].includes(key)) return validatePath(key, value, roots);
    const folders = Array.isArray(value) ? value : [value];
    if (!folders.length || folders.length > 16) throw Error('Choose between 1 and 16 scan paths.');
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
        native ? 'Use a scan path such as /user/app or /mnt/ext1/user/app.' :
          'Use a dedicated game folder such as /data/emulator/games or /mnt/usb0/library/games.',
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
  if (fs.existsSync(file)) {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    // Validate the final configuration together, even if a former default has been reused.
    const restored = { ...defaults, ...saved };
    for (const [key, value] of Object.entries(saved)) current[key] = validate(key, value, restored);
  }
  onChange(current);
  app.post('/api/library/:key/path', (req, res) => {
    const key = req.params.key;
    if (!req.is('application/json')) return res.sendStatus(415);
    if (busy()) return res.status(409).json({ message: 'Wait for the send queue to finish.' });
    let folder;
    try {
      folder = validate(key, req.body?.folder);
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
    if (JSON.stringify(req.body.previous) !== JSON.stringify(current[key]))
      return res.status(409).json({ message: 'Settings changed. Reload this page.' });
    try {
      const next = { ...current, [key]: folder };
      fs.writeFileSync(
        file + '.tmp',
        JSON.stringify(
          Object.fromEntries(
            Object.entries(next).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(defaults[k])),
          ),
        ),
        { mode: 0o600 },
      );
      fs.renameSync(file + '.tmp', file);
      current[key] = folder;
      onChange(current);
      res.json({ folder });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: 'Cannot save paths. Check the container’s src permissions.' });
    }
  });
  return { current, defaults };
};
