'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const file = path.join(__dirname, '.service-links.json');
const defaults = [
  ['PLDMGR', 'http://{ps5}:8084/', 'Payload Manager web UI on port 8084.', 'list-check'],
  ['RetroArch WebUI', 'http://{ps5}:6769/', 'RetroArch remote/web interface on port 6769.', 'gamepad'],
  ['PS5 File WebUI', 'http://{ps5}:8888/', 'PS5 file web UI manager on port 8888.', 'folder-open'],
  ['PS5Upload', '/ps5upload', 'Integrated PS5Upload web UI through PKG Sender.', 'upload'],
].map(([name, url, description, icon]) => ({ name, url, description, icon }));
function validate(link) {
  const { name, url, description, icon } = link;
  if (
    ![name, url, description].every((v) => typeof v === 'string' && v === v.trim()) ||
    !name ||
    name.length > 80 ||
    description.length > 240 ||
    !url ||
    url.length > 2048
  )
    throw Error('Check the link name, URL and description.');
  if (
    ![
      'list-check',
      'gamepad',
      'folder-open',
      'upload',
      'link',
      'globe',
      'server',
      'house',
      'gear',
      'download',
      'tv',
      'code',
    ].includes(icon)
  )
    throw Error('Choose a listed icon.');
  if (/[\s\\\x00-\x1f]/.test(url) || !/^(https?:\/\/[^/]|\/(?!\/))/i.test(url))
    throw Error('Use an HTTP or HTTPS address or a local path starting with /.');
  if (/[{}]/.test(url) && !/^https?:\/\/\{ps5\}(?::\d+)?(?:[/?#][^{}]*)?$/i.test(url))
    throw Error('Use {ps5} in place of the host.');
  const parsed = new URL(url.replace(/\{ps5\}/i, 'console.local'), 'http://sender.local');
  if (parsed.username || parsed.password || !['https:', 'http:'].includes(parsed.protocol))
    throw Error('Use a web address without embedded credentials.');
  return { name, url, description, icon };
}
function read() {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { version: data.version, links: data.links.map(validate) };
  } catch (e) {
    if (e.code === 'ENOENT') return { version: 'initial', links: defaults };
    throw e;
  }
}
module.exports = (app) => {
  const endpoint = '/api/ps5/links';
  app.get(endpoint, (req, res) => {
    try {
      res.set('Cache-Control', 'no-store').json(read());
    } catch {
      res.status(500).json({ message: 'Cannot read saved links. Check .service-links.json.' });
    }
  });
  app.put(endpoint, (req, res) => {
    if (!req.is('application/json') || req.headers['sec-fetch-site'] === 'cross-site')
      return res.sendStatus(415);
    try {
      const { links, version } = req.body;
      if (!Array.isArray(links) || links.length > 200) throw Error('Up to 200 links are supported.');
      const data = { version: crypto.randomUUID(), links: links.map(validate) };
      if (version !== read().version)
        return res
          .status(409)
          .json({ message: 'Links changed in another tab. Reload before editing again.' });
      fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2), { mode: 0o600 });
      fs.renameSync(file + '.tmp', file);
      res.json(data);
    } catch (e) {
      res
        .status(400)
        .json({ message: e.code ? 'Unable to save links. Check src write permissions.' : e.message });
    }
  });
};
