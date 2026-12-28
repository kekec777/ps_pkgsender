'use strict';
module.exports = function platformTitle(pkg, clean) {
  const ps3 = pkg.platform === 'ps3';
  const suffix = ps3
    ? /(?:^|[^a-z0-9])(?:NP[A-Z]{2}|B[CL][A-Z]{2}|SLUS|SCUS|SLES|SCES)[-_ ]?\d{5}(?!\d).*/i
    : /(?:^|[^a-f0-9])0100[a-f0-9]{12}(?![a-f0-9]).*/i;
  function title(value) {
    const original = String(value || '')
      .replace(/\.(pkg|nsp|xci|nsz|xcz)$/i, '')
      .replace(/_/g, ' ');
    return clean(
      original
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(suffix, ' ')
        .replace(/\(nsw2u[^)]*\)|\bNSW-[-a-z0-9]+$/gi, ' ')
        .replace(/\b(?:patch|dlc|update|online pass)\b.*$/i, ' '),
    )
      .replace(/[\s.-]+$/, '')
      .trim();
  }
  return title(pkg.displayName || pkg.name) || title(pkg.root) || '';
};
