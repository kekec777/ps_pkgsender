'use strict';
const path = require('node:path');
function serial(name) {
  const ids = new Set(
    Array.from(
      name
        .toUpperCase()
        .matchAll(/(?:^|[^A-Z0-9])((?:NP[A-Z]{2}|B[CL][A-Z]{2}|[A-Z]{5})[-_ ]?\d{4,5})(?!\d)/g),
      (m) => m[1].replace(/[-_ ]/g, ''),
    ).filter((id) => id.length === 9),
  );
  return ids.size === 1 ? [...ids][0] : '';
}
function kind(game) {
  if (game.type === 'Disc') return '';
  const name = game.name.replace(/\.pkg$/i, '').replace(/_/g, ' ');
  if (/\b(?:patch|update|upd|A\d{4}[- ]V\d{4}|v\d+(?:[. ]\d+)+)\b/i.test(name)) return 'Update';
  if (/\b(?:dlc\d*|add[ -]?ons?|online pass|season pass|expansion)\b/i.test(name)) return 'DLC';
  return '';
}
function group(games) {
  const used = new Set();
  const byId = new Map();
  for (const game of games) {
    game.serial = serial(game.name);
    game.extra = kind(game);
    if (!game.serial || game.warning) continue;
    if (!byId.has(game.serial)) byId.set(game.serial, []);
    byId.get(game.serial).push(game);
  }
  function attach(base, items) {
    if (!items.length) return;
    const parts = base.parts || [{ ...base }];
    const rank = { Part: 0, Update: 1, DLC: 2 };
    base.bundleTitle ||= base.type === 'Disc' ? base.name : path.parse(base.name).name;
    base.parts = parts.concat(
      items
        .sort((a, b) =>
          a.extra === b.extra
            ? a.name.localeCompare(b.name, 'en', { numeric: true })
            : rank[a.extra] - rank[b.extra],
        )
        .flatMap((item) => (item.parts || [item]).map((p) => ({ ...p, extra: item.extra }))),
    );
    items.forEach((item) => used.add(item));
  }
  for (const items of byId.values()) {
    const bases = items.filter((g) => !g.extra);
    const episodes = bases.map((game) => ({ game, episode: game.name.match(/^(.*?)_EP(\d+)_/i) }));
    if (
      bases.length > 1 &&
      episodes.every((e) => e.episode && e.episode[1] === episodes[0].episode[1])
    ) {
      episodes.sort((a, b) => Number(a.episode[2]) - Number(b.episode[2]));
      if (episodes.every((e, i) => Number(e.episode[2]) === i + 1)) {
        const first = episodes[0].game;
        first.bundleTitle = episodes[0].episode[1];
        first.parts = episodes.map((e) => ({ ...e.game }));
        episodes.slice(1).forEach((e) => used.add(e.game));
        attach(
          first,
          items.filter((g) => g.extra),
        );
        continue;
      }
    }
    // A bare title with numbered companions is the base. Never pick an arbitrary DLC as a game.
    const primary = bases.filter(
      (g) => g.type === 'Disc' || g.parts || !/(?:[ _-]\d{2,3}| \(\d+\))\.pkg$/i.test(g.name),
    );
    if (primary.length === 1) {
      const base = primary[0];
      for (const g of bases) if (g !== base) g.extra = 'Part';
      attach(
        base,
        items.filter((g) => g.extra),
      );
    } else if (!primary.length && bases.length > 1) {
      const sorted = bases.map((game) => ({
        game,
        m: game.name.match(/^(.*?)(?: (\d{2})| \((\d+)\))\.pkg$/i),
      }));
      if (sorted.every((x) => x.m && x.m[1] === sorted[0].m[1])) {
        sorted.sort((a, b) => Number(a.m[2] || a.m[3]) - Number(b.m[2] || b.m[3]));
        if (sorted.every((x, i) => Number(x.m[2] || x.m[3]) === i + (x.m[3] ? 1 : 0))) {
          const base = sorted[0].game;
          base.bundleTitle = sorted[0].m[1];
          base.parts = sorted.map((x) => ({ ...x.game }));
          sorted.slice(1).forEach((x) => used.add(x.game));
          attach(
            base,
            items.filter((g) => g.extra),
          );
        }
      }
    }
  }
  const clean = (s) =>
    s
      .replace(/\.pkg$/i, '')
      .replace(/\b(?:dlc|patch|update)\b.*$/i, '')
      .replace(/[^a-z0-9]/gi, '')
      .toLowerCase();
  for (const item of games) {
    if (item.serial || !item.extra || used.has(item) || item.warning) continue;
    const bases = games.filter(
      (g) =>
        !g.extra &&
        !g.warning &&
        !used.has(g) &&
        clean(g.name.replace(g.serial || '', '')) === clean(item.name),
    );
    if (bases.length === 1) attach(bases[0], [item]);
  }
  return games.filter((g) => !used.has(g));
}
module.exports = { group, serial };
