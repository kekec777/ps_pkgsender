// Explicit exceptions from the local library. Each URL is the MASTER artwork on
// the listed PlayStation Store concept page. Cache separately from legacy files.
const artwork = {
  PPSA03527: {
    title: 'Grand Theft Auto III',
    concept: '10003550',
    url: 'https://image.api.playstation.com/vulcan/ap/rnd/202110/2215/iy50r1frZdOm5qpQyI1pSslj.png',
  },
  PPSA03524: {
    title: 'Grand Theft Auto San Andreas',
    concept: '10003552',
    url: 'https://image.api.playstation.com/vulcan/ap/rnd/202110/2814/4adJ0gjnFRysR59iJSZJFQ1J.png',
  },
  PPSA03530: {
    title: 'Grand Theft Auto Vice City',
    concept: '10003551',
    url: 'https://image.api.playstation.com/vulcan/ap/rnd/202110/2814/rJUoz79dvG3GCWSe9pFewZtz.png',
  },
};

function titleKey(text) {
  return String(text || '')
    .replace(/[™®©]/g, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^gta\b/, 'grand theft auto')
    .replace(/^grand theft auto 3\b/, 'grand theft auto iii')
    .replace(/ the definitive edition$/, '');
}

// Only examine artwork fields belonging to the matching record. A nested
// recommendation, bundle, or search result needs its own identity check.
function storeArtwork(data, { id, title }) {
  const wanted = titleKey(title);
  function visit(record) {
    if (!record || typeof record !== 'object') return null;
    const identifiers = [record.id, record.titleId, record.contentId, record.productId]
      .filter((x) => typeof x === 'string')
      .map((x) => x.toUpperCase());
    const matchesId =
      id &&
      identifiers.some(
        (x) => x === id || (/^(PPSA|CUSA)\d{5}$/.test(id) && x.split(/[^A-Z0-9]+/).includes(id)),
      );
    const name = titleKey(record.name || record.title || record.displayName);
    if (matchesId || (!id && wanted && name === wanted)) {
      for (const key of [
        'cover',
        'coverUrl',
        'images',
        'image',
        'imageUrl',
        'thumbnailUrl',
        'thumbnail',
        'media',
      ]) {
        for (const entry of [record[key]].flat()) {
          if (entry?.role && !/^(master|cover|box_art|icon|portrait)$/i.test(entry.role)) continue;
          const url = typeof entry === 'string' ? entry : entry?.url || entry?.src;
          if (typeof url !== 'string') continue;
          try {
            const parsed = new URL(url);
            if (
              parsed.protocol === 'https:' &&
              /(^|\.)playstation\.(com|net)$/.test(parsed.hostname) &&
              /\.(jpg|jpeg|png|webp)$/i.test(parsed.pathname)
            )
              return url;
          } catch {}
        }
      }
    }
    for (const child of Object.values(record)) {
      const match = visit(child);
      if (match) return match;
    }
    return null;
  }
  return visit(data);
}

function serialMatches(html, title) {
  const key = titleKey(title);
  if (!key) return [];
  const matches = new Set();
  for (const link of html.matchAll(/<a\b[^>]*?\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    if (titleKey(link[2].replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&')) !== key) continue;
    try {
      const url = new URL(link[1], 'https://serialstation.com');
      if (url.origin === 'https://serialstation.com' && /^\/(titles|games)\//.test(url.pathname))
        matches.add(url.href);
    } catch {}
  }
  return [...matches];
}

module.exports = { artwork, storeArtwork, serialMatches, titleKey };
