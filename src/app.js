const express = require('express');
const morgan = require('morgan');
const mustacheExpress = require('mustache-express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const net = require('net');
const { execFile } = require('child_process');
const filesizeModule = require('filesize');
const formatFileSize = typeof filesizeModule === 'function' ? filesizeModule : filesizeModule.filesize;

function formatDashboardSize(bytes) {
  const value = Number(bytes || 0);
  const abs = Math.abs(value);
  const units = [
    { label: 'TB', size: 1024 ** 4 },
    { label: 'GB', size: 1024 ** 3 },
    { label: 'MB', size: 1024 ** 2 },
    { label: 'KB', size: 1024 }
  ];

  const unit = units.find((item) => abs >= item.size) || { label: 'B', size: 1 };

  if (unit.label === 'B') {
    return `${value} B`;
  }

  const amount = value / unit.size;
  return `${amount.toFixed(2)} ${unit.label}`;
}


const port = Number(process.env.PORT || 7777);
const ps4PkgPath = path.resolve(
  process.env.PS4_PKG_DIR || process.env.PKG_DIR || process.env.STATIC_FILES || './PS4Games'
);
const ps5PkgPath = path.resolve(
  process.env.PS5_PKG_DIR || './PS5Games'
);
const ps2GamePath = path.resolve(
  process.env.PS2_GAME_DIR || process.env.PS2_GAMES_DIR || './PS2Games'
);
const ps1GamePath = path.resolve(
  process.env.PS1_GAME_DIR || process.env.PS1_GAMES_DIR || './PS1Games'
);
const retroGamePath = path.resolve(
  process.env.RETRO_GAME_DIR || process.env.RETRO_GAMES_DIR || './Retro'
);
const retroRemoteRoot = String(process.env.RETRO_REMOTE_ROOT || '/data/homebrew/PPSA99169/ROMS').replace(/\/+$/, '') || '/data/homebrew/PPSA99169/ROMS';
const ps2GameRemoteRoot = String(process.env.PS2_GAME_REMOTE_ROOT || '/data/PCSX2/games').replace(/\/+$/, '') || '/data/PCSX2/games';
const pcsx2BiosRemoteDir = String(process.env.PCSX2_BIOS_REMOTE_DIR || '/data/PCSX2/bios').replace(/\/+$/, '') || '/data/PCSX2/bios';
const ps5sx2UploadLimit = process.env.PS5SX2_UPLOAD_LIMIT || process.env.PCSX2_UPLOAD_LIMIT || '2gb';
const ps5sx2UploadTempDir = path.resolve(
  process.env.PS5SX2_UPLOAD_TMP || path.join(__dirname, 'public', 'ps5sx2-upload-tmp')
);
const pcsx2BiosExtensions = (process.env.PCSX2_BIOS_EXTENSIONS || '.bin,.rom,.erom,.nvm,.mec,.zip,.txt')
  .split(',')
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);
const ps2GameExtensions = (process.env.PS2_GAME_EXTENSIONS || '.iso,.chd,.cso,.bin,.img,.mdf,.nrg,.gz')
  .split(',')
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);
const ps1GameExtensions = (process.env.PS1_GAME_EXTENSIONS || '.cue,.chd,.pbp,.iso,.bin,.img,.mdf,.ccd,.m3u,.toc,.ecm,.zip,.7z')
  .split(',')
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);
const retroGameExtensions = (process.env.RETRO_GAME_EXTENSIONS || '.zip,.7z,.nes,.fds,.sfc,.smc,.fig,.gb,.gbc,.gba,.n64,.z64,.v64,.md,.smd,.gen,.sms,.gg,.32x,.pce,.sgx,.ws,.wsc,.ngp,.ngc,.a26,.a52,.a78,.lnx,.j64,.rom,.col,.int,.vec,.dsk,.tap,.tzx,.z80,.uae,.adf,.ipf,.lha,.cue,.chd,.iso,.cso,.pbp,.bin,.img,.m3u,.nds,.3ds,.cia,.dol,.gcm,.rvz,.wad,.wbfs,.cdi,.gdi,.elf,.doom,.p8,.tic')
  .split(',')
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);
const switchGamePath = path.resolve(
  process.env.SWITCH_GAME_DIR || process.env.NINTENDO_SWITCH_GAME_DIR || './SwitchGames'
);
const switchGameRemoteRoot = String(process.env.SWITCH_GAME_REMOTE_ROOT || process.env.PROSPEROEDEN_ROMS_DIR || '/data/prosperoeden/roms').replace(/\/+$/, '') || '/data/prosperoeden/roms';
const switchGameExtensions = (process.env.SWITCH_GAME_EXTENSIONS || '.nsp,.xci,.nsz,.xcz')
  .split(',')
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);
const prosperoEdenRoot = String(process.env.PROSPEROEDEN_ROOT || '/data/prosperoeden').replace(/\/+$/, '') || '/data/prosperoeden';
const prosperoEdenUploadLimit = process.env.PROSPEROEDEN_UPLOAD_LIMIT || '8gb';
const prosperoEdenUploadTempDir = path.resolve(
  process.env.PROSPEROEDEN_UPLOAD_TMP || path.join(__dirname, 'public', 'prosperoeden-upload-tmp')
);
const prosperoEdenFolders = {
  keys: String(process.env.PROSPEROEDEN_KEYS_DIR || `${prosperoEdenRoot}/keys`).replace(/\/+$/, ''),
  firmware: String(process.env.PROSPEROEDEN_FIRMWARE_DIR || `${prosperoEdenRoot}/firmware`).replace(/\/+$/, ''),
  updates: String(process.env.PROSPEROEDEN_UPDATES_DIR || `${prosperoEdenRoot}/updates`).replace(/\/+$/, ''),
  mods: String(process.env.PROSPEROEDEN_MODS_DIR || `${prosperoEdenRoot}/mods`).replace(/\/+$/, '')
};

// Backward-compatible name used by old helper functions and logs.
const staticFilesPath = ps4PkgPath;
const localIp = process.env.LOCALIP || 'localhost';
const publicBaseUrl = String(process.env.PUBLIC_BASE_URL || `http://${localIp}:${port}`).replace(/\/$/, '');
const ps5UploadPort = Number.parseInt(process.env.PS5UPLOAD_WEB_PORT || '19113', 10);
const ps5UploadWebUrl = String(process.env.PS5UPLOAD_WEB_URL || `http://${localIp}:${ps5UploadPort}`).replace(/\/$/, '');
const ps5UploadInternalUrl = String(process.env.PS5UPLOAD_INTERNAL_URL || `http://127.0.0.1:${ps5UploadPort}`).replace(/\/$/, '');
const ps5UploadPkgHostIp = process.env.PS5UPLOAD_PKG_HOST_IP || localIp;
const ps5InstallMode = String(process.env.PS5_INSTALL_MODE || 'ps5upload').toLowerCase();
const ps5UploadRuntimePort = Number.parseInt(process.env.PS5UPLOAD_RUNTIME_PORT || '9120', 10);
const ps5UploadInstallPollMs = Number.parseInt(process.env.PS5UPLOAD_INSTALL_POLL_MS || '2500', 10);
const ps5UploadInstallTimeoutMs = Number.parseInt(process.env.PS5UPLOAD_INSTALL_TIMEOUT_MS || String(12 * 60 * 60 * 1000), 10);


let currentPS5ipadr = process.env.PS5IP || process.env.PS5_HOST || '';
const ps5ElfPort = Number.parseInt(process.env.PS5_ELF_PORT || '9021', 10);
const ps5DpiPort = Number.parseInt(process.env.PS5_DPI_PORT || '9090', 10);
const ps5DpiWebPort = Number.parseInt(process.env.PS5_DPI_WEB_PORT || '12800', 10);
const ps5TcpTimeoutMs = Number.parseInt(process.env.PS5_TCP_TIMEOUT_MS || '30000', 10);
const installQueueDelayMs = Number.parseInt(process.env.INSTALL_QUEUE_DELAY_MS || '5000', 10);

let installQueue = [];
let installQueueProcessing = false;
let installQueueSeq = 0;

const ps5RelapseDir = path.resolve(
  process.env.PS5_RELAPSE_DIR || path.join(__dirname, 'public', 'ps5-relapse')
);
const ps5PayloadDir = path.resolve(
  process.env.PS5_PAYLOAD_DIR || path.join(__dirname, 'public', 'ps5-payloads')
);
const ps5HomebrewDir = path.resolve(
  process.env.PS5_HOMEBREW_DIR || path.join(__dirname, 'public', 'ps5-homebrew')
);
const ps5HomebrewArchiveDir = path.join(ps5HomebrewDir, 'archives');
const ps5HomebrewAppsDir = path.join(ps5HomebrewDir, 'apps');
// Durable server-side copies of standalone .exfat files, independent of PS5 availability.
const ps5HomebrewExfatDir = path.join(ps5HomebrewDir, 'exfat');
const ps5HomebrewTmpDir = path.join(ps5HomebrewDir, 'tmp');
const ps5FtpPort = Number.parseInt(process.env.PS5_FTP_PORT || '1337', 10);
const ps5HomebrewRemoteRoot = process.env.PS5_HOMEBREW_REMOTE_ROOT || '/data/homebrew';
const ps5HomebrewSourcesFile = path.join(ps5HomebrewDir, '.homebrew-sources.json');
const homebrewReleaseCache = new Map();
const ps5HomebrewDeployMethod = String(process.env.PS5_HOMEBREW_DEPLOY_METHOD || 'ps5upload').toLowerCase();
const ps5PayloadManagerPort = Number.parseInt(process.env.PS5_PAYLOAD_MANAGER_PORT || '8084', 10);
const ps5PayloadManagerRemoteDir = process.env.PS5_PAYLOAD_MANAGER_REMOTE_DIR || '/data/pldmgr/payloads';
const ps5PayloadManagerAutoSync = String(process.env.PS5_PAYLOAD_MANAGER_AUTO_SYNC || 'true').toLowerCase() !== 'false';

const ps5FtpTimeoutMs = Number.parseInt(process.env.PS5_FTP_TIMEOUT_MS || '120000', 10);
const coverImagesPath = path.join(__dirname, 'public', 'images');
const thumbnailImagesPath = path.join(__dirname, 'public', 'thumbnail');
const coverMapUrl = process.env.COVER_MAP_URL || 'https://raw.githubusercontent.com/hmn/ps4-imagemap/master/games.json';
const coverStoreRegions = (process.env.COVER_STORE_REGIONS || 'DK/da,GB/en,US/en,DE/de,SE/sv,NO/no')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);
const coverSearchRegions = (process.env.COVER_SEARCH_REGIONS || process.env.COVER_STORE_REGIONS || 'DK/da,GB/en,US/en,DE/de,SE/sv,NO/no')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);
const coverEnableOrbisPatches = String(process.env.COVER_ENABLE_ORBISPATCHES || 'true').toLowerCase() === 'true';
// Multiplatform cover sources. Libretro needs no key; SteamGridDB uses your own API key.
const coverLibretroEnabled = String(process.env.COVER_LIBRETRO_ENABLED || 'true').toLowerCase() !== 'false';
const coverLibretroTimeoutMs = Number.parseInt(process.env.COVER_LIBRETRO_TIMEOUT_MS || '15000', 10);
const coverLibretroBaseUrl = 'https://thumbnails.libretro.com';
const coverSteamGridDbApiKey = String(process.env.STEAMGRIDDB_API_KEY || process.env.COVER_STEAMGRIDDB_API_KEY || '').trim();
const coverLibretroIndexCache = new Map();
const coverSteamGridDbCache = new Map();

function encodePublicImageUrl(folder, filename) {
  return `/public/${encodeURIComponent(folder)}/${String(filename)
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;
}

function safeFileBase(value) {
  return String(value || 'folder')
    .trim()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 180) || 'folder';
}

function cleanGameTitle(value) {
  return String(value || '')
    .replace(/\.[^.]+$/, '')
    .replace(/_/g, ' ')
    .replace(/\./g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(CUSA\d{5}|SLUS\d{5}|SCUS\d{5}|SCES\d{5}|SLES\d{5})\b/gi, ' ')
    .replace(/\b[A-Z]{2}\d{4}-[A-Z0-9_-]+_00-[A-Z0-9_]+\b/gi, ' ')
    .replace(/\b(v|ver|version)?\s*\d+(\.\d+)+\b/gi, ' ')
    .replace(/\b(BACKPORT|OPOISSO\d+|DUPLEX|FUGAZI|PS4|PKG|A0100|V0100|STORE|TOOLS)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}


function normalizeSearchTitle(value) {
  const words = String(value || '')
    .replace(/[-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

  const normalized = [];
  const seen = new Set();

  for (const word of words) {
    const key = word.toLowerCase();

    if (!seen.has(key)) {
      normalized.push(word);
      seen.add(key);
    }
  }

  return normalized.join(' ');
}


const coverTitleAliases = {
  CUSA00667: 'SingStar Mega Hits',
  CUSA00501: 'SingStar Ultimate Party',
  SCUS97399: 'God of War',
  SCES54206: 'God of War II',
  SLUS22184: 'Resident Evil Code Veronica X',
  CUSA00667: 'SingStar Mega Hits',
  CUSA00501: 'SingStar Ultimate Party'
};

function romanizeTitleNumber(value) {
  return String(value || '')
    .replace(/\bGod\s*Of\s*War\s*2\b/gi, 'God of War II')
    .replace(/\bGod\s*Of\s*War2\b/gi, 'God of War II')
    .replace(/\bGOW2\b/gi, 'God of War II')
    .replace(/\bGOW\b/gi, 'God of War')
    .replace(/\bVeronicaX\b/gi, 'Code Veronica X');
}

function getBestAliasTitle(value) {
  const ids = extractAllTitleIds(value);

  for (const id of ids) {
    if (coverTitleAliases[id]) {
      return coverTitleAliases[id];
    }
  }

  return null;
}

function cleanCoverSearchTitle(value) {
  const alias = getBestAliasTitle(value);
  if (alias) return alias;

  let text = String(value || '');

  // Remove filename extension and common scene/update/version/FW noise.
  text = text
    .replace(/\.pkg$/i, ' ')
    .replace(/\bUPDATE\b/gi, ' ')
    .replace(/\bBACKPORT\b/gi, ' ')
    .replace(/\bDUPLEX\b/gi, ' ')
    .replace(/\bOPOISSO893\b/gi, ' ')
    .replace(/\bDLPSGAME\.COM\b/gi, ' ')
    .replace(/\bFXD(?:v)?\d+(?:\.\d+)?\b/gi, ' ')
    .replace(/\bFW\d+\b/gi, ' ')
    .replace(/\bV(?:ersion)?\s*\d+(?:[._]\d+)?\b/gi, ' ')
    .replace(/\bv\d+(?:[._]\d+)?\b/gi, ' ')
    .replace(/\[[^\]]+\]/g, ' ')
    .replace(/\([^\)]*Sporty[^\)]*\)/gi, ' ');

  // Remove content IDs like UP9000-SCUS97399_00-SCUS973990000001-A0100-V0100.
  text = text.replace(/[A-Z]{2}\d{4}-[A-Z0-9]{4,10}\d{5}_00-[A-Z0-9_]+(?:-[A-Z]\d{4}-V\d{4})?/gi, ' ');

  // Remove title IDs after they were used for direct lookup.
  text = text.replace(/\b(CUSA|PPSA)\d{5}\b/gi, ' ');
  text = text.replace(/\b(SLUS|SCUS|SCES|SLES|SLPS|SLPM|NPUJ|NPUI|NPEF|NPUG|NPEG|NPUB|NPEB|NPHG|ULUS|ULES|UCUS|UCES)[\s._-]*\d{5}\b/gi, ' ');

  // Turn separators into spaces, then apply common short-name expansions.
  text = text.replace(/[._-]+/g, ' ');
  text = romanizeTitleNumber(text);

  // Remove duplicate words caused by filenames like GOW__... after GOW expansion.
  text = text
    .replace(/\b(God of War)(\s+\1)+\b/gi, '$1')
    .replace(/\b(Resident Evil)(\s+\1)+\b/gi, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}




function toPublicImageUrl(folder, filename, fallback = 'folder.png') {
  const safeFolder = String(folder || '').replace(/^\/+|\/+$/g, '');
  const rawName = String(filename || fallback);
  const cleanName = rawName.replace(/^\/+/, '');
  return `/public/${safeFolder}/${encodeURIComponent(cleanName)}`;
}

function getPkgDisplayName(pkg) {
  const raw = String((pkg && (pkg.displayName || pkg.shortDisplayName || pkg.fileName || pkg.filename || pkg.name)) || 'Unknown');
  const platform = String((pkg && (pkg.platform || pkg.platformLabel)) || '').toLowerCase();

  if (['ps2', 'switch', 'retro'].includes(platform)) {
    return raw;
  }

  return raw.toLowerCase().endsWith('.pkg') ? raw : `${raw}.pkg`;
}

function buildSearchTitle(root, pkgName = '') {
  const alias = getBestAliasTitle(`${root} ${pkgName}`);
  if (alias) return alias;

  const cleanedPkg = cleanCoverSearchTitle(pkgName);
  const cleanedRoot = cleanCoverSearchTitle(root);

  // Prefer the package name when it has useful text. Otherwise use folder/root.
  const candidate = cleanedPkg.length >= 3 ? cleanedPkg : cleanedRoot;

  return candidate || cleanGameTitle(`${root} ${pkgName}`);
}


function safeLocalImageFilename(value) {
  const filename = path.basename(String(value || 'cover.jpg'));

  if (!filename || filename === '.' || filename === '..') {
    return 'cover.jpg';
  }

  // Keep the original filename so the missing-file check matches exactly.
  // Only remove characters that are unsafe for local files.
  return filename
    .replace(/[\/\\:*?"<>|]/g, '_')
    .slice(0, 220);
}

function imageExists(targetDir, filename) {
  return fs.existsSync(path.join(targetDir, safeLocalImageFilename(filename)));
}


function imageExistsWithLegacyAlias(targetDir, filename) {
  if (imageExists(targetDir, filename)) {
    return true;
  }

  const parsed = path.parse(String(filename || ''));
  const legacyName = `${safeFileBase(parsed.name)}${parsed.ext || '.jpg'}`;

  return fs.existsSync(path.join(targetDir, legacyName));
}

function resolveExistingCoverFilename(targetDir, suggestedFilename) {
  const parsed = path.parse(String(suggestedFilename || 'cover.jpg'));
  const extensions = Array.from(new Set([parsed.ext.toLowerCase() || '.jpg', '.jpg', '.jpeg', '.png', '.webp']));

  for (const extension of extensions) {
    const candidate = `${parsed.name}${extension}`;
    if (imageExistsWithLegacyAlias(targetDir, candidate)) return candidate;
  }

  return suggestedFilename;
}

function getCoverImageNameForFile(filepath) {
  return resolveExistingCoverFilename(coverImagesPath, `${path.parse(filepath).name}.jpg`);
}


function decodeHtmlEntities(value) {
  return String(value || '')
    .replace(/&amp;/g, '&')
    .replace(/&#x2F;/g, '/')
    .replace(/&#x3D;/g, '=')
    .replace(/&#x3F;/g, '?')
    .replace(/&#x26;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}


const app = express();
let currentPS4ipadr = process.env.PS4IP || 'localhost';

app.use(morgan('combined'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use('/css', express.static(path.join(__dirname, '../node_modules/@fortawesome/fontawesome-free/css')));
app.use('/webfonts', express.static(path.join(__dirname, '../node_modules/@fortawesome/fontawesome-free/webfonts')));
app.use('/css', express.static(path.join(__dirname, '../node_modules/bootstrap/dist/css')));
app.use('/js', express.static(path.join(__dirname, '../node_modules/bootstrap/dist/js')));
app.use('/css', express.static(path.join(__dirname, 'views/css')));
app.use('/public', express.static(path.join(__dirname, 'public')));
app.use('/ps5/relapse', express.static(ps5RelapseDir, { extensions: ['html'] }));
app.use('/ps5/payload-files', express.static(ps5PayloadDir, { dotfiles: 'deny', fallthrough: false }));
app.use('/ps5/homebrew-files', express.static(ps5HomebrewAppsDir, { dotfiles: 'deny', fallthrough: false }));
app.use('/pkgfiles/ps4', express.static(ps4PkgPath, { dotfiles: 'deny', fallthrough: false }));
app.use('/pkgfiles/ps5', express.static(ps5PkgPath, { dotfiles: 'deny', fallthrough: false }));
app.use('/pkgfiles/ps2', express.static(ps2GamePath, { dotfiles: 'deny', fallthrough: false }));

// Legacy PS4 URL support. Existing PS4 installs using /pkgfiles/<file>.pkg still work.
app.use('/pkgfiles', express.static(ps4PkgPath, { dotfiles: 'deny', fallthrough: false }));

app.engine('html', mustacheExpress());
app.set('view engine', 'html');
app.set('views', path.join(__dirname, 'views'));


const coverFetchTimeoutMs = Number.parseInt(process.env.COVER_FETCH_TIMEOUT_MS || '7000', 10);
const coverItemTimeoutMs = Number.parseInt(process.env.COVER_ITEM_TIMEOUT_MS || '45000', 10);
const originalFetch = globalThis.fetch.bind(globalThis);

async function fetchWithTimeout(url, options = {}, timeoutMs = coverFetchTimeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await originalFetch(url, {
      ...options,
      signal: options.signal || controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }
}

function withTimeout(promise, timeoutMs, message) {
  let timeout;

  const timeoutPromise = new Promise((_, reject) => {
    timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timeout));
}



function makeSafeScriptJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function getConsoleViewData(consoleType = 'ps4') {
  const isPs5 = String(consoleType).toLowerCase() === 'ps5';
  const label = isPs5 ? 'PS5' : 'PS4';

  const config = {
    type: isPs5 ? 'ps5' : 'ps4',
    label,
    ipApi: isPs5 ? '/api/ps5ip' : '/api/ps4ip',
    ipFieldName: isPs5 ? 'newPS5ipadr' : 'newPS4ipadr',
    installApi: isPs5 ? '/api/ps5/install' : '/install',
    installLabel: isPs5 ? 'Install to PS5' : 'Install to PS4'
  };

  return {
    isPs4: !isPs5,
    isPs5,
    pageTitle: `${label} PKG Sender`,
    consoleBadge: `${label} PKG Sender`,
    consoleTitle: `${label} package library`,
    consoleDescription: isPs5
      ? 'Browse PS4-compatible packages, native PS5 packages, PS2 games for PCSX2, Nintendo Switch games for ProsperoEden, and Retro games for RetroArch.'
      : 'Browse only PS4-compatible packages and send install requests to your PS4 without leaving the page.',
    consoleTargetLabel: 'Target console',
    consoleIpTitle: `${label} IP address`,
    consoleIpPlaceholder: isPs5 ? '192.168.1.110' : '192.168.1.50',
    currentConsoleLabel: label,
    ipInputName: config.ipFieldName,
    ipApi: config.ipApi,
    installAction: config.installApi,
    installButtonLabel: config.installLabel,
    otherConsoleUrl: isPs5 ? '/ps4' : '/ps5',
    otherConsoleLabel: isPs5 ? 'Open PS4 library' : 'Open PS5 library',
    consoleSelectUrl: '/',
    ps4LibraryUrl: '/ps4',
    ps5LibraryUrl: '/ps5',
    consoleToolsUrl: '/ps5/tools',
    libraryModeLabel: isPs5 ? 'PS5 view: PS4 + PS5 packages + PS2 + Nintendo Switch + Retro games' : 'PS4 view: PS4 packages only',
    consoleConfigJson: makeSafeScriptJson(config),
    ps5Host: currentPS5ipadr,
    ps5RelapseUrl: '/ps5/relapse/',
    ps5ToolsUrl: '/ps5/tools',
    ps5PayloadsUrl: '/ps5/payloads',
    ps5HomebrewUrl: '/ps5/homebrew',
    nintendoSwitchUrl: '/ps5/nintendoswitch',
    ps5sx2Url: '/ps5/ps5sx2',
    ps5RetroUrl: '/ps5/retro',
    ps5LinksUrl: '/ps5/links',
    ps5UploadUrl: '/ps5upload'
  };
}


function getRequestedConsoleType(req) {
  const value = String(req.query?.console || req.body?.console || req.query?.platform || req.body?.platform || 'ps4').toLowerCase();
  return value === 'ps5' ? 'ps5' : 'ps4';
}

function renderPackageLibrary(req, res, next, consoleType = 'ps4') {
  try {
    const isPs5View = String(consoleType).toLowerCase() === 'ps5';

    const dirs = flattenPkgs(getPkgsForConsole(consoleType));
    const ps4Dirs = flattenPkgs(getPkgsFromRoot(ps4PkgPath, 'PS4', false));
    const ps5Dirs = flattenPkgs(getPkgsFromRoot(ps5PkgPath, 'PS5', false));
    const ps2Dirs = isPs5View ? flattenPkgs(getPs2GamesFromRoot(ps2GamePath, true)) : [];
    const switchDirs = isPs5View ? flattenPkgs(getSwitchGamesFromRoot(switchGamePath, true)) : [];
    const retroDirs = isPs5View ? flattenPkgs(getRetroGamesForLibrary(true)) : [];

    const totalPkgs = dirs.reduce((sum, dir) => sum + dir.count, 0);
    const ps4PackageCount = ps4Dirs.reduce((sum, dir) => sum + dir.count, 0);
    const ps5PackageCount = ps5Dirs.reduce((sum, dir) => sum + dir.count, 0);
    const ps2GameCount = ps2Dirs.reduce((sum, dir) => sum + dir.count, 0);
    const switchGameCount = switchDirs.reduce((sum, dir) => sum + dir.count, 0);
    const retroGameCount = retroDirs.reduce((sum, dir) => sum + dir.count, 0);

    const totalBytes = dirs.reduce((sum, dir) => sum + dir.bytes, 0);
    const ps4Bytes = ps4Dirs.reduce((sum, dir) => sum + dir.bytes, 0);
    const ps5Bytes = ps5Dirs.reduce((sum, dir) => sum + dir.bytes, 0);
    const ps2Bytes = ps2Dirs.reduce((sum, dir) => sum + dir.bytes, 0);
    const switchBytes = switchDirs.reduce((sum, dir) => sum + dir.bytes, 0);
    const retroBytes = retroDirs.reduce((sum, dir) => sum + dir.bytes, 0);

    res.render('index', {
      ...getConsoleViewData(consoleType),
      dirs,
      hasDirs: dirs.length > 0,
      totalDirs: dirs.length,
      totalPkgs,
      ps4PackageCount,
      ps5PackageCount,
      ps2GameCount,
      switchGameCount,
      retroGameCount,
      showPs5PackageCount: isPs5View,
      showPs2GameCount: isPs5View,
      showSwitchGameCount: isPs5View,
      showRetroGameCount: isPs5View,
      showPs5Size: isPs5View,
      showPs2Size: isPs5View,
      showSwitchSize: isPs5View,
      showRetroSize: isPs5View,
      ps4Size: formatDashboardSize(ps4Bytes),
      ps5Size: formatDashboardSize(ps5Bytes),
      ps2Size: formatDashboardSize(ps2Bytes),
      switchSize: formatDashboardSize(switchBytes),
      retroSize: formatDashboardSize(retroBytes),
      totalSize: formatDashboardSize(totalBytes)
    });
  } catch (error) {
    next(error);
  }
}

function getInstallQueuePosition(jobId) {
  const active = installQueue.filter((job) => ['queued', 'running'].includes(job.status));
  const index = active.findIndex((job) => job.id === jobId);
  return index === -1 ? 0 : index + 1;
}

function getPublicInstallJob(job) {
  return {
    id: job.id,
    consoleType: job.consoleType,
    title: job.title,
    platformLabel: job.platformLabel,
    status: job.status,
    message: job.message || '',
    error: job.error || '',
    url: job.url || '',
    position: getInstallQueuePosition(job.id),
    createdAt: job.createdAt,
    startedAt: job.startedAt || null,
    finishedAt: job.finishedAt || null
  };
}

function getInstallQueueSnapshot() {
  const active = installQueue
    .filter((job) => ['queued', 'running'].includes(job.status))
    .map(getPublicInstallJob);

  const recent = installQueue
    .filter((job) => ['done', 'error'].includes(job.status))
    .slice(-10)
    .reverse()
    .map(getPublicInstallJob);

  return {
    ok: true,
    processing: installQueueProcessing,
    active,
    recent,
    activeCount: active.length,
    recentCount: recent.length
  };
}

function trimInstallQueueHistory() {
  const active = installQueue.filter((job) => ['queued', 'running'].includes(job.status));
  const recent = installQueue.filter((job) => ['done', 'error'].includes(job.status)).slice(-50);
  installQueue = [...recent, ...active];
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function enqueueInstallJob(jobInput) {
  const job = {
    id: `job-${Date.now()}-${installQueueSeq += 1}`,
    consoleType: jobInput.consoleType,
    filepath: jobInput.filepath,
    title: jobInput.title || path.basename(jobInput.filepath || 'Package'),
    platformLabel: jobInput.platformLabel || String(jobInput.consoleType || '').toUpperCase(),
    host: jobInput.host || '',
    port: jobInput.port || null,
    status: 'queued',
    message: 'Queued',
    error: '',
    url: '',
    result: null,
    createdAt: new Date().toISOString(),
    startedAt: null,
    finishedAt: null
  };

  installQueue.push(job);
  processInstallQueue().catch((error) => {
    console.error('Install queue processor failed:', error);
  });

  return job;
}

async function runInstallQueueJob(job) {
  if (job.consoleType === 'switch') {
    const result = await ps5UploadUploadSwitchGame(job.filepath, job.host || currentPS5ipadr, (status, message) => {
      job.message = message;
      job.result = status;
    });
    job.url = result.remotePath || '';
    return result;
  }

  if (job.consoleType === 'retro') {
    const result = await ps5UploadUploadRetroGame(job.filepath, job.host || currentPS5ipadr, (status, message) => {
      job.message = message;
      job.result = status;
    });
    job.url = result.remotePath || '';
    return result;
  }

  if (job.consoleType === 'ps2') {
    const result = await ps5UploadUploadPs2Game(job.filepath, job.host || currentPS5ipadr, (status, message) => {
      job.message = message;
      job.result = status;
    });
    job.url = result.remotePath || '';
    return result;
  }

  if (job.consoleType === 'ps5') {
    if (ps5InstallMode !== 'etahen') {
      const result = await ps5UploadInstall(job.filepath, job.host || currentPS5ipadr, (status, message) => {
        job.message = message;
        job.result = status;
      });
      job.url = result.source || '';
      return result;
    }

    const pkgUrl = buildPublicPkgUrl(job.filepath);
    job.url = pkgUrl;
    return ps5InstallUrl(job.host || currentPS5ipadr, pkgUrl, job.port || ps5DpiPort);
  }

  const result = await ps4Install(job.filepath);
  job.url = result.url || '';
  return result;
}

async function processInstallQueue() {
  if (installQueueProcessing) return;

  installQueueProcessing = true;

  try {
    while (true) {
      const job = installQueue.find((item) => item.status === 'queued');
      if (!job) break;

      job.status = 'running';
      job.startedAt = new Date().toISOString();
      job.message = job.consoleType === 'switch'
        ? `Uploading ${job.title} to ProsperoEden roms`
        : (job.consoleType === 'retro'
          ? `Uploading ${job.title} to RetroArch ROMs`
          : (job.consoleType === 'ps2' ? `Uploading ${job.title} to PCSX2 games` : `Sending ${job.title} to ${String(job.consoleType || '').toUpperCase()}`));

      try {
        const result = await runInstallQueueJob(job);
        job.status = 'done';
        job.result = result;
        job.message = result.message || `Install request sent for ${job.title}`;
      } catch (error) {
        job.status = 'error';
        job.error = error.message;
        job.message = error.message;
      } finally {
        job.finishedAt = new Date().toISOString();
      }

      trimInstallQueueHistory();

      if (installQueueDelayMs > 0 && installQueue.some((item) => item.status === 'queued')) {
        await wait(installQueueDelayMs);
      }
    }
  } finally {
    installQueueProcessing = false;
  }
}



app.get('/', (req, res) => {
  res.type('html').send(renderConsoleSelectPage());
});

app.get('/ps4', (req, res, next) => {
  renderPackageLibrary(req, res, next, 'ps4');
});

app.get('/ps5', (req, res, next) => {
  renderPackageLibrary(req, res, next, 'ps5');
});

app.get('/api/ps4ip', (req, res) => {
  res.json({ variable: currentPS4ipadr });
});

app.post('/api/ps4ip', (req, res) => {
  const newPS4ipadr = String(req.body.newPS4ipadr || '').trim();

  if (!isValidHost(newPS4ipadr)) {
    return res.status(400).json({ message: 'Invalid PS4 IP/host' });
  }

  currentPS4ipadr = newPS4ipadr;
  res.json({ message: 'PS4 IP address updated', variable: currentPS4ipadr });
});




app.get('/ps5/homebrew', (req, res) => {
  res.type('html').send(renderPs5HomebrewPage());
});

app.get('/api/ps5/homebrew/apps', async (req, res) => {
  // The local library must remain usable when the console is powered off.
  // PS5 inventory is an optional enrichment, never a prerequisite for returning local apps.
  try {
    const addr = getPs5RemoteHost({ host: req.query.host });
    const remoteRoot = ps5HomebrewRemoteRoot.replace(/\/+$/, '') || '/data/homebrew';
    const sources = readHomebrewSources();
    const local = [...getPs5HomebrewApps().map((entry) => ({ ...entry, isDir: true })), ...getPs5HomebrewExfatFiles()];
    const localByName = new Map(local.map((item) => [item.name.toLowerCase(), item]));
    const merged = new Map();

    let ps5Online = false;
    let ps5Error = '';
    let listing = null;
    try {
      listing = await ps5UploadListDir(addr, remoteRoot, { limit: 10000 });
      ps5Online = true;
    } catch (error) {
      ps5Error = String(error?.message || error);
      console.warn('[homebrew] PS5 unavailable; using local library:', ps5Error);
    }

    if (listing) {
      for (const entry of (listing.entries || [])) {
        if (!entry.name || entry.name === '.' || entry.name === '..') continue;
        if (!entry.path || !entry.path.startsWith(remoteRoot + '/')) continue;
        if (path.posix.dirname(entry.path) !== remoteRoot) continue;
        const name = entry.name;
        const localInfo = localByName.get(name.toLowerCase()) || null;
        const idMatch = name.match(/PPSA\d{5}/i);
        merged.set(name.toLowerCase(), {
          name, titleId: idMatch ? idMatch[0].toUpperCase() : '',
          titleName: localInfo?.titleName || '',
          installed: true, ps5Online: true, isDir: entry.isDir,
          remotePath: entry.path, remoteSizeLabel: entry.sizeLabel,
          remoteModifiedAt: entry.modifiedAt,
          local: Boolean(localInfo), localInfo,
          source: sources[name] || null
        });
      }
    }

    for (const item of local) {
      if (merged.has(item.name.toLowerCase())) continue;
      merged.set(item.name.toLowerCase(), {
        name: item.name, titleId: item.titleId, titleName: item.titleName || '',
        installed: false, ps5Online, isDir: item.isDir !== false,
        remotePath: remoteRoot + '/' + item.name,
        local: true, localInfo: item, source: sources[item.name] || null
      });
    }

    res.json({
      ok: true, remoteRoot, addr, ps5Online, ps5Error,
      localCount: local.length,
      apps: [...merged.values()].sort((a, b) => a.name.localeCompare(b.name))
    });
  } catch (error) {
    // A genuine local-library/metadata failure should remain visible to the caller.
    res.status(500).json({ ok: false, message: 'Cannot read local homebrew library: ' + error.message });
  }
});

// Fetch the installed application's display title from sce_sys/param.json.
app.get('/api/ps5/homebrew/apps/:folder/title', async (req, res) => {
  try {
    const name = ensureSimpleHomebrewName(req.params.folder);
    const addr = getPs5RemoteHost({ host: req.query.host });
    const info = await readPs5HomebrewTitle(name, addr);
    res.json({ ok: true, name, ...info });
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

// Asynchronous directory downloads avoid reverse-proxy HTTP timeouts.
const homebrewReverseJobs = new Map();
// Whole-library reverse sync. Runs serially to avoid overloading the console.
// This does not delete anything on the PS5 or locally.
const homebrewBulkJobs = new Map();
let activeHomebrewBulkJobId = null;
app.post('/api/ps5/homebrew/sync-from-all', express.json(), async (req, res) => {
  try {
    if (activeHomebrewBulkJobId && homebrewBulkJobs.get(activeHomebrewBulkJobId)?.state === 'running') {
      return res.status(409).json({ ok: false, message: 'A whole-library Sync from PS5 is already running.' });
    }
    if ([...homebrewReverseJobs.values()].some((job) => job.state === 'running')) {
      return res.status(409).json({ ok: false, message: 'A homebrew download is already running. Finish it before starting whole-library sync.' });
    }
    const addr = getPs5RemoteHost({ host: req.body?.host });
    const overwrite = req.body?.overwrite === true;
    // Validate PS5 inventory before acknowledging the job.
    const root = normalizeRemoteFsPath(ps5HomebrewRemoteRoot);
    const listing = await ps5UploadListDir(addr, root, { limit: 10000 });
    const folders = [...new Set(listing.entries.filter((entry) =>
      entry.isDir && entry.name && entry.name !== '.' && entry.name !== '..' &&
      path.posix.dirname(entry.path) === root &&
      /^[a-zA-Z0-9._ -]{1,180}$/.test(entry.name) &&
      entry.name !== '.' && entry.name !== '..'
    ).map((entry) => entry.name))].sort((a, b) => a.localeCompare(b));
    if (!folders.length) return res.status(404).json({ ok: false, message: 'No homebrew folders were detected in ' + root });
    const jobId = crypto.randomUUID();
    const job = {
      id: jobId, state: 'running', message: 'Preparing homebrew sync...',
      total: folders.length, processed: 0, downloaded: 0, skipped: 0, failed: 0,
      current: '', overwrite, failures: [], startedAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    };
    homebrewBulkJobs.set(jobId, job);
    activeHomebrewBulkJobId = jobId;
    res.json({ ok: true, jobId, total: folders.length, message: job.message });
    (async () => {
      try {
        for (const folder of folders) {
          job.current = folder;
          job.message = `Processing ${job.processed + 1}/${job.total}: ${folder}`;
          job.updatedAt = new Date().toISOString();
          try {
            // Avoid overwriting a local copy unless explicitly selected.
            const dest = resolvePs5HomebrewAppPath(folder);
            if (!overwrite && fs.existsSync(dest)) {
              job.skipped++;
            } else {
              // Reuses validated single-homebrew sync, staging, backup and atomic promotion.
              await syncPs5HomebrewFromConsole(folder, addr);
              job.downloaded++;
            }
          } catch (error) {
            job.failed++;
            job.failures.push({ folder, message: String(error.message || error).slice(0, 400) });
          }
          job.processed++;
          job.updatedAt = new Date().toISOString();
        }
        job.state = job.failed ? 'completed-with-errors' : 'completed';
        job.message = `Sync finished: ${job.downloaded} downloaded, ${job.skipped} skipped, ${job.failed} failed (${job.total} PS5 folders).`;
      } catch (error) {
        job.state = 'error'; job.message = String(error.message || error);
      } finally {
        job.current = '';
        job.updatedAt = new Date().toISOString();
        if (activeHomebrewBulkJobId === jobId) activeHomebrewBulkJobId = null;
      }
    })().catch((error) => {
      job.state = 'error'; job.message = String(error.message || error); job.updatedAt = new Date().toISOString();
      if (activeHomebrewBulkJobId === jobId) activeHomebrewBulkJobId = null;
    });
    if (homebrewBulkJobs.size > 40) {
      for (const [id, old] of homebrewBulkJobs) {
        if (old.state !== 'running' && id !== jobId) homebrewBulkJobs.delete(id);
        if (homebrewBulkJobs.size <= 25) break;
      }
    }
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});
app.get('/api/ps5/homebrew/sync-from-all/status', (req, res) => {
  const job = homebrewBulkJobs.get(String(req.query.jobId || ''));
  if (!job) return res.status(404).json({ ok: false, message: 'Bulk sync job not found (the server may have restarted).' });
  res.json({ ok: true, ...job });
});

app.post('/api/ps5/homebrew/apps/:folder/sync-from', express.json(), (req, res) => {
  try {
    const name = ensureSimpleHomebrewName(req.params.folder);
    const addr = getPs5RemoteHost({ host: req.body?.host });
    for (const job of homebrewReverseJobs.values()) {
      if (job.name === name && job.state === 'running') return res.status(409).json({ ok: false, message: 'A Sync from PS5 download is already running for ' + name });
    }
    const jobId = crypto.randomUUID();
    const job = { name, state: 'running', message: 'Downloading files from PS5...', startedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    homebrewReverseJobs.set(jobId, job);
    res.json({ ok: true, jobId, message: job.message });
    syncPs5HomebrewFromConsole(name, addr)
      .then((result) => Object.assign(job, { ...result, state: 'completed', updatedAt: new Date().toISOString() }))
      .catch((error) => Object.assign(job, { state: 'error', message: error.message, updatedAt: new Date().toISOString() }));
    // Avoid unbounded in-memory status retention.
    if (homebrewReverseJobs.size > 100) {
      for (const [id, value] of homebrewReverseJobs) {
        if (value.state !== 'running') { homebrewReverseJobs.delete(id); if (homebrewReverseJobs.size <= 80) break; }
      }
    }
  } catch (error) { res.status(400).json({ ok: false, message: error.message }); }
});
app.get('/api/ps5/homebrew/apps/:folder/sync-from/status', (req, res) => {
  try {
    const name = ensureSimpleHomebrewName(req.params.folder);
    const job = homebrewReverseJobs.get(String(req.query.jobId || ''));
    if (!job || job.name !== name) return res.status(404).json({ ok: false, message: 'Download status not found (the server may have restarted).' });
    res.json({ ok: true, ...job });
  } catch (error) { res.status(400).json({ ok: false, message: error.message }); }
});

app.post('/api/ps5/homebrew/apps/:folder/source', express.json(), (req, res) => {
  try {
    const name = ensureSimpleHomebrewName(req.params.folder);
    const repo = validatePayloadRepo(req.body?.repo);
    const assetHint = String(req.body?.assetHint || '').trim().slice(0, 120);
    const sources = readHomebrewSources();
    sources[name] = { ...sources[name], repo, assetHint };
    saveHomebrewSources(sources);
    res.json({ ok: true, source: sources[name] });
  } catch (error) { res.status(400).json({ ok: false, message: error.message }); }
});

app.get('/api/ps5/homebrew/apps/:folder/updates/check', async (req, res) => {
  try {
    const name = ensureSimpleHomebrewName(req.params.folder);
    const source = readHomebrewSources()[name];
    if (!source?.repo) throw new Error('Set a GitHub source for this homebrew first.');
    const release = await getHomebrewGithubRelease(source.repo);
    const candidates = chooseHomebrewAssets(release, source);
    res.json({ ok: true, name, repo: source.repo, installed: source.installedTag || 'Unknown',
      downloaded: source.downloadedTag || '', latest: release.tag || 'Unknown',
      releaseUrl: release.url, candidates, status: !candidates.length ? 'asset-missing' : (source.installedTag && source.installedTag === release.tag ? 'up-to-date' : 'available'),
      message: candidates.length ? '' : 'No ZIP release assets match this source. Try adjusting the asset prefix.' });
  } catch (error) { res.status(400).json({ ok: false, message: error.message }); }
});

app.post('/api/ps5/homebrew/apps/:folder/updates/download', express.json(), async (req, res) => {
  try {
    const name = ensureSimpleHomebrewName(req.params.folder);
    const sources = readHomebrewSources();
    const source = sources[name];
    if (!source?.repo) throw new Error('Set a GitHub source first.');
    const release = await getHomebrewGithubRelease(source.repo);
    const candidates = chooseHomebrewAssets(release, source);
    const desired = String(req.body?.asset || '');
    const chosen = desired ? candidates.find((candidate) => candidate.name === desired) : (candidates.length === 1 ? candidates[0] : null);
    if (!chosen) throw new Error(candidates.length > 1 ? 'Multiple ZIP assets match; select one first.' : 'No matching ZIP asset found.');
    const dest = resolvePs5HomebrewAppPath(name);
    const result = await downloadHomebrewZipIntoFolder(chosen, name);
    sources[name] = { ...source, downloadedTag: release.tag, downloadedAsset: chosen.name, downloadedAt: new Date().toISOString() };
    saveHomebrewSources(sources);
    res.json({ ok: true, message: 'Downloaded and extracted ' + chosen.name + ' to ' + dest + ' (not yet synced)', app: result });
  } catch (error) { res.status(400).json({ ok: false, message: error.message }); }
});

app.post('/api/ps5/homebrew/exfat/:filename/sync', express.json(), (req, res) => {
  try {
    const name = String(req.params.filename || '');
    const localFile = resolvePs5HomebrewExfatPath(name);
    if (!fs.existsSync(localFile)) return res.status(404).json({ ok: false, message: 'Local EXFAT file not found' });
    const addr = getPs5RemoteHost({ host: req.body?.host });
    const overwrite = req.body?.overwrite === true;
    const root = normalizeRemoteFsPath(ps5HomebrewRemoteRoot);
    const job = startHomebrewInstallJob('exfat', name, async (state) => {
      state.message = 'Checking PS5 destination...';
      const listing = await ps5UploadListDir(addr, root, { limit: 10000 });
      if (!overwrite && listing.entries.some((entry) => entry.name.toLowerCase() === name.toLowerCase())) {
        throw new Error('EXFAT already exists on PS5. Enable overwrite to replace it.');
      }
      state.message = 'Sending saved EXFAT to PS5...';
      await ps5UploadTransferFile(localFile, root + '/' + name, addr, (progress) => {
        state.message = 'Transferring ' + name + ': ' + (progress?.status || 'running');
        state.updatedAt = new Date().toISOString();
      });
      const verify = await ps5UploadListDir(addr, root, { limit: 10000 });
      if (!verify.entries.some((entry) => entry.name === name && !entry.isDir)) {
        throw new Error('EXFAT transfer finished but file could not be verified on PS5.');
      }
      return { message: 'Synced ' + name + ' to ' + root + '/. Local copy retained.' };
    });
    res.json({ ok: true, jobId: job.id, message: 'EXFAT sync queued' });
  } catch (error) { res.status(400).json({ ok: false, message: error.message }); }
});
app.delete('/api/ps5/homebrew/exfat/:filename', (req, res) => {
  try {
    const localFile = resolvePs5HomebrewExfatPath(req.params.filename);
    if (!fs.existsSync(localFile)) return res.status(404).json({ ok: false, message: 'Local EXFAT file not found' });
    fs.rmSync(localFile);
    res.json({ ok: true, message: 'Removed local EXFAT ' + req.params.filename + '. PS5 copy untouched.' });
  } catch (error) { res.status(400).json({ ok: false, message: error.message }); }
});

app.post('/api/ps5/homebrew/apps/:folder/sync', express.json(), async (req, res) => {
  try {
    const name = ensureSimpleHomebrewName(req.params.folder);
    if (!fs.existsSync(resolvePs5HomebrewAppPath(name))) throw new Error('Download or upload an extracted local copy before syncing.');
    const result = await deployPs5HomebrewAppWithPs5Upload(name, { host: req.body?.host, remoteRoot: ps5HomebrewRemoteRoot });
    // Do not update installed version unless the transfer completed successfully.
    const sources = readHomebrewSources();
    if (sources[name]?.downloadedTag) {
      sources[name].installedTag = sources[name].downloadedTag;
      sources[name].syncedAt = new Date().toISOString();
      saveHomebrewSources(sources);
    }
    res.json(result);
  } catch (error) { res.status(400).json({ ok: false, message: error.message }); }
});

// Upload/install operations are tracked independently of the browser request so
// PS5Upload transfers can continue through slow reverse proxies.
const homebrewInstallJobs = new Map();
function startHomebrewInstallJob(kind, name, task) {
  const id = crypto.randomUUID();
  const job = { id, kind, name, state: 'running', message: 'Preparing transfer...', updatedAt: new Date().toISOString() };
  homebrewInstallJobs.set(id, job);
  Promise.resolve().then(() => task(job)).then((result) => {
    job.state = 'completed';
    job.message = result.message || 'Transfer completed';
    job.result = result;
    job.updatedAt = new Date().toISOString();
  }).catch((error) => {
    job.state = 'error'; job.message = String(error.message || error); job.updatedAt = new Date().toISOString();
    console.error('[homebrew-install]', kind, name, error);
  });
  if (homebrewInstallJobs.size > 40) {
    for (const [key, old] of homebrewInstallJobs) {
      if (old.state !== 'running' && key !== id) homebrewInstallJobs.delete(key);
      if (homebrewInstallJobs.size <= 25) break;
    }
  }
  return job;
}
app.get('/api/ps5/homebrew/upload/status', (req, res) => {
  const job = homebrewInstallJobs.get(String(req.query.jobId || ''));
  if (!job) return res.status(404).json({ ok: false, message: 'Upload job not found; server may have restarted.' });
  res.json({ ok: true, ...job });
});

// Unlike express.raw, streaming does not buffer multi-gigabyte .exfat files in RAM.
app.post('/api/ps5/homebrew/upload-exfat', async (req, res) => {
  const rawName = req.headers['x-homebrew-filename'] || '';
  let filename;
  try {
    filename = decodeURIComponent(String(rawName));
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._ -]{0,179}\.exfat$/i.test(filename) || filename.includes('..')) {
      throw new Error('Invalid .exfat filename. Only simple filenames are supported.');
    }
  } catch (error) { return res.status(400).json({ ok: false, message: error.message }); }
  const maxBytes = Math.max(1, Number(process.env.PS5_HOMEBREW_EXFAT_LIMIT_GB || 32)) * 1024 ** 3;
  const statedLength = Number(req.headers['content-length'] || 0);
  if (statedLength > maxBytes) return res.status(413).json({ ok: false, message: 'EXFAT exceeds configured upload size limit.' });
  ensurePs5HomebrewDirs();
  const uploadTmpDir = path.join(require('os').tmpdir(), 'pkgsender-homebrew-exfat');
  fs.mkdirSync(uploadTmpDir, { recursive: true, mode: 0o700 });
  const tempFile = path.join(uploadTmpDir, 'upload-' + crypto.randomUUID() + '.exfat');
  let total = 0;
  try {
    const { pipeline } = require('stream/promises');
    const { Transform } = require('stream');
    const limit = new Transform({ transform(chunk, enc, cb) {
      total += chunk.length;
      cb(total > maxBytes ? new Error('EXFAT exceeds configured upload size limit.') : null, chunk);
    }});
    await pipeline(req, limit, fs.createWriteStream(tempFile, { flags: 'wx', mode: 0o600 }));
    if (total === 0) throw new Error('Empty EXFAT upload.');
    const addr = getPs5RemoteHost({ host: req.headers['x-ps5-host'] });
    const overwrite = String(req.headers['x-homebrew-overwrite'] || '') === 'true';
    const remoteRoot = normalizeRemoteFsPath(ps5HomebrewRemoteRoot);
    const remoteFile = `${remoteRoot}/${filename}`;
    // Move the entire uploaded file to durable local storage BEFORE attempting PS5 transfer.
    // Never delete the server copy when the PS5 is powered off or the transfer fails.
    const localFile = resolvePs5HomebrewExfatPath(filename);
    // /tmp and the bind-mounted local library may be different filesystems (EXDEV).
    // Stage on the destination filesystem before renaming a previous copy aside.
    const stagedFile = path.join(ps5HomebrewExfatDir, '.' + crypto.randomUUID() + '.uploading');
    let backup = '';
    try {
      await fs.promises.copyFile(tempFile, stagedFile, fs.constants.COPYFILE_EXCL);
      if (fs.existsSync(localFile)) {
        backup = localFile + '.bak.' + new Date().toISOString().replace(/[:.]/g, '-');
        fs.renameSync(localFile, backup);
      }
      try {
        fs.renameSync(stagedFile, localFile);
      } catch (error) {
        if (backup && fs.existsSync(backup) && !fs.existsSync(localFile)) fs.renameSync(backup, localFile);
        throw error;
      }
    } finally {
      fs.rmSync(stagedFile, { force: true });
      fs.rmSync(tempFile, { force: true });
    }
    const job = startHomebrewInstallJob('exfat', filename, async (state) => {
      try {
        state.message = 'Checking PS5 destination...';
        const listing = await ps5UploadListDir(addr, remoteRoot, { limit: 10000 });
        if (listing.entries.some((entry) => entry.name.toLowerCase() === filename.toLowerCase()) && !overwrite) {
          throw new Error('File already exists on the PS5. Enable overwrite to replace it.');
        }
        state.message = 'Sending ' + filename + ' to ' + remoteRoot + '...';
        const result = await ps5UploadTransferFile(localFile, remoteFile, addr, (progress) => {
          state.message = 'Transferring ' + filename + ': ' + (progress?.status || 'running');
          state.updatedAt = new Date().toISOString();
        });
        // Verify that the uploaded file is visible at the destination.
        const verify = await ps5UploadListDir(addr, remoteRoot, { limit: 10000 });
        if (!verify.entries.some((entry) => entry.name === filename && !entry.isDir)) {
          throw new Error('Transfer completed but destination file could not be verified on PS5.');
        }
        return { ...result, message: 'Uploaded ' + filename + ' to ' + remoteFile + ' (' + formatDashboardSize(total) + ').' };
      } catch (error) {
        throw new Error(error.message + ' The EXFAT remains saved in the local library; sync it when PS5 is online.');
      }
    });
    res.json({ ok: true, jobId: job.id, message: 'EXFAT saved in local library. PS5 transfer attempted; if console is offline, sync later.' });
  } catch (error) {
    fs.rmSync(tempFile, { force: true });
    if (!res.headersSent) res.status(error.message.includes('size limit') ? 413 : 400).json({ ok: false, message: error.message });
  }
});

app.post(
  '/api/ps5/homebrew/upload',
  express.raw({ type: () => true, limit: process.env.PS5_HOMEBREW_UPLOAD_LIMIT || '2gb' }),
  async (req, res) => {
    try {
      const rawName = req.headers['x-homebrew-filename'] || req.query.filename || '';
      const decodedName = decodeURIComponent(String(rawName || 'homebrew.zip'));
      const filename = safePs5HomebrewName(decodedName);
      const archivePath = resolvePs5HomebrewArchivePath(filename);

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ ok: false, message: 'Missing ZIP body' });
      }

      fs.writeFileSync(archivePath, req.body);

      const appInfo = await extractPs5HomebrewArchive(archivePath);
      const addr = getPs5RemoteHost({ host: req.headers['x-ps5-host'] });
      const remoteRoot = normalizeRemoteFsPath(ps5HomebrewRemoteRoot);
      // Do not silently overwrite an existing PS5 application folder.
      const overwrite = String(req.headers['x-homebrew-overwrite'] || '') === 'true';
      const job = startHomebrewInstallJob('zip', filename, async (state) => {
        state.message = 'Checking PS5 folder ' + appInfo.name + '...';
        const listing = await ps5UploadListDir(addr, remoteRoot, { limit: 10000 });
        if (listing.entries.some((entry) => entry.name.toLowerCase() === appInfo.name.toLowerCase()) && !overwrite) {
          throw new Error('Homebrew folder already exists on PS5. Enable overwrite to update it. Local extraction was successful.');
        }
        state.message = 'Syncing extracted folder ' + appInfo.name + ' to PS5...';
        return deployPs5HomebrewAppWithPs5Upload(appInfo.name, { host: addr, remoteRoot });
      });
      res.json({ ok: true, jobId: job.id,
        message: `Extracted ${filename} to ${appInfo.name}; PS5 sync queued.`, app: appInfo });
    } catch (error) {
      console.error('[homebrew-upload] failed:', error);
      res.status(400).json({ ok: false, message: error.message });
    }
  }
);

app.delete('/api/ps5/homebrew/apps/:folder', (req, res) => {
  try {
    const appPath = resolvePs5HomebrewAppPath(req.params.folder);

    if (!fs.existsSync(appPath)) {
      return res.status(404).json({ ok: false, message: 'Homebrew app not found' });
    }

    fs.rmSync(appPath, { recursive: true, force: true });

    res.json({
      ok: true,
      message: `Deleted ${path.basename(appPath)} from Docker storage`,
      apps: getPs5HomebrewApps()
    });
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.post('/api/ps5/homebrew/apps/:folder/deploy', async (req, res) => {
  try {
    const result = await deployPs5HomebrewApp(req.params.folder, {
      host: req.body?.host,
      port: req.body?.port,
      remoteRoot: req.body?.remoteRoot,
      username: req.body?.username,
      password: req.body?.password,
      method: req.body?.method
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.post('/api/ps5/homebrew/apps/:folder/delete-remote', async (req, res) => {
  try {
    const result = await deletePs5HomebrewRemote(req.params.folder, {
      host: req.body?.host,
      remoteRoot: req.body?.remoteRoot
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});


app.get('/ps5/nintendoswitch', (req, res) => {
  res.type('html').send(renderProsperoEdenPage());
});

app.get('/ps5/switch', (req, res) => {
  res.redirect('/ps5/nintendoswitch');
});

app.get('/ps5/ps5sx2', (req, res) => {
  res.type('html').send(renderPs5sx2Page());
});

app.get('/ps5/retro', (req, res) => {
  res.type('html').send(renderRetroManagerPage());
});

app.get('/ps5/pcsx2', (req, res) => {
  res.redirect('/ps5/ps5sx2');
});

app.post(
  '/api/ps5/ps5sx2/bios/upload',
  express.raw({ type: () => true, limit: ps5sx2UploadLimit }),
  async (req, res) => {
    try {
      const result = await uploadPs5sx2BiosFile({
        filename: decodeURIComponent(String(req.headers['x-ps5sx2-filename'] || req.query.filename || 'bios.bin')),
        relativePath: decodeURIComponent(String(req.headers['x-ps5sx2-relative-path'] || req.query.relativePath || req.headers['x-ps5sx2-filename'] || req.query.filename || 'bios.bin')),
        host: req.headers['x-ps5-host'] || req.query.host || req.body?.host,
        buffer: req.body
      });

      res.json(result);
    } catch (error) {
      res.status(400).json({ ok: false, message: error.message });
    }
  }
);

app.post(
  '/api/ps5/prosperoeden/upload',
  express.raw({ type: () => true, limit: prosperoEdenUploadLimit }),
  async (req, res) => {
    try {
      const result = await uploadProsperoEdenFile({
        target: req.headers['x-prospero-target'] || req.query.target,
        filename: decodeURIComponent(String(req.headers['x-prospero-filename'] || req.query.filename || 'upload.bin')),
        relativePath: decodeURIComponent(String(req.headers['x-prospero-relative-path'] || req.query.relativePath || req.headers['x-prospero-filename'] || req.query.filename || 'upload.bin')),
        host: req.headers['x-ps5-host'] || req.query.host || req.body?.host,
        buffer: req.body
      });

      res.json(result);
    } catch (error) {
      res.status(400).json({ ok: false, message: error.message });
    }
  }
);

app.get('/api/ps5/prosperoeden/roms', async (req, res) => {
  try {
    const result = await getProsperoEdenRemoteRoms({
      host: req.query.host || req.headers['x-ps5-host']
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.post('/api/ps5/prosperoeden/roms/delete', express.json(), async (req, res) => {
  try {
    const result = await deleteProsperoEdenRemoteRom(req.body?.path || req.body?.remotePath, {
      host: req.body?.host || req.query.host || req.headers['x-ps5-host']
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.get('/api/ps5/ps5sx2/games', async (req, res) => {
  try {
    const result = await getPs5sx2RemoteGames({
      host: req.query.host || req.headers['x-ps5-host']
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.post('/api/ps5/ps5sx2/games/delete', express.json(), async (req, res) => {
  try {
    const result = await deletePs5sx2RemoteGame(req.body?.path || req.body?.remotePath, {
      host: req.body?.host || req.query.host || req.headers['x-ps5-host']
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.get('/api/ps5/retro/games', async (req, res) => {
  try {
    const result = await getRetroRemoteGames({
      host: req.query.host || req.headers['x-ps5-host']
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.post('/api/ps5/retro/games/delete', express.json(), async (req, res) => {
  try {
    const result = await deleteRetroRemoteGame(req.body?.path || req.body?.remotePath, {
      host: req.body?.host || req.query.host || req.headers['x-ps5-host']
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.get('/ps5/payloads', (req, res) => {
  res.type('html').send(renderPs5PayloadPage());
});

app.get('/ps5/links', (req, res) => {
  res.type('html').send(renderPs5LinksPage());
});


// PKGSENDER_ENGINE_UPDATER_V1: queue a restricted, host-managed Docker rebuild.
// This route does not have access to /var/run/docker.sock or execute shell commands.
const engineUpdateStateDir = path.join(__dirname, '.engine-update');
const engineUpdateRequestPath = path.join(engineUpdateStateDir, 'request.json');
const engineUpdateStatusPath = path.join(engineUpdateStateDir, 'status.json');
const engineUpdateTokenPath = path.join(engineUpdateStateDir, 'token');

app.get('/api/ps5/engine-update/status', (req, res) => {
  let status = { state: 'not-configured', message: 'Install the host updater service to enable engine updates.' };
  if (fs.existsSync(engineUpdateTokenPath)) {
    status = { state: 'idle', message: 'Ready to check for a PS5Upload engine update.' };
    try {
      const saved = JSON.parse(fs.readFileSync(engineUpdateStatusPath, 'utf8'));
      if (saved && typeof saved === 'object') status = saved;
    } catch (error) {
      if (error.code !== 'ENOENT') status = { state: 'error', message: 'Cannot read updater status.' };
    }
  }
  res.set('Cache-Control', 'no-store').json({ ok: true, configured: fs.existsSync(engineUpdateTokenPath), ...status });
});

app.post('/api/ps5/engine-update/request', express.json(), (req, res) => {
  try {
    if (!fs.existsSync(engineUpdateTokenPath)) {
      return res.status(503).json({ ok: false, message: 'Host updater not installed. Run install-engine-updater.sh on KekecServer.' });
    }
    // V2: the host token remains server-side and is never exposed to JavaScript.
    // This convenience endpoint is restricted to RFC1918 LAN clients and
    // same-origin browser requests. For strong user authentication, put the
    // PKGsender page behind Authentik or another trusted access-control layer.
    const remote = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
    const isPrivate = remote === '::1' || remote === '127.0.0.1' ||
      /^192\.168\.\d{1,3}\.\d{1,3}$/.test(remote) ||
      /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(remote) ||
      (() => { const m = remote.match(/^172\.(\d{1,2})\./); return !!m && Number(m[1]) >= 16 && Number(m[1]) <= 31; })();
    const origin = String(req.get('origin') || '');
    const host = String(req.get('host') || '');
    const originMatches = origin === `http://${host}` || origin === `https://${host}`;
    if (!isPrivate || !originMatches) {
      return res.status(403).json({ ok: false, message: 'Engine upgrades require a same-origin request from a trusted private network.' });
    }
    const secret = fs.readFileSync(engineUpdateTokenPath, 'utf8').trim();
    if (secret.length < 48) {
      return res.status(503).json({ ok: false, message: 'Host updater authorization token is invalid or missing.' });
    }
    if (fs.existsSync(engineUpdateRequestPath) || fs.existsSync(path.join(engineUpdateStateDir, 'processing.json'))) {
      return res.status(409).json({ ok: false, message: 'An engine update is already pending or running.' });
    }
    const request = { operation: 'update-official-ps5upload', requestedAt: new Date().toISOString(), id: crypto.randomUUID() };
    const tmp = path.join(engineUpdateStateDir, `.request-${process.pid}-${crypto.randomUUID()}.tmp`);
    fs.writeFileSync(tmp, JSON.stringify(request) + '\n', { flag: 'wx', mode: 0o600 });
    fs.renameSync(tmp, engineUpdateRequestPath);
    res.status(202).json({ ok: true, message: 'Engine update queued. The host service will build and restart PKGsender.', id: request.id });
  } catch (error) {
    res.status(500).json({ ok: false, message: error.message });
  }
});

app.get('/api/ps5/payload-updates/check', async (req, res) => {
  try { res.json(await checkPs5PayloadUpdates()); }
  catch (error) { res.status(500).json({ ok: false, message: error.message }); }
});

app.post('/api/ps5/payload-updates/source', express.json(), (req, res) => {
  try {
    const filename = safePs5PayloadFilename(req.body?.filename);
    const filepath = resolvePs5PayloadPath(filename);
    if (!fs.existsSync(filepath)) throw new Error('Local payload file not found.');
    const sources = readPayloadSources();
    const repoInput = String(req.body?.repo || '').trim();
    if (!repoInput) {
      delete sources[filename];
      writePayloadSources(sources);
      return res.json({ ok: true, message: 'Source mapping cleared.' });
    }
    const repo = validatePayloadRepo(repoInput);
    const assetHint = String(req.body?.assetHint || '').trim();
    if (assetHint.length > 100 || /[<>\\/]/.test(assetHint)) throw new Error('Invalid asset hint.');
    const old = sources[filename] || {};
    sources[filename] = { repo, assetHint, installedTag: old.repo === repo ? old.installedTag || '' : '', installedSha256: old.repo === repo ? old.installedSha256 || '' : '' };
    writePayloadSources(sources);
    res.json({ ok: true, message: 'Trusted GitHub source saved. Check for updates again.' });
  } catch (error) { res.status(400).json({ ok: false, message: error.message }); }
});

app.post('/api/ps5/payload-updates/apply', express.json(), async (req, res) => {
  try {
    const filename = safePs5PayloadFilename(req.body?.filename);
    const result = await updateOnePs5Payload(filename, req.body?.force === true, req.body?.assetName || '', req.body?.host || '');
    res.json(result);
  } catch (error) { res.status(400).json({ ok: false, message: error.message }); }
});

app.get('/api/ps5/payloads', (req, res) => {
  try {
    res.json({
      ok: true,
      payloadDir: ps5PayloadDir,
      payloads: getPs5Payloads()
    });
  } catch (error) {
    res.status(500).json({ ok: false, message: error.message });
  }
});

app.post(
  '/api/ps5/payloads/upload',
  express.raw({ type: () => true, limit: process.env.PS5_PAYLOAD_LIMIT || '200mb' }),
  (req, res) => {
    try {
      const rawName = req.headers['x-payload-filename'] || req.query.filename || '';
      const decodedName = decodeURIComponent(String(rawName || 'payload.elf'));
      const filename = safePs5PayloadFilename(decodedName);
      const filepath = resolvePs5PayloadPath(filename);

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ ok: false, message: 'Missing payload body' });
      }

      fs.writeFileSync(filepath, req.body);

      res.json({
        ok: true,
        message: `Uploaded ${filename}`,
        payload: {
          name: filename,
          size: req.body.length,
          sizeLabel: formatDashboardSize(req.body.length),
          downloadUrl: `/ps5/payload-files/${encodeURIComponent(filename)}`
        }
      });
    } catch (error) {
      res.status(400).json({ ok: false, message: error.message });
    }
  }
);

app.delete('/api/ps5/payloads/:filename', (req, res) => {
  try {
    const filepath = resolvePs5PayloadPath(req.params.filename);

    if (!fs.existsSync(filepath)) {
      return res.status(404).json({ ok: false, message: 'Payload not found' });
    }

    fs.unlinkSync(filepath);

    res.json({
      ok: true,
      message: `Deleted ${path.basename(filepath)}`,
      payloads: getPs5Payloads()
    });
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.post('/api/ps5/payloads/:filename/send', async (req, res) => {
  try {
    const result = await sendPs5PayloadFile(req.params.filename, req);
    res.json(result);
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.post('/api/ps5/payloads/:filename/sync-manager', async (req, res) => {
  try {
    const result = await syncPs5PayloadToPayloadManager(req.params.filename, {
      host: req.body?.host || req.query?.host,
      ps5uploadAddr: req.body?.ps5uploadAddr || req.query?.ps5uploadAddr,
      remoteRoot: req.body?.remoteRoot || req.query?.remoteRoot
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.get('/api/ps5/payload-manager/list', async (req, res) => {
  try {
    const host = getPs5PayloadManagerHost(req.query?.host || req.body?.host);
    const result = await getPs5PayloadManagerList(host);

    res.json({
      ok: true,
      managerUrl: getPs5PayloadManagerUrl(host),
      payloads: result
    });
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.get('/api/ps5/payloads/remote', async (req, res) => {
  try {
    const result = await getPs5RemotePayloadFiles({
      host: req.query?.host || req.headers['x-ps5-host'],
      remoteRoot: req.query?.remoteRoot
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.post('/api/ps5/payloads/import-remote', express.json(), async (req, res) => {
  try {
    const remotePath = String(req.body?.path || req.body?.remotePath || '').trim();
    const commonOptions = {
      host: req.body?.host || req.query?.host || req.headers['x-ps5-host'],
      remoteRoot: req.body?.remoteRoot || req.query?.remoteRoot,
      overwrite: req.body?.overwrite === true || String(req.body?.overwrite || '').toLowerCase() === 'true'
    };

    const result = remotePath
      ? await importPs5PayloadFromPayloadManager(remotePath, commonOptions)
      : await importAllPs5PayloadsFromPayloadManager(commonOptions);

    res.json(result);
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.get('/api/ps5/info', (req, res) => {
  res.json({
    ok: true,
    ps5Host: currentPS5ipadr,
    ps5ElfPort,
    ps5DpiPort,
    ps5DpiWebPort,
    publicBaseUrl,
    relapseUrl: '/ps5/relapse/',
    relapsePath: ps5RelapseDir,
    relapseExists: fs.existsSync(ps5RelapseDir),
    payloadManagerUrl: getPs5PayloadManagerUrl(currentPS5ipadr || process.env.PS5IP || process.env.PS5_HOST || '127.0.0.1'),
    payloadManagerRemoteDir: ps5PayloadManagerRemoteDir,
    payloadManagerAutoSync: ps5PayloadManagerAutoSync
  });
});

app.get('/api/ps5ip', (req, res) => {
  res.json({ variable: currentPS5ipadr });
});

app.post('/api/ps5ip', (req, res) => {
  const newPS5ipadr = String(req.body.newPS5ipadr || req.body.ps5Host || req.body.host || '').trim();

  if (!isValidHost(newPS5ipadr)) {
    return res.status(400).json({ message: 'Invalid PS5 IP/host' });
  }

  currentPS5ipadr = newPS5ipadr;
  res.json({ message: 'PS5 IP address updated', variable: currentPS5ipadr });
});

app.post(
  '/api/ps5/send-elf',
  express.raw({ type: () => true, limit: process.env.PS5_PAYLOAD_LIMIT || '200mb' }),
  async (req, res) => {
    try {
      const host = getRequiredPs5Host(req);
      const portToUse = Number.parseInt(String(req.query.port || req.body?.port || ps5ElfPort), 10);

      if (!Number.isInteger(portToUse) || portToUse <= 0 || portToUse > 65535) {
        return res.status(400).json({ ok: false, message: 'Invalid PS5 ELF loader port' });
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ ok: false, message: 'Missing ELF/BIN payload body' });
      }

      const response = await sendTcpBuffer(host, portToUse, req.body, ps5TcpTimeoutMs);

      res.json({
        ok: true,
        message: `Payload sent to ${host}:${portToUse}`,
        bytes: req.body.length,
        response
      });
    } catch (error) {
      res.status(500).json({ ok: false, message: error.message });
    }
  }
);

app.post('/api/ps5/install-url', async (req, res) => {
  try {
    const host = getRequiredPs5Host(req);
    const portToUse = Number.parseInt(String(req.body?.port || req.query.port || ps5DpiPort), 10);
    const url = String(req.body?.url || '').trim();

    if (!Number.isInteger(portToUse) || portToUse <= 0 || portToUse > 65535) {
      return res.status(400).json({ ok: false, message: 'Invalid PS5 Direct PKG Installer port' });
    }

    if (!/^https?:\/\//i.test(url)) {
      return res.status(400).json({ ok: false, message: 'Missing or invalid PKG URL' });
    }

    const result = await ps5InstallUrl(host, url, portToUse);
    res.json(result);
  } catch (error) {
    res.status(500).json({ ok: false, message: error.message });
  }
});

app.post('/api/ps5/install', async (req, res) => {
  try {
    const filepath = resolvePkgPathForConsole(req.body.filepath, 'ps5');
    const info = getPkgLibraryInfo(filepath);
    const isPs2Game = info?.platform === 'ps2';
    const isSwitchGame = info?.platform === 'switch';
    const isRetroGame = info?.platform === 'retro';
    const isTransferOnlyGame = isPs2Game || isSwitchGame || isRetroGame;
    const host = ps5InstallMode === 'etahen' && !isTransferOnlyGame
      ? getRequiredPs5Host(req)
      : String(req.body?.host || req.body?.ps5Host || req.query.host || process.env.PS5_ADDR || currentPS5ipadr || '').trim();

    const portToUse = Number.parseInt(String(req.body?.port || req.query.port || ps5DpiPort), 10);

    if (!isTransferOnlyGame && ps5InstallMode === 'etahen' && (!Number.isInteger(portToUse) || portToUse <= 0 || portToUse > 65535)) {
      return res.status(400).json({ ok: false, message: 'Invalid PS5 Direct PKG Installer port' });
    }

    const job = enqueueInstallJob({
      consoleType: isSwitchGame ? 'switch' : (isRetroGame ? 'retro' : (isPs2Game ? 'ps2' : 'ps5')),
      filepath,
      host,
      port: portToUse,
      title: path.basename(filepath),
      platformLabel: info?.platformLabel || (isSwitchGame ? 'Switch' : (isRetroGame ? 'Retro' : (isPs2Game ? 'PS2' : 'PS5')))
    });

    const position = getInstallQueuePosition(job.id);

    res.status(202).json({
      ok: true,
      queued: true,
      installMode: isSwitchGame ? 'switchupload' : (isRetroGame ? 'retroupload' : (isPs2Game ? 'ps2upload' : (ps5InstallMode === 'etahen' ? 'etahen' : 'ps5upload'))),
      job: getPublicInstallJob(job),
      queue: getInstallQueueSnapshot(),
      message: position > 1
        ? `Queued for ${isSwitchGame ? 'Nintendo Switch upload' : (isRetroGame ? 'Retro upload' : (isPs2Game ? 'PS2 upload' : 'PS5'))} at position ${position}`
        : `Queued for ${isSwitchGame ? 'Nintendo Switch upload' : (isRetroGame ? 'Retro upload' : (isPs2Game ? 'PS2 upload' : 'PS5'))} and starting now`
    });
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});


app.get('/ps5upload', (req, res) => {
  res.redirect(ps5UploadWebUrl);
});

app.get('/api/ps5upload/info', async (req, res) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);

  try {
    const response = await fetch(`${ps5UploadInternalUrl}/api/jobs`, {
      signal: controller.signal
    });

    res.json({
      ok: response.ok,
      webUrl: ps5UploadWebUrl,
      internalUrl: ps5UploadInternalUrl,
      pkgHostIp: ps5UploadPkgHostIp,
      installMode: ps5InstallMode,
      status: response.status
    });
  } catch (error) {
    res.status(503).json({
      ok: false,
      webUrl: ps5UploadWebUrl,
      internalUrl: ps5UploadInternalUrl,
      pkgHostIp: ps5UploadPkgHostIp,
      installMode: ps5InstallMode,
      message: error.message
    });
  } finally {
    clearTimeout(timeout);
  }
});

app.get('/ps5/tools', (req, res) => {
  res.type('html').send(renderPs5SupportPage());
});

app.get('/ps5/helper', (req, res) => {
  res.redirect('/ps5/tools');
});

app.get('/api/covers/missing', (req, res, next) => {
  try {
    const consoleType = getRequestedConsoleType(req);
    const dirs = flattenPkgs(getPkgsForConsole(consoleType));
    const missing = getMissingCovers(dirs, req.query.platform || 'all');

    res.json({
      console: consoleType,
      missingCount: missing.length,
      missing
    });
  } catch (error) {
    next(error);
  }
});

function getCoverResultCounts(results = []) {
  return {
    downloaded: results.filter((item) => item.status === 'downloaded').length,
    skipped: results.filter((item) => item.status === 'skipped').length,
    failed: results.filter((item) => item.status === 'failed').length,
    info: results.filter((item) => item.status === 'info').length
  };
}

function buildCoverDownloadResponse(checked, results = []) {
  const counts = getCoverResultCounts(results);

  return {
    message: checked === 0
      ? 'No missing covers or thumbnails found'
      : `Cover download finished: ${counts.downloaded} downloaded, ${counts.skipped} skipped, ${counts.failed} failed`,
    checked,
    downloaded: counts.downloaded,
    skipped: counts.skipped,
    failed: counts.failed,
    info: counts.info,
    results
  };
}

async function runMissingCoverDownload(onProgress = null, consoleType = 'ps4', platformFilter = 'all') {
  const emit = (payload) => {
    if (typeof onProgress === 'function') {
      onProgress(payload);
    }
  };

  const dirs = flattenPkgs(getPkgsForConsole(consoleType));
  const missing = getMissingCovers(dirs, platformFilter);

  emit({
    kind: 'start',
    checked: missing.length,
    counts: { downloaded: 0, skipped: 0, failed: 0, info: 0 }
  });

  if (missing.length === 0) {
    const emptyResult = buildCoverDownloadResponse(0, []);
    emit({ kind: 'done', result: emptyResult });
    return emptyResult;
  }

  let coverMap = {};
  const results = [];

  try {
    if (missing.some((item) => item.platform === 'ps4')) {
      coverMap = await loadCoverMap();
    }
  } catch (error) {
    const infoItem = {
      package: 'cover-map',
      type: 'info',
      status: 'info',
      reason: `Could not load GitHub cover map, trying fallback searches only: ${error.message}`
    };

    results.push(infoItem);
    emit({
      kind: 'item-result',
      index: 0,
      total: missing.length,
      item: infoItem,
      counts: getCoverResultCounts(results)
    });
  }

  for (let i = 0; i < missing.length; i += 1) {
    const item = missing[i];
    const titleId = extractTitleId(item.lookupText);

    emit({
      kind: 'item-start',
      index: i + 1,
      total: missing.length,
      item: {
        package: item.package || item.name,
        type: item.type,
        titleId,
        searchTitle: item.searchTitle
      },
      counts: getCoverResultCounts(results)
    });

    let resultItem = null;
    let lookup = null;

    try {
      lookup = await withTimeout(
        findCoverUrlForPlatform(titleId, coverMap, item),
        coverItemTimeoutMs,
        `Timed out after ${coverItemTimeoutMs}ms while searching ${item.type} - ${item.package || item.name}`
      );
    } catch (error) {
      let timeoutRecovered = false;

      if (titleId && isCusaTitleId(titleId) && coverEnableOrbisPatches) {
        try {
          emit({
            kind: 'item-start',
            index: i + 1,
            total: missing.length,
            item: {
              package: item.package || item.name,
              type: item.type,
              titleId,
              searchTitle: item.searchTitle,
              fallback: 'Trying ORBISPatches after timeout'
            },
            counts: getCoverResultCounts(results)
          });

          const orbisLookup = await withTimeout(
            findCoverUrlFromOrbisPatches(titleId),
            Math.min(coverItemTimeoutMs, 15000),
            `ORBISPatches fallback timed out for ${titleId}`
          );

          if (orbisLookup.url) {
            const targetDir = item.type === 'thumbnail' ? thumbnailImagesPath : coverImagesPath;
            const savedAs = await downloadImageToFolder(orbisLookup.url, item.targetName, targetDir);

            resultItem = {
              package: item.package || item.name,
              type: item.type,
              titleId,
              searchTitle: item.searchTitle,
              status: 'downloaded',
              source: `${orbisLookup.source} after item timeout`,
              savedAs,
              savedTo: item.type === 'thumbnail' ? 'thumbnail' : 'images'
            };

            results.push(resultItem);
            timeoutRecovered = true;
          }
        } catch (orbisError) {
          // Fall through to skipped item below.
        }
      }

      if (!timeoutRecovered) {
        resultItem = {
          package: item.package || item.name,
          type: item.type,
          targetName: item.targetName,
          titleId,
          searchTitle: item.searchTitle,
          status: 'skipped',
          shortReason: 'Timed out. Moving to next item.',
          reason: `${error.message}. Moving to next item.`
        };

        results.push(resultItem);
      }

      emit({
        kind: 'item-result',
        index: i + 1,
        total: missing.length,
        item: resultItem,
        counts: getCoverResultCounts(results)
      });
      continue;
    }

    if (!lookup.url) {
      resultItem = {
        package: item.package || item.name,
        type: item.type,
        targetName: item.targetName,
        titleId,
        searchTitle: item.searchTitle,
        status: 'skipped',
        shortReason: 'No usable cover found after all sources',
        reason: lookup.reason || 'No cover URL found'
      };
      results.push(resultItem);
      emit({
        kind: 'item-result',
        index: i + 1,
        total: missing.length,
        item: resultItem,
        counts: getCoverResultCounts(results)
      });
      continue;
    }

    try {
      const targetDir = item.type === 'thumbnail' ? thumbnailImagesPath : coverImagesPath;
      const savedAs = await downloadImageToFolder(lookup.url, item.targetName, targetDir);

      resultItem = {
        package: item.package || item.name,
        type: item.type,
        titleId,
        searchTitle: item.searchTitle,
        status: 'downloaded',
        source: lookup.source,
        savedAs,
        savedTo: item.type === 'thumbnail' ? 'thumbnail' : 'images'
      };

      results.push(resultItem);
    } catch (error) {
      let fallbackSaved = false;

      if (['ps4', 'ps5'].includes(item.platform) && item.searchTitle && !String(lookup.source || '').includes('playstation-store-search')) {
        const fallbackLookup = await findCoverUrlByStoreSearch(item.searchTitle);

        if (fallbackLookup.url) {
          try {
            const targetDir = item.type === 'thumbnail' ? thumbnailImagesPath : coverImagesPath;
            const savedAs = await downloadImageToFolder(fallbackLookup.url, item.targetName, targetDir);

            resultItem = {
              package: item.package || item.name,
              type: item.type,
              titleId,
              searchTitle: item.searchTitle,
              status: 'downloaded',
              source: `${fallbackLookup.source} after ${lookup.source} failed`,
              savedAs,
              savedTo: item.type === 'thumbnail' ? 'thumbnail' : 'images'
            };

            results.push(resultItem);
            fallbackSaved = true;
          } catch (fallbackError) {
            // Continue to ORBISPatches final fallback below.
          }
        }
      }

      if (!fallbackSaved && titleId && coverEnableOrbisPatches && !String(lookup.source || '').includes('orbispatches')) {
        const orbisLookup = await findCoverUrlFromOrbisPatches(titleId);

        if (orbisLookup.url) {
          try {
            const targetDir = item.type === 'thumbnail' ? thumbnailImagesPath : coverImagesPath;
            const savedAs = await downloadImageToFolder(orbisLookup.url, item.targetName, targetDir);

            resultItem = {
              package: item.package || item.name,
              type: item.type,
              titleId,
              searchTitle: item.searchTitle,
              status: 'downloaded',
              source: `${orbisLookup.source} after ${lookup.source} failed`,
              savedAs,
              savedTo: item.type === 'thumbnail' ? 'thumbnail' : 'images'
            };

            results.push(resultItem);
            fallbackSaved = true;
          } catch (orbisError) {
            resultItem = {
              package: item.package || item.name,
              type: item.type,
              targetName: item.targetName,
              titleId,
              searchTitle: item.searchTitle,
              status: 'failed',
              source: `${lookup.source}; final fallback ${orbisLookup.source}`,
              reason: `${error.message}; final fallback failed: ${orbisError.message}`
            };

            results.push(resultItem);
            fallbackSaved = true;
          }
        }
      }

      if (!fallbackSaved) {
        resultItem = {
          package: item.package || item.name,
          type: item.type,
          targetName: item.targetName,
          titleId,
          searchTitle: item.searchTitle,
          status: 'failed',
          source: lookup.source,
          reason: error.message
        };

        results.push(resultItem);
      }
    }

    emit({
      kind: 'item-result',
      index: i + 1,
      total: missing.length,
      item: resultItem,
      counts: getCoverResultCounts(results)
    });
  }

  const finalResult = buildCoverDownloadResponse(missing.length, results);
  emit({ kind: 'done', result: finalResult });
  return finalResult;
}

app.post('/api/covers/download-missing', async (req, res) => {
  try {
    const consoleType = getRequestedConsoleType(req);
    const result = await runMissingCoverDownload(null, consoleType, req.query.platform || 'all');
    res.json({ ...result, console: consoleType });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get('/api/covers/download-missing/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  let closed = false;
  const keepAlive = setInterval(() => {
    if (!closed) {
      res.write(': ping\n\n');
    }
  }, 15000);

  req.on('close', () => {
    closed = true;
  });

  const send = (payload) => {
    if (!closed) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  try {
    const consoleType = getRequestedConsoleType(req);
    await runMissingCoverDownload(send, consoleType, req.query.platform || 'all');
  } catch (error) {
    send({ kind: 'error', message: error.message });
  } finally {
    clearInterval(keepAlive);
    if (!closed) {
      res.end();
    }
  }
});


app.get('/api/install-queue', (req, res) => {
  res.json(getInstallQueueSnapshot());
});

app.post('/api/install-queue/clear-completed', (req, res) => {
  installQueue = installQueue.filter((job) => ['queued', 'running'].includes(job.status));
  res.json(getInstallQueueSnapshot());
});

app.post('/install', async (req, res) => {
  try {
    const filepath = resolvePkgPath(req.body.filepath);
    const info = getPkgLibraryInfo(filepath);
    const job = enqueueInstallJob({
      consoleType: 'ps4',
      filepath,
      title: path.basename(filepath),
      platformLabel: info?.platformLabel || 'PS4'
    });

    const position = getInstallQueuePosition(job.id);

    res.status(202).json({
      ok: true,
      queued: true,
      job: getPublicInstallJob(job),
      queue: getInstallQueueSnapshot(),
      message: position > 1
        ? `Queued for PS4 at position ${position}`
        : `Queued for PS4 and starting now`
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('Server error');
});

app.listen(port, () => {
  console.log(`PS4/PS5 PKG sender listening on port ${port} serving files from ${staticFilesPath}`);
  console.log(`PS5 Relapse static path: ${ps5RelapseDir}`);
  console.log(`PS5 payload directory: ${ps5PayloadDir}`);
  console.log(`PS5 homebrew directory: ${ps5HomebrewDir}`);
  console.log(`PS2 games directory: ${ps2GamePath}`);
  console.log(`PS2 games remote root: ${ps2GameRemoteRoot}`);
  console.log(`PCSX2 BIOS remote dir: ${pcsx2BiosRemoteDir}`);
});

function flattenPkgs(pkgs) {
  return Object.keys(pkgs)
    .sort((a, b) => a.localeCompare(b))
    .map((root) => {
      const rootPkgs = pkgs[root].sort((a, b) => a.name.localeCompare(b.name));
      rootPkgs.forEach((pkg) => {
        pkg.displayName = getPkgDisplayName(pkg);
        pkg.shortDisplayName = pkg.shortDisplayName || pkg.displayName;
        pkg.platformLabel = pkg.platformLabel || 'PS4';
        pkg.platform = String(pkg.platform || pkg.platformLabel).toLowerCase();
        pkg.actionType = pkg.actionType || (pkg.platform === 'ps2' ? 'ps2-upload' : (pkg.platform === 'switch' ? 'switch-upload' : (pkg.platform === 'retro' ? 'retro-upload' : 'pkg-install')));
        pkg.actionLabel = pkg.actionLabel || (pkg.platform === 'ps2' ? 'Upload to PCSX2' : (pkg.platform === 'switch' ? 'Upload to ProsperoEden' : (pkg.platform === 'retro' ? 'Upload to RetroArch' : 'Install')));
        pkg.actionIcon = pkg.actionIcon || ((pkg.platform === 'ps2' || pkg.platform === 'switch' || pkg.platform === 'retro') ? 'fa-upload' : 'fa-cloud-arrow-down');
      });
      const bytes = rootPkgs.reduce((sum, pkg) => sum + pkg.bytes, 0);
      const firstPkg = rootPkgs[0] || { imgname: 'folder.png', platformLabel: 'PS4', root };
      const folderThumbBase = firstPkg.root || root;
      const folderThumbname = resolveExistingCoverFilename(thumbnailImagesPath, `${safeFileBase(folderThumbBase)}.jpg`);

      return {
        id: crypto.randomUUID(),
        root,
        count: rootPkgs.length,
        unitLabel: ['ps2', 'switch', 'retro'].includes(String(firstPkg.platform || firstPkg.platformLabel || '').toLowerCase()) ? 'game' : 'pkg',
        platformLabel: firstPkg.platformLabel || 'PS4',
        platform: String(firstPkg.platform || firstPkg.platformLabel || 'ps4').toLowerCase(),
        bytes,
        folderImgname: firstPkg.imgname,
        folderThumbname,
        folderThumbUrl: encodePublicImageUrl('thumbnail', folderThumbname),
        folderFallbackThumbUrl: firstPkg.imgUrl || encodePublicImageUrl('images', firstPkg.imgname || 'folder.png'),
        pkgs: rootPkgs
      };
    });
}


function getPkgsForConsole(consoleType = 'ps4') {
  const isPs5 = String(consoleType).toLowerCase() === 'ps5';

  if (isPs5) {
    return mergePkgMaps(
      getPkgsFromRoot(ps4PkgPath, 'PS4', true),
      getPkgsFromRoot(ps5PkgPath, 'PS5', true),
      getPs2GamesFromRoot(ps2GamePath, true),
      getSwitchGamesFromRoot(switchGamePath, true),
      getRetroGamesForLibrary(true)
    );
  }

  return getPkgsFromRoot(ps4PkgPath, 'PS4', false);
}

function mergePkgMaps(...maps) {
  const merged = {};

  maps.forEach((map) => {
    Object.entries(map || {}).forEach(([root, pkgs]) => {
      if (!merged[root]) merged[root] = [];
      merged[root].push(...pkgs);
    });
  });

  return merged;
}

function getPkgs() {
  return getPkgsFromRoot(ps4PkgPath, 'PS4', false);
}

function getPkgsFromRoot(rootPath, platform = 'PS4', prefixRoot = false) {
  const filelist = {};
  const basePath = path.resolve(rootPath);
  const platformLabel = String(platform || 'PS4').toUpperCase();

  if (!fs.existsSync(basePath)) {
    return filelist;
  }

  function walkSync(dir) {
    const files = fs.readdirSync(dir, { withFileTypes: true });

    files.forEach((file) => {
      const filepath = path.join(dir, file.name);

      if (file.isDirectory()) {
        walkSync(filepath);
        return;
      }

      if (!file.isFile() || path.extname(file.name).toLowerCase() !== '.pkg') {
        return;
      }

      const stat = fs.statSync(filepath);
      const relativePath = path.relative(basePath, filepath);
      const relativeDir = path.dirname(relativePath);
      const name = path.basename(filepath);
      const fileBaseName = path.parse(name).name;

      // If a PKG is placed directly in PS4Games/PS5Games, do not show it as "Root".
      // Use the PKG filename without .pkg as the virtual folder name instead.
      const dirname = relativeDir === '.' ? fileBaseName : relativeDir;
      const rawRoot = relativeDir === '.' ? fileBaseName : (dirname.split(path.sep)[0] || fileBaseName || 'Root');
      const root = prefixRoot ? `${platformLabel} / ${rawRoot}` : rawRoot;

      if (!filelist[root]) filelist[root] = [];

      filelist[root].push({
        filepath,
        relativePath,
        dir: dirname,
        root: rawRoot,
        displayRoot: root,
        name,
        platform: platformLabel.toLowerCase(),
        platformLabel,
        libraryRoot: basePath,
        pkgUrlPrefix: platformLabel.toLowerCase(),
        imgname: getCoverImageNameForFile(filepath),
        imgUrl: encodePublicImageUrl('images', getCoverImageNameForFile(filepath)),
        size: formatFileSize(stat.size),
        bytes: stat.size,
        searchText: `${platformLabel} ${root} ${dirname} ${name}`.toLowerCase()
      });
    });
  }

  walkSync(basePath);
  return filelist;
}

function isPs2GameFile(filename) {
  return ps2GameExtensions.includes(path.extname(String(filename || '')).toLowerCase());
}

function getPs2GamesFromRoot(rootPath, prefixRoot = false) {
  const filelist = {};
  const basePath = path.resolve(rootPath);
  const platformLabel = 'PS2';

  if (!fs.existsSync(basePath)) {
    return filelist;
  }

  function walkSync(dir) {
    const files = fs.readdirSync(dir, { withFileTypes: true });

    files.forEach((file) => {
      const filepath = path.join(dir, file.name);

      if (file.isDirectory()) {
        walkSync(filepath);
        return;
      }

      if (!file.isFile() || !isPs2GameFile(file.name)) {
        return;
      }

      const stat = fs.statSync(filepath);
      const relativePath = path.relative(basePath, filepath);
      const relativeDir = path.dirname(relativePath);
      const name = path.basename(filepath);
      const fileBaseName = path.parse(name).name;
      const dirname = relativeDir === '.' ? fileBaseName : relativeDir;

      const rawRoot = relativeDir === '.' ? fileBaseName : (dirname.split(path.sep)[0] || fileBaseName || 'PS2');
      const root = prefixRoot ? `${platformLabel} / ${rawRoot}` : rawRoot;

      if (!filelist[root]) filelist[root] = [];

      filelist[root].push({
        filepath,
        relativePath,
        dir: dirname,
        root: rawRoot,
        displayRoot: root,
        name,
        platform: 'ps2',
        platformLabel,
        libraryRoot: basePath,
        pkgUrlPrefix: 'ps2',
        imgname: getCoverImageNameForFile(filepath),
        imgUrl: encodePublicImageUrl('images', getCoverImageNameForFile(filepath)),
        size: formatFileSize(stat.size),
        bytes: stat.size,
        actionType: 'ps2-upload',
        actionLabel: 'Upload to PCSX2',
        actionIcon: 'fa-upload',
        searchText: `${platformLabel} ${root} ${dirname} ${name}`.toLowerCase()
      });
    });
  }

  walkSync(basePath);
  return filelist;
}

function isSwitchGameFile(filename) {
  return switchGameExtensions.includes(path.extname(String(filename || '')).toLowerCase());
}

function getSwitchGamesFromRoot(rootPath, prefixRoot = false) {
  const filelist = {};
  const basePath = path.resolve(rootPath);
  const platformLabel = 'Switch';

  if (!fs.existsSync(basePath)) {
    return filelist;
  }

  function walkSync(dir) {
    const files = fs.readdirSync(dir, { withFileTypes: true });

    files.forEach((file) => {
      const filepath = path.join(dir, file.name);

      if (file.isDirectory()) {
        walkSync(filepath);
        return;
      }

      if (!file.isFile() || !isSwitchGameFile(file.name)) {
        return;
      }

      const stat = fs.statSync(filepath);
      const relativePath = path.relative(basePath, filepath);
      const relativeDir = path.dirname(relativePath);
      const name = path.basename(filepath);
      const fileBaseName = path.parse(name).name;
      const dirname = relativeDir === '.' ? fileBaseName : relativeDir;
      const rawRoot = relativeDir === '.' ? fileBaseName : (dirname.split(path.sep)[0] || fileBaseName || 'Switch');
      const root = prefixRoot ? `${platformLabel} / ${rawRoot}` : rawRoot;

      if (!filelist[root]) filelist[root] = [];

      filelist[root].push({
        filepath,
        relativePath,
        dir: dirname,
        root: rawRoot,
        displayRoot: root,
        name,
        platform: 'switch',
        platformLabel,
        libraryRoot: basePath,
        pkgUrlPrefix: 'switch',
        imgname: getCoverImageNameForFile(filepath),
        imgUrl: encodePublicImageUrl('images', getCoverImageNameForFile(filepath)),
        size: formatFileSize(stat.size),
        bytes: stat.size,
        actionType: 'switch-upload',
        actionLabel: 'Upload to ProsperoEden',
        actionIcon: 'fa-upload',
        searchText: `${platformLabel} Nintendo Switch ${root} ${dirname} ${name}`.toLowerCase()
      });
    });
  }

  walkSync(basePath);
  return filelist;
}


function isPs1GameFile(filename) {
  return ps1GameExtensions.includes(path.extname(String(filename || '')).toLowerCase());
}

function isRetroGameFile(filename) {
  return retroGameExtensions.includes(path.extname(String(filename || '')).toLowerCase());
}

const retroSystemFolderAliases = new Map(Object.entries({
  '3do': '3do',
  'the 3do company - 3do': '3do',
  'amiga': 'amiga',
  'commodore - amiga': 'amiga',
  'amstrad cpc': 'amstradcpc',
  'amstrad - cpc': 'amstradcpc',
  'arcade': 'arcade',
  'mame': 'mame',
  'fbneo': 'fbneo',
  'finalburn neo': 'fbneo',
  'finalburnneo': 'fbneo',
  'atomiswave': 'atomiswave',
  'naomi': 'naomi',
  'naomi2': 'naomi2',
  'nes': 'nes',
  'famicom': 'nes',
  'nintendo - nintendo entertainment system': 'nes',
  'snes': 'snes',
  'super nintendo': 'snes',
  'super nintendo entertainment system': 'snes',
  'nintendo - super nintendo entertainment system': 'snes',
  'n64': 'n64',
  'nintendo 64': 'n64',
  'nintendo - nintendo 64': 'n64',
  'gb': 'gb',
  'game boy': 'gb',
  'gameboy': 'gb',
  'nintendo - game boy': 'gb',
  'gbc': 'gbc',
  'game boy color': 'gbc',
  'gameboy color': 'gbc',
  'nintendo - game boy color': 'gbc',
  'gba': 'gba',
  'game boy advance': 'gba',
  'gameboy advance': 'gba',
  'nintendo - game boy advance': 'gba',
  'nds': 'nds',
  'ds': 'nds',
  'nintendo ds': 'nds',
  'nintendo - nintendo ds': 'nds',
  '3ds': 'n3ds',
  'nintendo 3ds': 'n3ds',
  'nintendo - nintendo 3ds': 'n3ds',
  'gc': 'gc',
  'gamecube': 'gc',
  'nintendo gamecube': 'gc',
  'wii': 'wii',
  'wiiu': 'wiiu',
  'wii u': 'wiiu',
  'virtualboy': 'virtualboy',
  'virtual boy': 'virtualboy',
  'megadrive': 'megadrive',
  'mega drive': 'megadrive',
  'genesis': 'megadrive',
  'sega genesis': 'megadrive',
  'sega - mega drive - genesis': 'megadrive',
  'mastersystem': 'mastersystem',
  'master system': 'mastersystem',
  'sega master system': 'mastersystem',
  'gamegear': 'gamegear',
  'game gear': 'gamegear',
  'sega game gear': 'gamegear',
  '32x': 'sega32x',
  'sega 32x': 'sega32x',
  'segacd': 'segacd',
  'sega cd': 'segacd',
  'mega cd': 'segacd',
  'saturn': 'saturn',
  'sega saturn': 'saturn',
  'sega - saturn': 'saturn',
  'dreamcast': 'dreamcast',
  'sega dreamcast': 'dreamcast',
  'sega - dreamcast': 'dreamcast',
  'sg1000': 'sg1000',
  'sg-1000': 'sg1000',
  'psx': 'psx',
  'ps1': 'psx',
  'playstation': 'psx',
  'playstation 1': 'psx',
  'sony playstation': 'psx',
  'sony - playstation': 'psx',
  'psp': 'psp',
  'playstation portable': 'psp',
  'sony - playstation portable': 'psp',
  'pcengine': 'pcengine',
  'pc engine': 'pcengine',
  'turbografx': 'pcengine',
  'turbografx 16': 'pcengine',
  'nec - pc engine - turbografx 16': 'pcengine',
  'pcenginecd': 'pcenginecd',
  'pc engine cd': 'pcenginecd',
  'turbografx cd': 'pcenginecd',
  'neogeo': 'neogeo',
  'neo geo': 'neogeo',
  'neogeocd': 'neogeocd',
  'neo geo cd': 'neogeocd',
  'ngp': 'ngp',
  'neo geo pocket': 'ngp',
  'ngpc': 'ngpc',
  'neo geo pocket color': 'ngpc',
  'wonderswan': 'wonderswan',
  'wonderswancolor': 'wonderswancolor',
  'wonderswan color': 'wonderswancolor',
  'atari2600': 'atari2600',
  'atari 2600': 'atari2600',
  'atari - 2600': 'atari2600',
  'atari5200': 'atari5200',
  'atari 5200': 'atari5200',
  'atari7800': 'atari7800',
  'atari 7800': 'atari7800',
  'atarilynx': 'atarilynx',
  'atari lynx': 'atarilynx',
  'atarijaguar': 'atarijaguar',
  'atari jaguar': 'atarijaguar',
  'atarist': 'atarist',
  'atari st': 'atarist',
  'colecovision': 'colecovision',
  'coleco colecovision': 'colecovision',
  'coleco - colecovision': 'colecovision',
  'intellivision': 'intellivision',
  'vectrex': 'vectrex',
  'c64': 'c64',
  'commodore 64': 'c64',
  'commodore - 64': 'c64',
  'dos': 'dos',
  'msdos': 'dos',
  'ms-dos': 'dos',
  'doom': 'doom',
  'quake': 'quake',
  'scummvm': 'scummvm',
  'zxspectrum': 'zxspectrum',
  'zx spectrum': 'zxspectrum',
  'sinclair - zx spectrum': 'zxspectrum',
  'tic80': 'tic80',
  'tic-80': 'tic80',
  'pico8': 'pico8',
  'pico-8': 'pico8'
}));

function normalizeRetroSystemKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[_\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getRetroSystemRemoteFolder(systemFolder) {
  const key = normalizeRetroSystemKey(systemFolder);
  const alias = retroSystemFolderAliases.get(key);

  if (alias) {
    return alias;
  }

  return key.replace(/[^a-z0-9]+/g, '') || 'roms';
}

function safeRetroRemoteFolderName(value) {
  return String(value || 'Retro')
    .replace(/[\\/\x00-\x1F]/g, '_')
    .replace(/^[.]+$/, 'Retro')
    .trim()
    .slice(0, 120) || 'Retro';
}

function getPs1GamesFromRoot(rootPath, prefixRoot = false) {
  const filelist = {};
  const basePath = path.resolve(rootPath);
  const platformLabel = 'PS1 Retro';

  if (!fs.existsSync(basePath)) {
    return filelist;
  }

  function walkSync(dir) {
    const files = fs.readdirSync(dir, { withFileTypes: true });

    files.forEach((file) => {
      const filepath = path.join(dir, file.name);

      if (file.isDirectory()) {
        walkSync(filepath);
        return;
      }

      if (!file.isFile() || !isPs1GameFile(file.name)) {
        return;
      }

      const stat = fs.statSync(filepath);
      const relativePath = path.relative(basePath, filepath);
      const relativeDir = path.dirname(relativePath);
      const name = path.basename(filepath);
      const fileBaseName = path.parse(name).name;
      const dirname = relativeDir === '.' ? fileBaseName : relativeDir;

      // PS1 games often live in one folder per game because multi-file discs use .cue/.bin.
      // Keep the file/folder path in the row, but collect every PS1 item under one accordion folder.
      const rawRoot = 'PS1';
      const root = prefixRoot ? 'Retro / PS1' : rawRoot;

      if (!filelist[root]) filelist[root] = [];

      filelist[root].push({
        filepath,
        relativePath,
        dir: dirname,
        root: rawRoot,
        displayRoot: root,
        name,
        platform: 'retro',
        platformLabel,
        libraryRoot: basePath,
        pkgUrlPrefix: 'ps1',
        imgname: getCoverImageNameForFile(filepath),
        imgUrl: encodePublicImageUrl('images', getCoverImageNameForFile(filepath)),
        size: formatFileSize(stat.size),
        bytes: stat.size,
        actionType: 'retro-upload',
        actionLabel: 'Upload to RetroArch',
        actionIcon: 'fa-upload',
        retroSystem: 'psx',
        searchText: `Retro PS1 PlayStation psx ${root} ${dirname} ${name}`.toLowerCase()
      });
    });
  }

  walkSync(basePath);
  return filelist;
}

function getRetroGamesFromRoot(rootPath, prefixRoot = false) {
  const filelist = {};
  const basePath = path.resolve(rootPath);
  const platformLabel = 'Retro';

  if (!fs.existsSync(basePath)) {
    return filelist;
  }

  function walkSync(dir) {
    const files = fs.readdirSync(dir, { withFileTypes: true });

    files.forEach((file) => {
      const filepath = path.join(dir, file.name);

      if (file.isDirectory()) {
        walkSync(filepath);
        return;
      }

      if (!file.isFile() || !isRetroGameFile(file.name)) {
        return;
      }

      const stat = fs.statSync(filepath);
      const relativePath = path.relative(basePath, filepath);
      const relativeParts = relativePath.split(path.sep).filter(Boolean);
      const sourceSystem = relativeParts.length > 1 ? relativeParts[0] : 'Retro';
      const retroSystem = safeRetroRemoteFolderName(sourceSystem);
      const relativeDir = path.dirname(relativePath);
      const name = path.basename(filepath);
      const fileBaseName = path.parse(name).name;
      const dirname = relativeDir === '.' ? fileBaseName : relativeDir;
      const rawRoot = relativeDir === '.' ? fileBaseName : (dirname.split(path.sep)[0] || fileBaseName || 'Retro');
      const root = prefixRoot ? `Retro / ${rawRoot}` : rawRoot;

      if (!filelist[root]) filelist[root] = [];

      filelist[root].push({
        filepath,
        relativePath,
        dir: dirname,
        root: rawRoot,
        displayRoot: root,
        name,
        platform: 'retro',
        platformLabel,
        libraryRoot: basePath,
        pkgUrlPrefix: 'retro',
        imgname: getCoverImageNameForFile(filepath),
        imgUrl: encodePublicImageUrl('images', getCoverImageNameForFile(filepath)),
        size: formatFileSize(stat.size),
        bytes: stat.size,
        actionType: 'retro-upload',
        actionLabel: `Upload to ${retroSystem}`,
        actionIcon: 'fa-upload',
        retroSystem,
        searchText: `Retro ${retroSystem} ${sourceSystem} ${root} ${dirname} ${name}`.toLowerCase()
      });
    });
  }

  walkSync(basePath);
  return filelist;
}

function getRetroGamesForLibrary(prefixRoot = false) {
  return mergePkgMaps(
    getPs1GamesFromRoot(ps1GamePath, prefixRoot),
    getRetroGamesFromRoot(retroGamePath, prefixRoot)
  );
}

function getPkgLibraryInfo(filepath) {
  const requestedPath = path.resolve(String(filepath || ''));
  const candidates = [
    { root: ps4PkgPath, platform: 'ps4', platformLabel: 'PS4' },
    { root: ps5PkgPath, platform: 'ps5', platformLabel: 'PS5' },
    { root: ps2GamePath, platform: 'ps2', platformLabel: 'PS2' },
    { root: switchGamePath, platform: 'switch', platformLabel: 'Switch' },
    { root: ps1GamePath, platform: 'retro', platformLabel: 'PS1 Retro', retroType: 'ps1' },
    { root: retroGamePath, platform: 'retro', platformLabel: 'Retro', retroType: 'retro' }
  ];

  for (const candidate of candidates) {
    const rootPath = path.resolve(candidate.root);
    const relative = path.relative(rootPath, requestedPath);

    if (requestedPath && !relative.startsWith('..') && !path.isAbsolute(relative)) {
      return {
        ...candidate,
        root: rootPath,
        relative
      };
    }
  }

  return null;
}

function resolvePkgPathForConsole(filepath, consoleType = 'ps4') {
  const requestedPath = path.resolve(String(filepath || ''));
  const info = getPkgLibraryInfo(requestedPath);
  const targetConsole = String(consoleType || 'ps4').toLowerCase();

  if (!info) {
    throw new Error('Invalid package path');
  }

  if (targetConsole === 'ps4' && info.platform !== 'ps4') {
    throw new Error('PS4 view can only install packages from PS4Games');
  }

  if (targetConsole === 'ps5' && !['ps4', 'ps5', 'ps2', 'switch', 'retro'].includes(info.platform)) {
    throw new Error('PS5 view can only use packages from PS4Games/PS5Games, PS2 games from PS2Games, Switch games from SwitchGames, or Retro games from PS1Games/Retro');
  }

  if (!fs.existsSync(requestedPath)) {
    throw new Error(info.platform === 'ps2' ? 'PS2 game not found' : (info.platform === 'retro' ? 'Retro game not found' : 'Package not found'));
  }

  if (info.platform === 'ps2') {
    if (!isPs2GameFile(requestedPath)) {
      throw new Error(`Unsupported PS2 game file type. Allowed: ${ps2GameExtensions.join(', ')}`);
    }
  } else if (info.platform === 'switch') {
    if (!isSwitchGameFile(requestedPath)) {
      throw new Error(`Unsupported Nintendo Switch game file type. Allowed: ${switchGameExtensions.join(', ')}`);
    }
  } else if (info.platform === 'retro') {
    if (info.retroType === 'ps1') {
      if (!isPs1GameFile(requestedPath)) {
        throw new Error(`Unsupported PS1 game file type. Allowed: ${ps1GameExtensions.join(', ')}`);
      }
    } else if (!isRetroGameFile(requestedPath)) {
      throw new Error(`Unsupported Retro game file type. Allowed: ${retroGameExtensions.join(', ')}`);
    }
  } else if (path.extname(requestedPath).toLowerCase() !== '.pkg') {
    throw new Error('Package not found');
  }

  return requestedPath;
}

function resolvePkgPath(filepath) {
  return resolvePkgPathForConsole(filepath, 'ps4');
}

function encodeRelativeUrlForRoot(rootPath, filepath) {
  return path.relative(rootPath, filepath)
    .split(path.sep)
    .map(encodeURIComponent)
    .join('/');
}

function encodeRelativeUrl(filepath) {
  return encodeRelativeUrlForRoot(ps4PkgPath, filepath);
}

function buildPublicPkgUrl(filepath) {
  const info = getPkgLibraryInfo(filepath);

  if (!info) {
    throw new Error('Invalid package path');
  }

  return `${publicBaseUrl}/pkgfiles/${info.platform}/${encodeRelativeUrlForRoot(info.root, filepath)}`;
}

function buildPs5UploadEnginePath(filepath) {
  const info = getPkgLibraryInfo(filepath);

  if (!info) {
    throw new Error('Invalid package path');
  }

  const folder = info.platform === 'ps5' ? 'PS5' : 'PS4';
  const relative = info.relative
    .split(path.sep)
    .filter(Boolean)
    .join('/');

  return `/pkgs/${folder}/${relative}`;
}

function buildPs5UploadOpenResponse(filepath) {
  const info = getPkgLibraryInfo(filepath);
  const packageName = path.basename(filepath);
  const enginePath = buildPs5UploadEnginePath(filepath);

  return {
    ok: true,
    ps5upload: true,
    installMode: 'ps5upload',
    message: `Open PS5Upload to install ${packageName}`,
    package: packageName,
    platform: info?.platformLabel || 'PS5',
    packagePath: enginePath,
    openUrl: ps5UploadWebUrl,
    webUrl: ps5UploadWebUrl,
    internalUrl: ps5UploadInternalUrl,
    note: 'PS5Upload is used because the active PS5 payload listens on 9113/9114, not etaHEN DPI 9090.'
  };
}

function normalizePs5UploadAddr(host) {
  const raw = String(host || process.env.PS5_ADDR || currentPS5ipadr || '').trim();

  if (!raw) {
    throw new Error('Missing PS5 address for PS5Upload');
  }

  const clean = raw
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .trim();

  if (!clean) {
    throw new Error('Missing PS5 address for PS5Upload');
  }

  return clean.includes(':') ? clean : `${clean}:${ps5UploadRuntimePort}`;
}

function ps5UploadTitleIdFromContentId(contentId) {
  const match = String(contentId || '').match(/^[A-Z]{2}\d{4}-([A-Z]{4}\d{5})_/i);
  return match ? match[1].toUpperCase() : null;
}

async function ps5UploadFetchJson(pathname, options = {}, timeoutMs = 30000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${ps5UploadInternalUrl}${pathname}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {})
      },
      signal: options.signal || controller.signal
    });

    const text = await response.text();
    let data = null;

    try {
      data = text ? JSON.parse(text) : null;
    } catch (error) {
      data = { message: text };
    }

    if (!response.ok) {
      const message = data?.error || data?.message || text || `PS5Upload HTTP ${response.status}`;
      throw new Error(message);
    }

    return data || {};
  } finally {
    clearTimeout(timeout);
  }
}

async function ps5UploadReadPackageMetadata(filepath) {
  try {
    return await ps5UploadFetchJson('/api/pkg/parse-split', {
      method: 'POST',
      body: JSON.stringify({ path: filepath })
    }, 120000);
  } catch (error) {
    console.warn(`PS5Upload package metadata read failed for ${filepath}: ${error.message}`);
    return {};
  }
}

function getPs5UploadStatusMessage(status = {}, packageName = 'Package') {
  if (status.note) return status.note;

  const phase = String(status.phase || '').toLowerCase();
  const metrics = status.metrics || {};
  const total = Number(metrics.total_bytes || status.total || 0);
  const done = Math.max(
    Number(metrics.served_bytes || 0),
    Number(status.installedBytes || 0),
    Number(status.transferBytes || 0)
  );

  const pct = total > 0 ? ` ${Math.min(99, Math.floor((done / total) * 100))}%` : '';

  if (phase === 'queued') return `Waiting for PS5Upload to start ${packageName}`;
  if (phase === 'resolve') return `Preparing ${packageName}`;
  if (phase === 'deliver' || phase === 'download') return `Streaming ${packageName} to the PS5${pct}`;
  if (phase === 'install' || phase === 'verify') return `Installing ${packageName} on the PS5${pct}`;
  if (phase === 'done') return `Install finished for ${packageName}`;
  if (phase === 'failed') return `Install failed for ${packageName}`;

  return `Installing ${packageName} with PS5Upload${pct}`;
}

async function ps5UploadInstall(filepath, host, onProgress = null) {
  const packageName = path.basename(filepath);
  const ps5Addr = normalizePs5UploadAddr(host);
  const metadata = await ps5UploadReadPackageMetadata(filepath);
  const head = metadata?.head || metadata?.pkg || {};
  const contentId = String(head.content_id || head.contentId || '').trim();
  const titleId = String(head.title_id || head.titleId || ps5UploadTitleIdFromContentId(contentId) || '').trim() || null;
  const category = head.category || null;
  const appVersion = head.app_ver || head.appVer || null;

  const request = {
    ps5_addr: ps5Addr,

    // PS5Upload expects the source enum directly:
    // { host_file: "/path/to/file.pkg" }, { console_path: "..." }, { remote: {...} }, or { url: "..." }.
    // Do not send the old UI queue shape { via: "stream", source: "..." } here.
    source: {
      host_file: filepath
    },

    content_id: contentId,
    title_id: titleId,
    package_app_ver: appVersion,
    category,
    options: {
      allow_destructive_reinstall: true
    }
  };

  const started = await ps5UploadFetchJson('/api/pkg/install', {
    method: 'POST',
    body: JSON.stringify(request)
  }, 30000);

  if (!started.ok || !started.job) {
    throw new Error(started.error || started.message || 'PS5Upload did not start the install job');
  }

  const startedAt = Date.now();

  while (true) {
    if (Date.now() - startedAt > ps5UploadInstallTimeoutMs) {
      throw new Error(`PS5Upload install timed out for ${packageName}`);
    }

    const status = await ps5UploadFetchJson(`/api/pkg/install/status?job=${encodeURIComponent(started.job)}`, {}, 30000);
    const message = getPs5UploadStatusMessage(status, packageName);

    if (typeof onProgress === 'function') {
      onProgress(status, message);
    }

    if (status.phase === 'done' || status.phase === 'failed') {
      const verdict = status.verdict || status.result?.verdict || '';
      const ok = status.phase === 'done' && !['failed', 'rejected'].includes(String(verdict).toLowerCase());

      if (!ok) {
        const errorMessage = status.error || status.errMessage || status.message || status.hint || `PS5Upload install failed for ${packageName}`;
        throw new Error(errorMessage);
      }

      return {
        ok: true,
        installMode: 'ps5upload',
        message: message || `PS5Upload installed ${packageName}`,
        package: packageName,
        ps5_addr: ps5Addr,
        source: filepath,
        job: started.job,
        contentId,
        titleId,
        category,
        status
      };
    }

    await wait(ps5UploadInstallPollMs);
  }
}

function toPosixRelativePath(value) {
  return String(value || '')
    .split(path.sep)
    .filter(Boolean)
    .join('/');
}

function posixDirname(value) {
  const clean = String(value || '').replace(/\/+/g, '/');
  const index = clean.lastIndexOf('/');
  return index <= 0 ? '/' : clean.slice(0, index);
}

async function ps5UploadMkdirp(addr, targetPath) {
  const clean = String(targetPath || '').replace(/\/+/g, '/').replace(/\/+$/, '');
  if (!clean || clean === '/') return;

  const parts = clean.split('/').filter(Boolean);
  let current = clean.startsWith('/') ? '' : '';

  for (const part of parts) {
    current += `/${part}`;
    await ps5UploadMkdir(addr, current).catch(() => {});
  }
}

function getPs2RemotePath(filepath) {
  const relative = toPosixRelativePath(path.relative(ps2GamePath, filepath));
  return `${ps2GameRemoteRoot}/${relative}`.replace(/\/+/g, '/');
}





function getSwitchRemotePath(filepath) {
  const relative = toPosixRelativePath(path.relative(switchGamePath, filepath));
  return `${switchGameRemoteRoot}/${relative}`.replace(/\/+/g, '/');
}


function getRetroRemotePath(filepath) {
  const info = getPkgLibraryInfo(filepath);

  if (!info || info.platform !== 'retro') {
    throw new Error('Invalid Retro game path');
  }

  if (info.retroType === 'ps1') {
    const relative = toPosixRelativePath(path.relative(ps1GamePath, filepath));
    return `${retroRemoteRoot}/psx/${relative}`.replace(/\/+/g, '/');
  }

  const relative = toPosixRelativePath(path.relative(retroGamePath, filepath));
  const parts = relative.split('/').filter(Boolean);
  const sourceSystem = parts.length > 1 ? safeRetroRemoteFolderName(parts.shift()) : 'Retro';
  const rest = parts.length ? parts.join('/') : path.basename(filepath);

  return `${retroRemoteRoot}/${sourceSystem}/${rest}`.replace(/\/+/g, '/');
}

async function ps5UploadUploadRetroGame(filepath, host, onProgress = null) {
  const info = getPkgLibraryInfo(filepath);

  if (!info || info.platform !== 'retro') {
    throw new Error('Invalid Retro game path');
  }

  const retroName = path.basename(filepath);
  const remotePath = getRetroRemotePath(filepath);
  const result = await ps5UploadTransferFile(filepath, remotePath, host, (status, message) => {
    if (typeof onProgress === 'function') {
      onProgress(status, message || `Uploading ${retroName} to RetroArch`);
    }
  });

  return {
    ...result,
    installMode: 'retroupload',
    message: `Uploaded ${retroName} to ${result.remotePath}`,
    game: retroName
  };
}


async function ps5UploadTransferFile(localPath, remotePath, host, onProgress = null) {
  const ps5Addr = normalizePs5UploadAddr(host);
  const fileSize = fs.statSync(localPath).size;
  const safeName = path.basename(localPath);
  const remoteDir = posixDirname(remotePath);

  await ps5UploadMkdirp(ps5Addr, remoteDir);

  const start = await ps5UploadFetchJson('/api/transfer/file', {
    method: 'POST',
    body: JSON.stringify({
      src: localPath,
      dest: remotePath,
      addr: ps5Addr,
      tx_id: null
    })
  }, 30000);

  const jobId = start.job_id || start.jobId || start.id || start.job;

  if (!jobId) {
    throw new Error(`PS5Upload did not return a transfer job id: ${JSON.stringify(start)}`);
  }

  if (typeof onProgress === 'function') {
    onProgress(start, `Uploading ${safeName} to ${remotePath}`);
  }

  const timeoutMs = Math.max(ps5UploadInstallTimeoutMs, Math.ceil(fileSize / 1024 / 1024) * 30000);
  const job = await ps5UploadPollJob(jobId, timeoutMs, (status) => {
    if (typeof onProgress === 'function') {
      onProgress(status, `Uploading ${safeName}`);
    }
  });

  return {
    ok: true,
    message: `Uploaded ${safeName} to ${remotePath}`,
    file: safeName,
    ps5_addr: ps5Addr,
    source: localPath,
    remotePath,
    bytes: fileSize,
    sizeLabel: formatDashboardSize(fileSize),
    jobId,
    job
  };
}

async function ps5UploadUploadSwitchGame(filepath, host, onProgress = null) {
  const info = getPkgLibraryInfo(filepath);

  if (!info || info.platform !== 'switch') {
    throw new Error('Invalid Nintendo Switch game path');
  }

  const result = await ps5UploadTransferFile(filepath, getSwitchRemotePath(filepath), host, onProgress);

  return {
    ...result,
    installMode: 'switchupload',
    message: `Uploaded ${path.basename(filepath)} to ${result.remotePath}`,
    game: path.basename(filepath)
  };
}

async function ps5UploadUploadPs2Game(filepath, host, onProgress = null) {
  const info = getPkgLibraryInfo(filepath);

  if (!info || info.platform !== 'ps2') {
    throw new Error('Invalid PS2 game path');
  }

  const ps2Name = path.basename(filepath);
  const ps5Addr = normalizePs5UploadAddr(host);
  const remotePath = getPs2RemotePath(filepath);
  const remoteDir = posixDirname(remotePath);
  const fileSize = fs.statSync(filepath).size;

  await ps5UploadMkdirp(ps5Addr, remoteDir);

  const start = await ps5UploadFetchJson('/api/transfer/file', {
    method: 'POST',
    body: JSON.stringify({
      src: filepath,
      dest: remotePath,
      addr: ps5Addr,
      tx_id: null
    })
  }, 30000);

  const jobId = start.job_id || start.jobId || start.id || start.job;

  if (!jobId) {
    throw new Error(`PS5Upload did not return a PS2 transfer job id: ${JSON.stringify(start)}`);
  }

  if (typeof onProgress === 'function') {
    onProgress(start, `Uploading ${ps2Name} to ${remotePath}`);
  }

  const timeoutMs = Math.max(ps5UploadInstallTimeoutMs, Math.ceil(fileSize / 1024 / 1024) * 30000);
  const job = await ps5UploadPollJob(jobId, timeoutMs, (status) => {
    if (typeof onProgress === 'function') {
      onProgress(status, `Uploading ${ps2Name} to PCSX2 games`);
    }
  });

  return {
    ok: true,
    installMode: 'ps2upload',
    message: `Uploaded ${ps2Name} to ${remotePath}`,
    game: ps2Name,
    ps5_addr: ps5Addr,
    source: filepath,
    remotePath,
    bytes: fileSize,
    sizeLabel: formatDashboardSize(fileSize),
    jobId,
    job
  };
}


function ensureProsperoEdenUploadTempDir() {
  fs.mkdirSync(prosperoEdenUploadTempDir, { recursive: true });
}

function getProsperoEdenTargetConfig(target) {
  const key = String(target || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const configs = {
    keys: {
      label: 'Keys',
      remoteDir: prosperoEdenFolders.keys,
      allowed: ['.keys', '.txt']
    },
    firmware: {
      label: 'Firmware',
      remoteDir: prosperoEdenFolders.firmware,
      allowed: ['.nca', '.cnmt', '.xml', '.tik', '.cert', '.zip']
    },
    updates: {
      label: 'Updates',
      remoteDir: prosperoEdenFolders.updates,
      allowed: ['.nsp', '.nsz', '.nca', '.xci', '.xcz', '.zip']
    },
    mods: {
      label: 'Mods',
      remoteDir: prosperoEdenFolders.mods,
      allowed: []
    },
    roms: {
      label: 'ROMs',
      remoteDir: switchGameRemoteRoot,
      allowed: switchGameExtensions
    }
  };

  if (!configs[key]) {
    throw new Error('Invalid ProsperoEden target. Use keys, firmware, updates, mods, or roms.');
  }

  return { key, ...configs[key] };
}

function safeRemoteRelativePath(value, fallbackName) {
  const raw = String(value || fallbackName || 'upload.bin').replace(/\\/g, '/');
  const parts = raw
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean)
    .filter((part) => part !== '.' && part !== '..')
    .map((part) => part.replace(/[<>:"|?*\x00-\x1F]/g, '_').replace(/\s+/g, ' ').slice(0, 180));

  const clean = parts.join('/');
  return clean || safeUploadBaseName(fallbackName || 'upload.bin');
}

function safeUploadBaseName(value) {
  return path.basename(String(value || 'upload.bin').trim() || 'upload.bin')
    .replace(/[<>:"\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, ' ')
    .slice(0, 180) || 'upload.bin';
}

function validateProsperoEdenUploadName(config, relativePath) {
  const baseName = path.basename(relativePath);
  const ext = path.extname(baseName).toLowerCase();

  if (config.allowed.length && !config.allowed.includes(ext)) {
    throw new Error(`${config.label} upload must end with: ${config.allowed.join(', ')}`);
  }

  if (config.key === 'keys' && !['prod.keys', 'title.keys'].includes(baseName.toLowerCase())) {
    throw new Error('Keys upload should be prod.keys or title.keys');
  }
}

function resolveProsperoEdenTempFile(filename) {
  ensureProsperoEdenUploadTempDir();

  const safeName = `${Date.now()}-${crypto.randomUUID()}-${safeUploadBaseName(filename)}`;
  const tempPath = path.resolve(prosperoEdenUploadTempDir, safeName);

  if (!tempPath.startsWith(prosperoEdenUploadTempDir + path.sep)) {
    throw new Error('Invalid temporary upload path');
  }

  return tempPath;
}

async function uploadProsperoEdenFile(options = {}) {
  const config = getProsperoEdenTargetConfig(options.target);
  const filename = safeUploadBaseName(options.filename || 'upload.bin');
  const relativePath = safeRemoteRelativePath(options.relativePath || filename, filename);
  const host = String(options.host || process.env.PS5_ADDR || currentPS5ipadr || '').trim();

  if (!Buffer.isBuffer(options.buffer) || options.buffer.length === 0) {
    throw new Error('Missing upload body');
  }

  validateProsperoEdenUploadName(config, relativePath);

  const tempPath = resolveProsperoEdenTempFile(filename);
  const remotePath = `${config.remoteDir}/${relativePath}`.replace(/\/+/g, '/');

  try {
    fs.writeFileSync(tempPath, options.buffer);

    const result = await ps5UploadTransferFile(tempPath, remotePath, host, null);

    return {
      ok: true,
      target: config.key,
      message: `Uploaded ${relativePath} to ${remotePath}`,
      remotePath,
      filename,
      relativePath,
      bytes: options.buffer.length,
      sizeLabel: formatDashboardSize(options.buffer.length),
      jobId: result.jobId,
      job: result.job
    };
  } finally {
    fs.rmSync(tempPath, { force: true });
  }
}


function ensurePs5sx2UploadTempDir() {
  fs.mkdirSync(ps5sx2UploadTempDir, { recursive: true });
}

function validatePs5sx2BiosName(relativePath) {
  const baseName = path.basename(String(relativePath || ''));
  const ext = path.extname(baseName).toLowerCase();

  // Some BIOS packs include supporting files without an extension, so only block files when an extension exists and is not allowed.
  if (ext && pcsx2BiosExtensions.length && !pcsx2BiosExtensions.includes(ext)) {
    throw new Error(`BIOS upload must end with: ${pcsx2BiosExtensions.join(', ')}. Extensionless support files are allowed.`);
  }
}

function resolvePs5sx2TempFile(filename) {
  ensurePs5sx2UploadTempDir();

  const safeName = `${Date.now()}-${crypto.randomUUID()}-${safeUploadBaseName(filename || 'bios.bin')}`;
  const tempPath = path.resolve(ps5sx2UploadTempDir, safeName);

  if (!tempPath.startsWith(ps5sx2UploadTempDir + path.sep)) {
    throw new Error('Invalid temporary PS5SX2 upload path');
  }

  return tempPath;
}

async function uploadPs5sx2BiosFile(options = {}) {
  const filename = safeUploadBaseName(options.filename || 'bios.bin');
  const relativePath = safeRemoteRelativePath(options.relativePath || filename, filename);
  const host = String(options.host || process.env.PS5_ADDR || currentPS5ipadr || '').trim();

  if (!Buffer.isBuffer(options.buffer) || options.buffer.length === 0) {
    throw new Error('Missing BIOS upload body');
  }

  validatePs5sx2BiosName(relativePath);

  const tempPath = resolvePs5sx2TempFile(filename);
  const remotePath = `${pcsx2BiosRemoteDir}/${relativePath}`.replace(/\/+/g, '/');

  try {
    fs.writeFileSync(tempPath, options.buffer);

    const result = await ps5UploadTransferFile(tempPath, remotePath, host, null);

    return {
      ok: true,
      target: 'bios',
      message: `Uploaded ${relativePath} to ${remotePath}`,
      remotePath,
      filename,
      relativePath,
      bytes: options.buffer.length,
      sizeLabel: formatDashboardSize(options.buffer.length),
      jobId: result.jobId,
      job: result.job
    };
  } finally {
    fs.rmSync(tempPath, { force: true });
  }
}

function ps4Install(filepath) {
  return new Promise((resolve, reject) => {
    const pkgUri = buildPublicPkgUrl(filepath);
    const ps4ApiUri = `http://${currentPS4ipadr}:12800/api/install`;
    const payload = JSON.stringify({ type: 'direct', packages: [pkgUri] });

    execFile('curl', ['-sS', '-v', ps4ApiUri, '--data', payload], { timeout: 30000 }, (err, stdout, stderr) => {
      if (err) {
        return reject(new Error(`Install request failed: ${stderr || err.message}`));
      }

      resolve({
        message: `Install request sent for ${path.basename(filepath)}`,
        package: path.basename(filepath),
        url: pkgUri,
        stdout,
        stderr
      });
    });
  });
}


function ensurePs5PayloadDir() {
  fs.mkdirSync(ps5PayloadDir, { recursive: true });
}

function isAllowedPs5PayloadName(filename) {
  return /\.(elf|bin|payload)$/i.test(String(filename || ''));
}

function safePs5PayloadFilename(value) {
  const baseName = path.basename(String(value || 'payload.elf').trim() || 'payload.elf');
  return baseName
    .replace(/[<>:"\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, ' ')
    .slice(0, 180);
}

function resolvePs5PayloadPath(filename) {
  ensurePs5PayloadDir();

  const safeName = safePs5PayloadFilename(filename);

  if (!safeName || !isAllowedPs5PayloadName(safeName)) {
    throw new Error('Payload filename must end with .elf, .bin, or .payload');
  }

  const payloadPath = path.resolve(ps5PayloadDir, safeName);

  if (!payloadPath.startsWith(ps5PayloadDir + path.sep)) {
    throw new Error('Invalid payload path');
  }

  return payloadPath;
}

function getPs5Payloads() {
  ensurePs5PayloadDir();

  return fs.readdirSync(ps5PayloadDir)
    .filter(isAllowedPs5PayloadName)
    .map((filename) => {
      const filepath = resolvePs5PayloadPath(filename);
      const stat = fs.statSync(filepath);

      return {
        name: filename,
        size: stat.size,
        sizeLabel: formatDashboardSize(stat.size),
        modifiedAt: stat.mtime.toISOString(),
        downloadUrl: `/ps5/payload-files/${encodeURIComponent(filename)}`
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}



// Payload update sources live beside downloaded payloads so they survive a container restart.
// A source is explicitly configured per local file; never guess an arbitrary ELF's publisher.
const payloadSourceStatePath = path.join(ps5PayloadDir, '.update-sources.json');
const payloadUpdateBackupDir = path.join(ps5PayloadDir, '.backups');
const payloadReleaseCache = new Map();
const payloadUpdateBusy = new Set();
const maxPayloadUpdateBytes = Math.max(1024 * 1024, Math.min(256 * 1024 * 1024, Number(process.env.PS5_PAYLOAD_UPDATE_MAX_MB || 64) * 1024 * 1024));

function readPayloadSources() {
  ensurePs5PayloadDir();
  try {
    const stored = JSON.parse(fs.readFileSync(payloadSourceStatePath, 'utf8'));
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw new Error('Invalid payload update sources file: ' + error.message);
  }
}

function writePayloadSources(sources) {
  ensurePs5PayloadDir();
  const tmp = `${payloadSourceStatePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(sources, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, payloadSourceStatePath);
}

function validatePayloadRepo(value) {
  const repo = String(value || '').trim().replace(/^https:\/\/github\.com\//i, '').replace(/\/releases(?:\/.*)?$/i, '').replace(/\/$/, '');
  if (!/^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(repo) || repo.includes('..')) {
    throw new Error('Enter a GitHub repository as owner/repo (for example phantomptr/ps5upload).');
  }
  return repo;
}

function getPayloadSourceForName(filename, sources) {
  if (sources[filename] && sources[filename].repo) return sources[filename];
  if (/^ps5upload(?:[-_.v0-9]*)\.(?:elf|bin|payload)$/i.test(filename)) {
    return { repo: 'phantomptr/ps5upload', assetHint: 'ps5upload', autoDetected: true };
  }
  return null;
}

async function getGithubLatestPayloadRelease(repo) {
  const ownerRepo = validatePayloadRepo(repo);
  const now = Date.now();
  const prior = payloadReleaseCache.get(ownerRepo);
  if (prior && prior.until > now) return prior.data;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'PKG-Sender-Payload-Checker' };
  try {
    // This mirror publishes its authoritative list as a JSON catalog. Its huge
    // rolling release may contain assets omitted from API responses or subject
    // to API limits. Read the catalog directly, preserving per-payload versions.
    if (ownerRepo.toLowerCase() === 'itsplk/ps5-payloads-mirror') {
      const catalogUrl = 'https://raw.githubusercontent.com/itsPLK/ps5-payloads-mirror/main/payloads.json';
      const catalogResponse = await fetch(catalogUrl, { headers, signal: controller.signal });
      if (!catalogResponse.ok) throw new Error(`Mirror catalog lookup failed (HTTP ${catalogResponse.status}).`);
      const json = await catalogResponse.json();
      const records = Array.isArray(json) ? json : (Array.isArray(json.payloads) ? json.payloads : []);
      if (!records.length) throw new Error('Mirror catalog contains no payloads.');
      const assets = records.filter((item) => item && isAllowedPs5PayloadName(item.filename))
        .map((item) => ({
          name: String(item.filename),
          size: 0, // The catalog has checksums but no asset byte lengths.
          digest: /^[a-f0-9]{64}$/i.test(String(item.checksum || '')) ? `sha256:${item.checksum}` : '',
          url: String(item.url || ''),
          version: String(item.version || '')
        }))
        .filter((item) => item.url.startsWith(`https://github.com/${ownerRepo}/releases/download/`));
      const safe = {
        tag: 'payloads-mirror',
        url: `https://github.com/${ownerRepo}/releases/tag/payloads-mirror`,
        assets
      };
      payloadReleaseCache.set(ownerRepo, { until: now + 5 * 60 * 1000, data: safe });
      return safe;
    }
    // The itsPLK mirror keeps all payloads in the dedicated payloads-mirror
    // release, which is not guaranteed to be GitHub's /releases/latest.
    const isMirror = ownerRepo.toLowerCase() === 'itsplk/ps5-payloads-mirror';
    const releaseEndpoint = isMirror
      ? `https://api.github.com/repos/${ownerRepo}/releases/tags/payloads-mirror`
      : `https://api.github.com/repos/${ownerRepo}/releases/latest`;
    const response = await fetch(releaseEndpoint, { headers, signal: controller.signal });
    if (!response.ok) {
      throw new Error(response.status === 403
        ? 'GitHub API rate limit or permission denied (HTTP 403).'
        : `GitHub release lookup failed (HTTP ${response.status}).`);
    }
    const data = await response.json();
    if (!Number.isSafeInteger(data.id) || data.id <= 0) {
      throw new Error('GitHub release did not include a valid release id.');
    }

    // A GitHub release can contain many assets. Do not rely on the embedded
    // assets list (which can be truncated); fetch all paginated release assets.
    const assets = [];
    const seenIds = new Set();
    for (let page = 1; page <= 20; page += 1) {
      const url = `https://api.github.com/repos/${ownerRepo}/releases/${data.id}/assets?per_page=100&page=${page}`;
      const assetResponse = await fetch(url, { headers, signal: controller.signal });
      if (!assetResponse.ok) {
        throw new Error(`GitHub release assets lookup failed (HTTP ${assetResponse.status}, page ${page}).`);
      }
      const batch = await assetResponse.json();
      if (!Array.isArray(batch)) throw new Error('Invalid GitHub release assets response.');
      for (const item of batch) {
        if (!item || !item.id || seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        if (!isAllowedPs5PayloadName(item.name) || item.size <= 0 || item.size > maxPayloadUpdateBytes) continue;
        assets.push({
          name: String(item.name),
          size: item.size,
          digest: String(item.digest || ''),
          url: String(item.browser_download_url || '')
        });
      }
      if (batch.length < 100) break;
      if (page === 20) throw new Error('Release contains too many assets to inspect safely.');
    }
    const safe = {
      tag: String(data.tag_name || ''),
      url: isMirror
        ? `https://github.com/${ownerRepo}/releases/tag/payloads-mirror`
        : `https://github.com/${ownerRepo}/releases/latest`,
      assets
    };
    payloadReleaseCache.set(ownerRepo, { until: now + 5 * 60 * 1000, data: safe });
    return safe;
  } finally {
    clearTimeout(timer);
  }
}

function normalizePayloadAssetName(name) {
  return path.basename(String(name || '')).toLowerCase()
    .replace(/\.(elf|bin|payload)$/, '')
    .replace(/(?:^|[-_ .])v?\d+(?:[._-]\d+){1,3}(?=$|[-_ .])/g, '')
    .replace(/[^a-z0-9]/g, '');
}

// Match the configured asset family, not the GitHub release tag. A mirror release
// can contain different payloads with independent version numbers.
function findPayloadAssetCandidates(filename, source, release) {
  const ext = path.extname(filename).toLowerCase();
  const hint = String(source.assetHint || '').toLowerCase().trim();
  const stem = normalizePayloadAssetName(filename);
  return release.assets.filter((asset) => {
    if (path.extname(asset.name).toLowerCase() !== ext) return false;
    if (hint) {
      const lower = asset.name.toLowerCase();
      // A prefix plus a version or separator avoids selecting unrelated names.
      return lower.startsWith(hint) && (lower.length === hint.length || /[._ -]/.test(lower[hint.length]));
    }
    return normalizePayloadAssetName(asset.name) === stem;
  });
}

function choosePayloadAsset(filename, source, release, requestedName = '') {
  const candidates = findPayloadAssetCandidates(filename, source, release);
  if (requestedName) return candidates.find((asset) => asset.name === requestedName) || null;
  return candidates.length === 1 ? candidates[0] : null;
}

function parseComparablePayloadVersion(value) {
  const match = String(value || '').match(/(?:^|[^\d])v?(\d+(?:[._]\d+){1,3})(?:[^\d]|$)/i);
  if (!match) return null;
  return match[1].replace(/_/g, '.').split('.').map(Number);
}

function comparePayloadVersions(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] || 0) - (b[i] || 0);
    if (difference) return difference;
  }
  return 0;
}

async function checkPs5PayloadUpdates() {
  const sources = readPayloadSources();
  const files = getPs5Payloads();
  const payloads = [];
  for (const payload of files) {
    const source = getPayloadSourceForName(payload.name, sources);
    const row = { name: payload.name, sizeLabel: payload.sizeLabel,
      repo: source?.repo || '', assetHint: source?.assetHint || '',
      status: 'source-needed', current: 'Unknown', latest: '', asset: '',
      candidates: [], releaseUrl: '' };
    if (!source) { payloads.push(row); continue; }
    try {
      const release = await getGithubLatestPayloadRelease(source.repo);
      const candidates = findPayloadAssetCandidates(payload.name, source, release);
      row.releaseUrl = release.url;
      row.candidates = candidates.map((a) => ({ name: a.name, size: a.size }));
      if (!candidates.length) {
        row.status = 'asset-missing';
        row.message = 'No ELF matches the configured asset name. Check the asset prefix.';
      } else if (candidates.length > 1) {
        row.status = 'asset-ambiguous';
        row.message = 'Multiple matching assets. Choose which one to update.';
      } else {
        const asset = candidates[0];
        row.asset = asset.name;
        const installedVersion = parseComparablePayloadVersion(payload.name) || parseComparablePayloadVersion(source.installedTag || '');
        const latestVersion = parseComparablePayloadVersion(asset.name) || parseComparablePayloadVersion(asset.version || release.tag);
        row.current = installedVersion ? installedVersion.join('.') : 'Unknown';
        row.latest = latestVersion ? latestVersion.join('.') : 'Unknown';
        if (payload.name === asset.name && source.installedSha256 && /^sha256:[a-f0-9]{64}$/i.test(asset.digest)) {
          row.status = source.installedSha256.toLowerCase() === asset.digest.slice(7).toLowerCase() ? 'up-to-date' : 'update-available';
        } else if (installedVersion && latestVersion) {
          const diff = comparePayloadVersions(latestVersion, installedVersion);
          row.status = diff > 0 ? 'update-available' : (diff < 0 ? 'local-newer' : 'up-to-date');
        } else if (payload.name === asset.name) {
          row.status = 'up-to-date';
        } else {
          row.status = 'version-unknown';
          row.message = 'Versions cannot be compared. Review the asset before updating.';
        }
      }
    } catch (error) {
      row.status = 'error'; row.message = error.message;
    }
    payloads.push(row);
  }
  let engine = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const resp = await fetch(`${ps5UploadInternalUrl}/api/version`, { signal: controller.signal });
      if (resp.ok) engine = (await resp.json()).version || null;
    } finally { clearTimeout(timer); }
  } catch (_) { /* optional */ }
  let currentEngineRelease = null;
  try { currentEngineRelease = (await getGithubLatestPayloadRelease('phantomptr/ps5upload')).tag; }
  catch (_) { /* optional */ }
  return { ok: true, payloads, engine: { installed: engine, latest: currentEngineRelease,
    releaseUrl: 'https://github.com/phantomptr/ps5upload/releases/latest',
    note: 'Engine and console helper versions are different; update the Docker engine separately.' } };
}

async function updateOnePs5Payload(filename, force, requestedAssetName = '', requestedHost = '') {
  const oldPath = resolvePs5PayloadPath(filename);
  if (!fs.existsSync(oldPath)) throw new Error('Local payload does not exist.');
  if (payloadUpdateBusy.has(filename)) throw new Error('An update for this file is already running.');
  payloadUpdateBusy.add(filename);
  const stage = path.join(ps5PayloadDir, `.payload-update-${crypto.randomUUID()}.tmp`);
  try {
    const sources = readPayloadSources();
    const source = getPayloadSourceForName(filename, sources);
    if (!source) throw new Error('Configure a trusted GitHub source for this payload first.');
    const release = await getGithubLatestPayloadRelease(source.repo);
    const candidates = findPayloadAssetCandidates(filename, source, release);
    const asset = choosePayloadAsset(filename, source, release, requestedAssetName);
    if (!asset) {
      if (candidates.length > 1 && !requestedAssetName) throw new Error('Multiple matches found. Select an ELF asset first.');
      throw new Error('Selected asset is not a valid match for the configured source.');
    }
    const localVersion = parseComparablePayloadVersion(filename) || parseComparablePayloadVersion(source.installedTag || '');
    const latestVersion = parseComparablePayloadVersion(asset.name) || parseComparablePayloadVersion(asset.version || release.tag);
    if (!force) {
      if (localVersion && latestVersion && comparePayloadVersions(latestVersion, localVersion) <= 0) {
        throw new Error('This asset is not a newer version. Use Review and update to override.');
      }
      if (!localVersion || !latestVersion) throw new Error('Cannot compare versions. Explicit review is required.');
    }
    const downloadUrl = new URL(asset.url);
    if (downloadUrl.protocol !== 'https:' || downloadUrl.hostname !== 'github.com' ||
      !downloadUrl.pathname.toLowerCase().startsWith(`/${source.repo.toLowerCase()}/releases/download/`)) {
      throw new Error('Selected asset URL is not an expected GitHub release URL.');
    }
    if (asset.size > maxPayloadUpdateBytes) throw new Error('Payload exceeds the configured update size limit.');
    const newName = safePs5PayloadFilename(asset.name);
    const destination = resolvePs5PayloadPath(newName);
    if (destination !== oldPath && fs.existsSync(destination)) throw new Error('New version file already exists locally.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    let content;
    try {
      const response = await fetch(asset.url, { headers: { 'User-Agent': 'PKG-Sender-Payload-Checker' }, signal: controller.signal });
      if (!response.ok || !response.body) throw new Error(`GitHub asset download failed (HTTP ${response.status}).`);
      const pieces = []; let total = 0;
      for await (const part of response.body) {
        const data = Buffer.from(part); total += data.length;
        if (total > maxPayloadUpdateBytes) throw new Error('Payload download exceeded size limit.');
        pieces.push(data);
      }
      if (!total || (asset.size > 0 && total !== asset.size)) throw new Error('Downloaded size does not match GitHub asset.');
      content = Buffer.concat(pieces);
    } finally { clearTimeout(timer); }
    const sha256 = crypto.createHash('sha256').update(content).digest('hex');
    if (/^sha256:[a-f0-9]{64}$/i.test(asset.digest) && sha256 !== asset.digest.slice(7).toLowerCase()) {
      throw new Error('GitHub SHA-256 digest mismatch.');
    }
    if (path.extname(newName).toLowerCase() === '.elf' && content.subarray(0,4).toString('hex') !== '7f454c46') {
      throw new Error('ELF file signature verification failed.');
    }
    fs.writeFileSync(stage, content, { flag: 'wx', mode: 0o600 });
    fs.mkdirSync(payloadUpdateBackupDir, { recursive: true });
    const backup = path.join(payloadUpdateBackupDir, `${Date.now()}-${crypto.randomUUID().slice(0,8)}-${path.basename(oldPath)}`);
    fs.copyFileSync(oldPath, backup, fs.constants.COPYFILE_EXCL);

    // Keep the original local payload until PS5 sync and verification succeeds.
    // For same-name updates restore from backup on a failed PS5 sync.
    fs.renameSync(stage, destination);
    let syncResult;
    try {
      syncResult = await syncPs5PayloadToPayloadManager(newName, {
        host: requestedHost || undefined,
        oldName: filename,
        stableFolderName: getPayloadManagerFolderName(filename)
          .replace(/(?:[_-]v?\d+(?:\.\d+)*(?:[_-]\d+(?:\.\d+)*)?)$/i, '') || getPayloadManagerFolderName(filename),
        cleanupOldLocal: true
      });
    } catch (error) {
      // A remote transfer may already have completed even if later verification
      // or cleanup failed. Keep both versions locally for recovery and manual sync.
      if (destination === oldPath) fs.copyFileSync(backup, oldPath);
      throw new Error('PS5 sync or cleanup failed; previous local version retained. ' +
        (destination !== oldPath ? 'The downloaded replacement is also retained for manual verification. ' : '') + error.message);
    }
    if (destination !== oldPath) fs.unlinkSync(oldPath);
    delete sources[filename];
    sources[newName] = { repo: source.repo, assetHint: source.assetHint || '',
      installedTag: asset.version || release.tag, installedSha256: sha256 };
    writePayloadSources(sources);
    return { ok: true, oldName: filename, newName, installedTag: release.tag,
      backup: path.basename(backup), sync: syncResult,
      message: `Updated ${newName}, synced to PS5 and cleaned up the previous local version.` };
  } finally {
    try { fs.rmSync(stage, { force: true }); } catch (_) { /* cleanup */ }
    payloadUpdateBusy.delete(filename);
  }
}

function getAllowedPs5PayloadExtensions() {
  // Match the extensions accepted by isAllowedPs5PayloadName().
  // The old implementation referenced an undefined variable and broke PS5 -> server sync.
  return ['.elf', '.bin', '.payload'];
}

function getRemotePayloadLocalFilename(remotePath) {
  return safePs5PayloadFilename(path.posix.basename(String(remotePath || '').replace(/\\/g, '/')));
}

function getRemotePayloadLocalPath(remotePath) {
  const filename = getRemotePayloadLocalFilename(remotePath);
  return resolvePs5PayloadPath(filename);
}

async function getPs5RemotePayloadFiles(options = {}) {
  const addr = getPs5RemoteHost(options);
  const remoteRoot = normalizeRemoteFsPath(options.remoteRoot || ps5PayloadManagerRemoteDir || '/data/pldmgr/payloads');
  const files = await ps5UploadListRemoteFiles(addr, remoteRoot, getAllowedPs5PayloadExtensions(), 5);

  return {
    ok: true,
    ps5_addr: addr,
    remoteRoot,
    payloads: files.map((file) => {
      const localName = getRemotePayloadLocalFilename(file.path || file.name);

      return {
        ...file,
        localName,
        existsLocal: fs.existsSync(resolvePs5PayloadPath(localName))
      };
    })
  };
}

function extractPs5UploadJobId(data) {
  return data?.job_id || data?.jobId || data?.id || data?.job || data?.result?.job_id || data?.result?.jobId || null;
}

async function ps5UploadTransferFileFromPs5(remotePath, localPath, host, options = {}) {
  // PS5Upload v7 uses a separate reverse-download endpoint. /api/transfer/file
  // is host -> PS5 upload; it cannot download files back to this server.
  const addr = normalizePs5UploadAddr(host);
  const targetRemote = ensureRemotePathInsideRoot(
    options.remoteRoot || ps5PayloadManagerRemoteDir || '/data/pldmgr/payloads',
    remotePath
  );
  const targetLocal = path.resolve(localPath);
  const remoteName = path.posix.basename(targetRemote);
  const overwrite = options.overwrite === true;

  ensurePs5PayloadDir();
  if (!targetLocal.startsWith(ps5PayloadDir + path.sep)) {
    throw new Error('Invalid local payload path');
  }
  if (!isAllowedPs5PayloadName(remoteName) || safePs5PayloadFilename(remoteName) !== remoteName) {
    throw new Error(`Unsafe remote payload filename: ${remoteName}`);
  }
  if (path.basename(targetLocal) !== remoteName) {
    throw new Error('Remote payload name does not match local payload destination');
  }

  // Download to an isolated directory; PS5Upload automatically appends the
  // source basename to dest_dir. Never let a partial transfer touch live ELFs.
  const stagingRoot = path.join(ps5PayloadDir, '.reverse-sync-staging');
  fs.mkdirSync(stagingRoot, { recursive: true });
  const stagingDir = fs.mkdtempSync(path.join(stagingRoot, 'job-'));
  const stagedFile = path.join(stagingDir, remoteName);

  try {
    const start = await ps5UploadFetchJson('/api/transfer/download', {
      method: 'POST',
      body: JSON.stringify({
        addr,
        src_path: targetRemote,
        dest_dir: stagingDir,
        kind: 'file',
        unsafe_read: false
      })
    }, 30000);

    const jobId = extractPs5UploadJobId(start);
    if (!jobId) {
      throw new Error(`PS5Upload did not return a download job id: ${JSON.stringify(start)}`);
    }

    const job = await ps5UploadPollJob(
      jobId, options.timeoutMs || ps5UploadInstallTimeoutMs || 900000
    );

    if (!fs.existsSync(stagedFile)) {
      throw new Error(`Download completed but payload was not saved: ${stagedFile}`);
    }
    const stat = fs.lstatSync(stagedFile);
    if (!stat.isFile() || stat.size === 0) {
      throw new Error(`Downloaded payload is missing, empty, or not a regular file: ${remoteName}`);
    }
    if (Number.isSafeInteger(options.expectedSize) && options.expectedSize > 0 && stat.size !== options.expectedSize) {
      throw new Error(`Downloaded ${remoteName} has ${stat.size} bytes, expected ${options.expectedSize}`);
    }

    // Another sync may have added the same name while this download ran.
    if (fs.existsSync(targetLocal) && !overwrite) {
      return {
        ok: true,
        skipped: true,
        message: `Skipped ${remoteName}; file was added locally while download was running`,
        ps5_addr: addr,
        remotePath: targetRemote,
        localPath: targetLocal,
        payload: remoteName,
        jobId
      };
    }

    let backupPath = null;
    if (fs.existsSync(targetLocal)) {
      if (!fs.lstatSync(targetLocal).isFile()) {
        throw new Error(`Cannot overwrite a non-file payload: ${remoteName}`);
      }
      fs.mkdirSync(payloadUpdateBackupDir, { recursive: true });
      backupPath = path.join(
        payloadUpdateBackupDir,
        `${Date.now()}-from-ps5-${crypto.randomUUID().slice(0, 8)}-${remoteName}`
      );
      fs.copyFileSync(targetLocal, backupPath, fs.constants.COPYFILE_EXCL);
    }

    // Both paths are inside the same payload directory/mount: an atomic
    // rename puts a fully-downloaded file into the live library.
    fs.renameSync(stagedFile, targetLocal);

    return {
      ok: true,
      skipped: false,
      message: `Imported ${remoteName} from PS5${backupPath ? ' (previous version backed up)' : ''}`,
      ps5_addr: addr,
      remotePath: targetRemote,
      localPath: targetLocal,
      payload: remoteName,
      bytes: stat.size,
      sizeLabel: formatDashboardSize(stat.size),
      backup: backupPath ? path.basename(backupPath) : null,
      jobId,
      job
    };
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

async function importPs5PayloadFromPayloadManager(remotePath, options = {}) {
  const host = getPs5PayloadManagerHost(options.host);
  const remoteRoot = normalizeRemoteFsPath(options.remoteRoot || ps5PayloadManagerRemoteDir || '/data/pldmgr/payloads');
  const targetRemote = ensureRemotePathInsideRoot(remoteRoot, remotePath);
  const filename = getRemotePayloadLocalFilename(targetRemote);
  const localPath = resolvePs5PayloadPath(filename);
  const overwrite = options.overwrite === true || String(options.overwrite || '').toLowerCase() === 'true';

  if (fs.existsSync(localPath) && !overwrite) {
    return {
      ok: true,
      skipped: true,
      message: `Skipped ${filename}; already exists on server`,
      remotePath: targetRemote,
      localPath,
      payload: filename
    };
  }

  const result = await ps5UploadTransferFileFromPs5(targetRemote, localPath, host, {
    remoteRoot,
    overwrite,
    expectedSize: options.expectedSize
  });

  return {
    ...result,
    overwrite,
    skipped: result.skipped === true
  };
}

async function importAllPs5PayloadsFromPayloadManager(options = {}) {
  const remote = await getPs5RemotePayloadFiles(options);
  const overwrite = options.overwrite === true || String(options.overwrite || '').toLowerCase() === 'true';
  const results = [];

  for (const payload of remote.payloads) {
    try {
      const localPath = resolvePs5PayloadPath(payload.localName);

      if (fs.existsSync(localPath) && !overwrite) {
        results.push({
          ok: true,
          skipped: true,
          payload: payload.localName,
          remotePath: payload.path,
          message: `Skipped ${payload.localName}; already exists`
        });
        continue;
      }

      const imported = await importPs5PayloadFromPayloadManager(payload.path, {
        ...options,
        remoteRoot: remote.remoteRoot,
        overwrite,
        expectedSize: payload.size
      });

      results.push(imported);
    } catch (error) {
      results.push({
        ok: false,
        error: error.message,
        payload: payload.localName || payload.name,
        remotePath: payload.path
      });
    }
  }

  const imported = results.filter((item) => item.ok && !item.skipped);
  const skipped = results.filter((item) => item.ok && item.skipped);
  const failed = results.filter((item) => !item.ok);

  return {
    ok: failed.length === 0,
    message: `Imported ${imported.length}, skipped ${skipped.length}, failed ${failed.length}`,
    ps5_addr: remote.ps5_addr,
    remoteRoot: remote.remoteRoot,
    importedCount: imported.length,
    skippedCount: skipped.length,
    failedCount: failed.length,
    results,
    payloads: getPs5Payloads()
  };
}


function getPayloadManagerFolderName(filename) {
  return path.parse(safePs5PayloadFilename(filename)).name
    .replace(/[<>:"\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 96) || 'payload';
}

function getPs5PayloadManagerHost(input) {
  const raw = String(input || currentPS5ipadr || process.env.PS5IP || process.env.PS5_HOST || '').trim();

  if (!raw) {
    throw new Error('Missing PS5 host/IP for Payload Manager sync');
  }

  const clean = raw
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .trim();

  if (!isValidHost(clean)) {
    throw new Error('Invalid PS5 host/IP for Payload Manager sync');
  }

  return clean;
}

function getPs5PayloadManagerUrl(host) {
  return `http://${getPs5PayloadManagerHost(host)}:${ps5PayloadManagerPort}`;
}

async function ps5PayloadManagerFetch(pathname, options = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${getPs5PayloadManagerUrl(options.host)}${pathname}`, {
      ...options,
      signal: options.signal || controller.signal,
      headers: {
        Accept: 'application/json,text/plain,*/*',
        ...(options.headers || {})
      }
    });

    const text = await response.text();

    if (!response.ok) {
      throw new Error(text || `Payload Manager HTTP ${response.status}`);
    }

    try {
      return text ? JSON.parse(text) : {};
    } catch {
      return { text };
    }
  } finally {
    clearTimeout(timeout);
  }
}

async function getPs5PayloadManagerList(host) {
  return ps5PayloadManagerFetch('/list_payloads', { host }, 5000);
}

async function syncPs5PayloadToPayloadManager(filename, options = {}) {
  const filepath = resolvePs5PayloadPath(filename);

  if (!fs.existsSync(filepath)) {
    throw new Error('Payload not found');
  }

  const host = getPs5PayloadManagerHost(options.host);
  const addr = normalizePs5UploadAddr(options.ps5uploadAddr || host);
  const managerUrl = getPs5PayloadManagerUrl(host);
  const safeName = path.basename(filepath);
  // PKGSENDER_LOCAL_META_SYNC_V1: payload-manager installs live under local/<payload-id>/.
  // Strip common version suffixes to match the PS5 manager's stable folder names.
  const folderName = options.stableFolderName || (getPayloadManagerFolderName(safeName)
    .replace(/(?:[_-]v?\d+(?:\.\d+)*(?:[_-]\d+(?:\.\d+)*)?)$/i, '') || getPayloadManagerFolderName(safeName));
  const baseRoot = normalizeRemoteFsPath(options.remoteRoot || ps5PayloadManagerRemoteDir || '/data/pldmgr/payloads');
  const localRoot = baseRoot.endsWith('/local') ? baseRoot : `${baseRoot}/local`;
  const remoteFolder = `${localRoot}/${folderName}`;
  const remotePath = `${remoteFolder}/${safeName}`;
  const metadataRemotePath = `${remoteFolder}/meta.json`;
  const fileSize = fs.statSync(filepath).size;

  await ps5UploadMkdirp(addr, remoteFolder);

  // Do not use /api/ps5/fs/write-bytes for payloads. It base64-encodes the whole file
  // and ps5upload rejects larger bodies with body_too_large. Use the streaming transfer
  // job API instead; it reads the local host file directly from the pkgsender container.
  const transferStart = await ps5UploadFetchJson('/api/transfer/file', {
    method: 'POST',
    body: JSON.stringify({
      src: filepath,
      dest: remotePath,
      addr,
      tx_id: null
    })
  }, 30000);

  const jobId = transferStart.job_id || transferStart.jobId || transferStart.id || transferStart.job;

  if (!jobId) {
    throw new Error(`PS5Upload did not return a payload transfer job id: ${JSON.stringify(transferStart)}`);
  }

  const transferJob = await ps5UploadPollJob(jobId, Math.max(120000, Math.ceil(fileSize / 1024 / 1024) * 30000), () => {});

  // Write metadata beside the local ELF so PS5Upload can access both through
  // the same mounted payload directory. Never modify a different payload's metadata.
  const metadata = {
    schema: 2,
    kind: 'local',
    filename: safeName,
    installed_at: new Date().toISOString().replace(/\.\d{3}Z$/, '+0000'),
    origin: 'web_upload',
    origin_detail: ''
  };
  const metadataSource = path.join(
    path.dirname(filepath),
    `.pkgsender-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.meta.json`
  );
  let metadataJob;
  try {
    fs.writeFileSync(metadataSource, JSON.stringify(metadata, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    const metadataStart = await ps5UploadFetchJson('/api/transfer/file', {
      method: 'POST',
      body: JSON.stringify({ src: metadataSource, dest: metadataRemotePath, addr, tx_id: null })
    }, 30000);
    const metadataJobId = metadataStart.job_id || metadataStart.jobId || metadataStart.id || metadataStart.job;
    if (!metadataJobId) {
      throw new Error(`PS5Upload did not return a metadata transfer job id: ${JSON.stringify(metadataStart)}`);
    }
    metadataJob = await ps5UploadPollJob(metadataJobId, 120000, () => {});
  } finally {
    try { fs.unlinkSync(metadataSource); } catch (_) { /* cleanup best effort */ }
  }

  // Verify both new files in the exact local folder before touching old versions.
  const remoteEntries = (await ps5UploadListDir(addr, remoteFolder)).entries;
  const syncedElf = remoteEntries.find((e) => !e.isDir && e.name === safeName);
  const syncedMetadata = remoteEntries.find((e) => !e.isDir && e.name === 'meta.json');
  if (!syncedElf || syncedElf.size !== fileSize || !syncedMetadata || syncedMetadata.size === 0) {
    throw new Error('Uploaded ELF or metadata could not be verified; old version was NOT deleted.');
  }
  const removedOld = [];
  if (options.cleanupOldLocal && options.oldName && options.oldName !== safeName) {
    const oldName = safePs5PayloadFilename(options.oldName);
    if (oldName !== options.oldName) throw new Error('Unsafe old payload name.');
    const oldEntry = remoteEntries.find((e) => !e.isDir && e.name === oldName);
    if (oldEntry) {
      // Only remove an exact previous filename inside this local payload folder.
      // Repository-managed copies under /repo are deliberately untouched.
      const oldRemotePath = ensureRemotePathInsideRoot(localRoot, `${remoteFolder}/${oldName}`);
      await ps5UploadDeletePath(addr, oldRemotePath);
      const remaining = (await ps5UploadListDir(addr, remoteFolder)).entries;
      if (remaining.some((e) => !e.isDir && e.name === oldName)) {
        throw new Error('Previous local ELF remains on PS5 after cleanup; inspect manually.');
      }
      removedOld.push(oldRemotePath);
    }
  }

  let managerList = null;

  try {
    managerList = await getPs5PayloadManagerList(host);
  } catch (error) {
    managerList = {
      warning: `Copied, but could not refresh Payload Manager list: ${error.message}`
    };
  }

  return {
    ok: true,
    message: `Synced ${safeName} to Payload Manager`,
    payload: safeName,
    managerUrl,
    remotePath,
    remoteFolder,
    bytes: fileSize,
    sizeLabel: formatDashboardSize(fileSize),
    jobId,
    transferJob,
    removedOld,
    metadataRemotePath,
    managerList
  };
}

async function sendPs5PayloadFile(filename, req) {
  const filepath = resolvePs5PayloadPath(filename);

  if (!fs.existsSync(filepath)) {
    throw new Error('Payload not found');
  }

  const host = getRequiredPs5Host(req);
  const portToUse = Number.parseInt(String(req.body?.port || req.query.port || ps5ElfPort), 10);

  if (!Number.isInteger(portToUse) || portToUse <= 0 || portToUse > 65535) {
    throw new Error('Invalid PS5 ELF loader port');
  }

  const buffer = fs.readFileSync(filepath);
  const response = await sendTcpBuffer(host, portToUse, buffer, ps5TcpTimeoutMs);

  return {
    ok: true,
    message: `Payload ${path.basename(filepath)} sent to ${host}:${portToUse}`,
    payload: path.basename(filepath),
    bytes: buffer.length,
    response
  };
}


function getRequiredPs5Host(req) {
  const host = String(req.body?.host || req.query?.host || currentPS5ipadr || '').trim();

  if (!host) {
    throw new Error('Missing PS5 host/IP. Set PS5IP/PS5_HOST, update /api/ps5ip, or pass host.');
  }

  if (!isValidHost(host)) {
    throw new Error('Invalid PS5 IP/host');
  }

  return host;
}

function sendTcpBuffer(host, portNumber, buffer, timeoutMs = ps5TcpTimeoutMs) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let response = Buffer.alloc(0);
    let finished = false;

    const done = (error, result = '') => {
      if (finished) return;
      finished = true;
      socket.destroy();

      if (error) {
        reject(error);
      } else {
        resolve(result);
      }
    };

    socket.setTimeout(timeoutMs);

    socket.on('data', (chunk) => {
      response = Buffer.concat([response, chunk]);
    });

    socket.on('timeout', () => {
      done(new Error(`TCP timeout connecting to ${host}:${portNumber}`));
    });

    socket.on('error', done);

    socket.on('close', () => {
      done(null, response.toString('utf8').trim());
    });

    socket.connect(portNumber, host, () => {
      socket.write(buffer);
      socket.end();
    });
  });
}

async function ps5InstallUrl(host, url, portToUse = ps5DpiPort) {
  const payload = Buffer.from(JSON.stringify({ url }), 'utf8');
  const response = await sendTcpBuffer(host, portToUse, payload, ps5TcpTimeoutMs);

  return {
    ok: true,
    message: `Install URL sent to PS5 ${host}:${portToUse}`,
    url,
    response
  };
}





function ensurePs5HomebrewDirs() {
  fs.mkdirSync(ps5HomebrewArchiveDir, { recursive: true });
  fs.mkdirSync(ps5HomebrewAppsDir, { recursive: true });
  fs.mkdirSync(ps5HomebrewExfatDir, { recursive: true });
  fs.mkdirSync(ps5HomebrewTmpDir, { recursive: true });
}

function safePs5HomebrewName(value) {
  return path.basename(String(value || 'homebrew').trim() || 'homebrew')
    .replace(/[<>:"\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, ' ')
    .slice(0, 180);
}

function isAllowedHomebrewArchive(filename) {
  return /\.zip$/i.test(String(filename || ''));
}

function safeHomebrewFolderName(value) {
  const name = safePs5HomebrewName(value).replace(/\.zip$/i, '').trim() || 'homebrew';
  return name
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 100);
}

function resolvePs5HomebrewAppPath(folderName) {
  ensurePs5HomebrewDirs();

  const safeName = safeHomebrewFolderName(folderName);
  const appPath = path.resolve(ps5HomebrewAppsDir, safeName);

  if (!appPath.startsWith(ps5HomebrewAppsDir + path.sep)) {
    throw new Error('Invalid homebrew folder path');
  }

  return appPath;
}

function resolvePs5HomebrewArchivePath(filename) {
  ensurePs5HomebrewDirs();

  const safeName = safePs5HomebrewName(filename);

  if (!safeName || !isAllowedHomebrewArchive(safeName)) {
    throw new Error('Homebrew upload must be a .zip file');
  }

  const archivePath = path.resolve(ps5HomebrewArchiveDir, safeName);

  if (!archivePath.startsWith(ps5HomebrewArchiveDir + path.sep)) {
    throw new Error('Invalid homebrew archive path');
  }

  return archivePath;
}

function copyDirectorySync(src, dest) {
  const stat = fs.statSync(src);

  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });

    fs.readdirSync(src).forEach((entry) => {
      copyDirectorySync(path.join(src, entry), path.join(dest, entry));
    });

    return;
  }

  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function getDirectorySizeBytes(dir) {
  if (!fs.existsSync(dir)) return 0;

  return fs.readdirSync(dir).reduce((sum, entry) => {
    const filepath = path.join(dir, entry);
    const stat = fs.statSync(filepath);

    if (stat.isDirectory()) {
      return sum + getDirectorySizeBytes(filepath);
    }

    return sum + stat.size;
  }, 0);
}

function listFilesRecursive(rootDir, currentDir = rootDir) {
  if (!fs.existsSync(currentDir)) return [];

  return fs.readdirSync(currentDir).flatMap((entry) => {
    const filepath = path.join(currentDir, entry);
    const stat = fs.statSync(filepath);

    if (stat.isDirectory()) {
      return listFilesRecursive(rootDir, filepath);
    }

    return [{
      filepath,
      relativePath: path.relative(rootDir, filepath).split(path.sep).join('/')
    }];
  });
}

function countFilesRecursive(dir) {
  return listFilesRecursive(dir).length;
}

function ensureSimpleHomebrewName(name) {
  const value = String(name || '').trim();
  if (!/^[a-zA-Z0-9._ -]{1,180}$/.test(value) || value === '.' || value === '..') {
    throw new Error('Invalid homebrew name.');
  }
  if (safeHomebrewFolderName(value) !== value) {
    throw new Error('Homebrew folder name cannot be mapped to local storage safely.');
  }
  return value;
}

function readHomebrewSources() {
  try {
    const parsed = JSON.parse(fs.readFileSync(ps5HomebrewSourcesFile, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw new Error('Cannot read homebrew source settings: ' + error.message);
  }
}

function saveHomebrewSources(sources) {
  ensurePs5HomebrewDirs();
  const temporary = ps5HomebrewSourcesFile + '.tmp-' + process.pid;
  fs.writeFileSync(temporary, JSON.stringify(sources, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(temporary, ps5HomebrewSourcesFile);
}

async function getHomebrewGithubRelease(repo) {
  const ownerRepo = validatePayloadRepo(repo);
  const cache = homebrewReleaseCache.get(ownerRepo);
  if (cache && cache.until > Date.now()) return cache.data;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch('https://api.github.com/repos/' + ownerRepo + '/releases/latest', {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'PKGsender-Homebrew-Updater' },
      signal: controller.signal
    });
    if (!response.ok) throw new Error('GitHub release lookup HTTP ' + response.status + (response.status === 403 ? ' (possibly rate limited)' : ''));
    const json = await response.json();
    const assets = (Array.isArray(json.assets) ? json.assets : [])
      .filter((a) => /\.zip$/i.test(a.name || '') && a.size > 0 && a.size <= 500 * 1024 * 1024)
      .map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url, digest: a.digest || '' }))
      .filter((a) => a.url && a.url.startsWith('https://github.com/' + ownerRepo + '/releases/download/'));
    const data = { tag: String(json.tag_name || ''), url: String(json.html_url || ''), assets };
    homebrewReleaseCache.set(ownerRepo, { until: Date.now() + 10 * 60 * 1000, data });
    return data;
  } finally { clearTimeout(timer); }
}

function chooseHomebrewAssets(release, source) {
  const hint = String(source.assetHint || '').toLowerCase().trim();
  return release.assets.filter((a) => !hint || a.name.toLowerCase().includes(hint));
}

async function downloadHomebrewZipIntoFolder(asset, folderName) {
  ensurePs5HomebrewDirs();
  const folder = ensureSimpleHomebrewName(folderName);
  const tempZip = path.join(ps5HomebrewTmpDir, 'github-' + crypto.randomBytes(10).toString('hex') + '.zip');
  const stagedDir = path.join(ps5HomebrewTmpDir, 'stage-' + crypto.randomBytes(10).toString('hex'));
  fs.mkdirSync(stagedDir, { recursive: true });
  try {
    const response = await fetch(asset.url, { signal: AbortSignal.timeout(180000) });
    if (!response.ok || !response.body) throw new Error('GitHub download failed: HTTP ' + response.status);
    const length = Number(response.headers.get('content-length') || 0);
    if (length > 500 * 1024 * 1024) throw new Error('ZIP file is too large.');
    const handle = fs.openSync(tempZip, 'wx', 0o600);
    let total = 0;
    const digest = crypto.createHash('sha256');
    try {
      for await (const chunk of response.body) {
        total += chunk.length;
        if (total > 500 * 1024 * 1024) throw new Error('ZIP download exceeds 500 MB limit.');
        fs.writeSync(handle, chunk);
        digest.update(chunk);
      }
    } finally { fs.closeSync(handle); }
    if (asset.size && total !== asset.size) throw new Error('Downloaded ZIP size does not match GitHub metadata.');
    const expected = String(asset.digest || '').match(/^sha256:([a-f0-9]{64})$/i);
    if (expected && digest.digest('hex').toLowerCase() !== expected[1].toLowerCase()) throw new Error('ZIP SHA-256 mismatch.');
    // Reject ZIP path traversal before allowing unzip to write any files.
    const listing = await new Promise((resolve, reject) => execFile('unzip', ['-Z', '-1', tempZip], { timeout: 30000, maxBuffer: 8 * 1024 * 1024 }, (error, stdout, stderr) => error ? reject(new Error('Cannot inspect ZIP: ' + (stderr || error.message))) : resolve(stdout)));
    const names = listing.split('\n').filter(Boolean);
    if (!names.length || names.length > 10000) throw new Error('ZIP has an invalid number of entries.');
    for (const rawName of names) {
      const normalized = rawName.replace(/\\/g, '/');
      if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized) || normalized.split('/').includes('..') || normalized.includes('\0')) {
        throw new Error('Unsafe ZIP path: ' + rawName.slice(0, 100));
      }
    }
    await new Promise((resolve, reject) => execFile('unzip', ['-q', '-o', tempZip, '-d', stagedDir], { timeout: 120000 }, (error, stdout, stderr) => error ? reject(new Error('ZIP extraction failed: ' + (stderr || error.message))) : resolve()));
    // Refuse absolute paths, symlinks, and traversal output. Never follow links outside staging.
    const pending = [stagedDir];
    let files = 0, bytes = 0;
    while (pending.length) {
      const dir = pending.pop();
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        const stat = fs.lstatSync(full);
        if (stat.isSymbolicLink() || (!stat.isDirectory() && !stat.isFile())) throw new Error('ZIP contains an unsupported link or special file.');
        if (stat.isDirectory()) pending.push(full);
        else { files++; bytes += stat.size; if (files > 10000 || bytes > 2 * 1024 ** 3) throw new Error('Extracted ZIP exceeds safety limit.'); }
      }
    }
    if (!files) throw new Error('ZIP did not contain any files.');
    const detected = findBestHomebrewFolder(stagedDir, folder);
    const destination = resolvePs5HomebrewAppPath(folder);
    const backupDir = path.join(ps5HomebrewDir, 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const backup = path.join(backupDir, folder + '.bak-' + new Date().toISOString().replace(/[:.]/g, '-'));
    const stagedCopy = destination + '.incoming-' + crypto.randomBytes(5).toString('hex');
    try {
      copyDirectorySync(detected.sourcePath, stagedCopy);
      if (fs.existsSync(destination)) fs.renameSync(destination, backup);
      fs.renameSync(stagedCopy, destination);
    } catch (error) {
      fs.rmSync(stagedCopy, { recursive: true, force: true });
      if (!fs.existsSync(destination) && fs.existsSync(backup)) fs.renameSync(backup, destination);
      throw error;
    }
    return { name: folder, fileCount: files, size: bytes, backup: fs.existsSync(backup) ? backup : '' };
  } finally {
    fs.rmSync(tempZip, { force: true });
    fs.rmSync(stagedDir, { recursive: true, force: true });
  }
}

function getPs5HomebrewExfatFiles() {
  ensurePs5HomebrewDirs();
  return fs.readdirSync(ps5HomebrewExfatDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^[a-zA-Z0-9][a-zA-Z0-9._ -]{0,179}\.exfat$/i.test(entry.name) && !entry.name.includes('..'))
    .map((entry) => {
      const st = fs.statSync(path.join(ps5HomebrewExfatDir, entry.name));
      return { name: entry.name, titleId: '', titleName: '', isDir: false,
        size: st.size, sizeLabel: formatDashboardSize(st.size), fileCount: 1,
        modifiedAt: st.mtime.toISOString() };
    });
}
function resolvePs5HomebrewExfatPath(filename) {
  const name = String(filename || '');
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._ -]{0,179}\.exfat$/i.test(name) || name.includes('..')) {
    throw new Error('Invalid EXFAT filename');
  }
  ensurePs5HomebrewDirs();
  return path.join(ps5HomebrewExfatDir, name);
}

function getPs5HomebrewApps() {
  ensurePs5HomebrewDirs();

  return fs.readdirSync(ps5HomebrewAppsDir)
    .map((name) => {
      const appPath = path.join(ps5HomebrewAppsDir, name);
      const stat = fs.statSync(appPath);

      if (!stat.isDirectory()) return null;

      const titleIdMatch = name.match(/PPSA\d{5}/i);

      return {
        name,
        titleId: titleIdMatch ? titleIdMatch[0].toUpperCase() : '',
        titleName: readLocalHomebrewTitle(name),
        size: getDirectorySizeBytes(appPath),
        sizeLabel: formatDashboardSize(getDirectorySizeBytes(appPath)),
        fileCount: countFilesRecursive(appPath),
        modifiedAt: stat.mtime.toISOString(),
        downloadUrl: `/ps5/homebrew-files/${encodeURIComponent(name)}/`
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function findBestHomebrewFolder(extractDir, fallbackName) {
  const entries = fs.readdirSync(extractDir)
    .map((entry) => ({
      name: entry,
      path: path.join(extractDir, entry)
    }))
    .filter((item) => fs.statSync(item.path).isDirectory());

  const ppsa = entries.find((item) => /^PPSA\d{5}$/i.test(item.name));

  if (ppsa) {
    return { sourcePath: ppsa.path, folderName: ppsa.name.toUpperCase() };
  }

  if (entries.length === 1) {
    return { sourcePath: entries[0].path, folderName: safeHomebrewFolderName(entries[0].name) };
  }

  return { sourcePath: extractDir, folderName: safeHomebrewFolderName(fallbackName) };
}

function extractPs5HomebrewArchive(archivePath) {
  ensurePs5HomebrewDirs();

  const baseName = safeHomebrewFolderName(path.basename(archivePath, path.extname(archivePath)));
  const extractDir = path.join(ps5HomebrewTmpDir, `${baseName}-${Date.now()}`);

  fs.rmSync(extractDir, { recursive: true, force: true });
  fs.mkdirSync(extractDir, { recursive: true });

  return new Promise((resolve, reject) => {
    execFile('unzip', ['-q', '-o', archivePath, '-d', extractDir], { timeout: 120000 }, (err, stdout, stderr) => {
      if (err) {
        fs.rmSync(extractDir, { recursive: true, force: true });
        return reject(new Error(`Could not extract ZIP. Make sure unzip is installed in the container. ${stderr || err.message}`));
      }

      try {
        const detected = findBestHomebrewFolder(extractDir, baseName);
        const folderName = safeHomebrewFolderName(detected.folderName);
        const destPath = resolvePs5HomebrewAppPath(folderName);

        fs.rmSync(destPath, { recursive: true, force: true });
        copyDirectorySync(detected.sourcePath, destPath);
        fs.rmSync(extractDir, { recursive: true, force: true });

        const appInfo = getPs5HomebrewApps().find((item) => item.name === folderName) || {
          name: folderName,
          size: getDirectorySizeBytes(destPath),
          sizeLabel: formatDashboardSize(getDirectorySizeBytes(destPath)),
          fileCount: countFilesRecursive(destPath)
        };

        resolve(appInfo);
      } catch (error) {
        fs.rmSync(extractDir, { recursive: true, force: true });
        reject(error);
      }
    });
  });
}

function encodeFtpPath(remotePath) {
  return String(remotePath || '/')
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/')
    .replace(/^%2F/i, '/');
}

function buildFtpUrl(host, portNumber, remotePath) {
  const encodedPath = encodeFtpPath(remotePath).replace(/^\/+/, '');
  return `ftp://${host}:${portNumber}/${encodedPath}`;
}

function runCurlFtpUpload({ host, portNumber, username, password, localPath, remotePath }) {
  return new Promise((resolve, reject) => {
    const args = [
      '--fail',
      '--silent',
      '--show-error',
      '--ftp-create-dirs',
      '--connect-timeout',
      '15',
      '--max-time',
      String(Math.ceil(ps5FtpTimeoutMs / 1000)),
      '-T',
      localPath
    ];

    if (username) {
      args.push('--user', `${username}:${password || ''}`);
    }

    args.push(buildFtpUrl(host, portNumber, remotePath));

    execFile('curl', args, { timeout: ps5FtpTimeoutMs + 15000 }, (err, stdout, stderr) => {
      if (err) {
        return reject(new Error(stderr || err.message));
      }

      resolve({ stdout, stderr });
    });
  });
}


async function ps5UploadMkdir(addr, targetPath) {
  if (!targetPath || targetPath === '/') return;

  try {
    await ps5UploadFetchJson('/api/ps5/fs/mkdir', {
      method: 'POST',
      body: JSON.stringify({ addr, path: targetPath })
    }, 30000);
  } catch (error) {
    const msg = String(error.message || '').toLowerCase();

    // Continue if the directory already exists or if the server reports a benign mkdir failure.
    if (!msg.includes('exist') && !msg.includes('already') && !msg.includes('eexist')) {
      throw error;
    }
  }
}

async function ps5UploadPollJob(jobId, timeoutMs, onProgress = null) {
  const startedAt = Date.now();

  while (true) {
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error(`PS5Upload transfer timed out for job ${jobId}`);
    }

    const job = await ps5UploadFetchJson(`/api/jobs/${encodeURIComponent(jobId)}`, {}, 30000);

    if (typeof onProgress === 'function') {
      onProgress(job);
    }

    if (job.status === 'done') {
      return job;
    }

    if (job.status === 'failed') {
      throw new Error(job.error || job.message || `PS5Upload transfer failed for job ${jobId}`);
    }

    await wait(ps5UploadInstallPollMs || 2500);
  }
}


async function ps5UploadPollFsOp(addr, opId, timeoutMs = ps5FtpTimeoutMs) {
  if (opId === undefined || opId === null || opId === '') {
    return {};
  }

  const startedAt = Date.now();

  while (true) {
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error(`PS5Upload filesystem operation timed out for op ${opId}`);
    }

    const query = `/api/ps5/fs/op-status?op_id=${encodeURIComponent(opId)}&addr=${encodeURIComponent(addr)}`;
    const status = await ps5UploadFetchJson(query, {}, 30000);
    const state = String(status.status || status.state || status.phase || '').toLowerCase();

    if (
      state === 'done' ||
      state === 'complete' ||
      state === 'completed' ||
      state === 'success' ||
      status.done === true ||
      status.ok === true
    ) {
      return status;
    }

    if (
      state === 'failed' ||
      state === 'error' ||
      status.failed === true ||
      status.ok === false
    ) {
      throw new Error(status.error || status.message || `PS5Upload filesystem operation failed for op ${opId}`);
    }

    await wait(ps5UploadInstallPollMs || 2500);
  }
}

async function ps5UploadDeletePath(addr, targetPath, timeoutMs = ps5FtpTimeoutMs) {
  const response = await ps5UploadFetchJson('/api/ps5/fs/delete', {
    method: 'POST',
    body: JSON.stringify({
      addr,
      path: targetPath,
      op_id: 0
    })
  }, 30000);

  const opId = response.op_id || response.opId || response.id || response.job_id || response.job;

  if (opId !== undefined && opId !== null && opId !== '') {
    const opStatus = await ps5UploadPollFsOp(addr, opId, timeoutMs);
    return { response, opId, opStatus };
  }

  return { response, opId: null, opStatus: null };
}

function normalizeRemoteFsPath(value) {
  let clean = String(value || '').replace(/\\/g, '/').replace(/\/+/g, '/').trim();

  if (!clean.startsWith('/')) {
    clean = `/${clean}`;
  }

  clean = clean.replace(/\/+$/, '');

  return clean || '/';
}

function ensureRemotePathInsideRoot(rootPath, targetPath) {
  const root = normalizeRemoteFsPath(rootPath);
  const target = normalizeRemoteFsPath(targetPath);

  if (target === root) {
    throw new Error(`Refusing to delete root folder ${root}`);
  }

  if (!target.startsWith(`${root}/`)) {
    throw new Error(`Refusing to access path outside ${root}`);
  }

  const parts = target.split('/').filter(Boolean);

  if (parts.includes('..')) {
    throw new Error('Invalid remote path');
  }

  return target;
}

function getEntryValue(entry, keys) {
  for (const key of keys) {
    if (entry && entry[key] !== undefined && entry[key] !== null) {
      return entry[key];
    }
  }

  return undefined;
}

function extractPs5UploadDirEntries(data) {
  if (Array.isArray(data)) return data;

  for (const key of ['entries', 'items', 'files', 'children', 'list', 'dirents', 'rows']) {
    if (Array.isArray(data?.[key])) {
      return data[key];
    }
  }

  if (Array.isArray(data?.result?.entries)) return data.result.entries;
  if (Array.isArray(data?.result?.items)) return data.result.items;

  return [];
}

function normalizePs5UploadDirEntry(entry, parentPath) {
  const rawName = String(getEntryValue(entry, ['name', 'filename', 'file_name', 'basename', 'displayName']) || '').trim();
  const rawPath = String(getEntryValue(entry, ['path', 'fullPath', 'full_path', 'remotePath']) || '').trim();
  const entryPath = rawPath
    ? normalizeRemoteFsPath(rawPath)
    : normalizeRemoteFsPath(`${normalizeRemoteFsPath(parentPath)}/${rawName}`);

  const name = rawName || path.posix.basename(entryPath);
  const kind = String(getEntryValue(entry, ['type', 'kind', 'entryType']) || '').toLowerCase();
  const isDir = entry?.is_dir === true ||
    entry?.isDir === true ||
    entry?.directory === true ||
    kind === 'dir' ||
    kind === 'directory' ||
    kind === 'folder';

  const sizeNumber = Number(getEntryValue(entry, ['size', 'bytes', 'file_size', 'length']) || 0);

  return {
    name,
    path: entryPath,
    isDir,
    type: isDir ? 'directory' : 'file',
    size: Number.isFinite(sizeNumber) ? sizeNumber : 0,
    sizeLabel: formatDashboardSize(Number.isFinite(sizeNumber) ? sizeNumber : 0),
    modifiedAt: getEntryValue(entry, ['modifiedAt', 'modified_at', 'mtime', 'lastModified', 'last_modified']) || null
  };
}

async function ps5UploadListDir(addr, remotePath, options = {}) {
  const limit = Number.parseInt(String(options.limit || 5000), 10);
  const query = `/api/ps5/list-dir?addr=${encodeURIComponent(addr)}&path=${encodeURIComponent(remotePath)}&limit=${encodeURIComponent(limit)}`;
  const data = await ps5UploadFetchJson(query, {}, 30000);
  const entries = extractPs5UploadDirEntries(data).map((entry) => normalizePs5UploadDirEntry(entry, remotePath));

  return {
    ok: true,
    path: remotePath,
    entries,
    raw: data
  };
}

async function ps5UploadListRemoteFiles(addr, remoteRoot, allowedExtensions = [], maxDepth = 4) {
  const root = normalizeRemoteFsPath(remoteRoot);
  const allowed = new Set((allowedExtensions || []).map((item) => String(item || '').toLowerCase()).filter(Boolean));
  const results = [];
  const visited = new Set();

  async function visit(currentPath, depth) {
    const cleanPath = normalizeRemoteFsPath(currentPath);

    if (visited.has(cleanPath) || depth > maxDepth) {
      return;
    }

    visited.add(cleanPath);

    let listing;

    try {
      listing = await ps5UploadListDir(addr, cleanPath);
    } catch (error) {
      if (cleanPath === root) {
        throw error;
      }

      return;
    }

    for (const entry of listing.entries) {
      if (!entry.name || entry.name === '.' || entry.name === '..') {
        continue;
      }

      if (entry.isDir) {
        await visit(entry.path, depth + 1);
        continue;
      }

      const ext = path.posix.extname(entry.name).toLowerCase();

      if (allowed.size && !allowed.has(ext)) {
        continue;
      }

      results.push(entry);
    }
  }

  await visit(root, 0);

  results.sort((a, b) => a.name.localeCompare(b.name));

  return results;
}

// Display name comes from the app's metadata, not its PPSA directory name.
const homebrewTitleCache = new Map();
function extractHomebrewTitle(param) {
  if (!param || typeof param !== 'object') return '';
  const fields = [param.titleName, param.title_name, param.title, param?.localizedParameters?.titleName];
  for (const value of fields) {
    if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 180);
  }
  const localized = param.localizedParameters;
  if (localized && typeof localized === 'object') {
    for (const value of Object.values(localized)) {
      if (typeof value?.titleName === 'string' && value.titleName.trim()) return value.titleName.trim().slice(0, 180);
    }
  }
  return '';
}
function readLocalHomebrewTitle(name) {
  const jsonPath = path.join(resolvePs5HomebrewAppPath(name), 'sce_sys', 'param.json');
  try {
    const stat = fs.lstatSync(jsonPath);
    if (!stat.isFile() || stat.size > 1024 * 1024) return '';
    return extractHomebrewTitle(JSON.parse(fs.readFileSync(jsonPath, 'utf8')));
  } catch (_) { return ''; }
}
async function readPs5HomebrewTitle(name, addr) {
  const localTitle = readLocalHomebrewTitle(name);
  const cacheKey = addr + ':' + name;
  const existing = homebrewTitleCache.get(cacheKey);
  if (existing && existing.until > Date.now()) return { titleName: existing.titleName, from: existing.from };
  const folder = ensureSimpleHomebrewName(name);
  const root = ps5HomebrewRemoteRoot.replace(/\/+$/, '');
  const remoteFile = `${root}/${folder}/sce_sys/param.json`;
  // Read only a metadata file. Stage it outside the local library and limit its size.
  ensurePs5HomebrewDirs();
  const staging = fs.mkdtempSync(path.join(ps5HomebrewTmpDir, 'metadata-'));
  try {
    const start = await ps5UploadFetchJson('/api/transfer/download', {
      method: 'POST',
      body: JSON.stringify({ addr, src_path: remoteFile, dest_dir: staging, kind: 'file', unsafe_read: false })
    }, 30000);
    const jobId = extractPs5UploadJobId(start);
    if (!jobId) throw new Error('PS5Upload did not return a job ID for homebrew metadata');
    await ps5UploadPollJob(jobId, 120000);
    const output = path.join(staging, 'param.json');
    const stat = fs.lstatSync(output);
    if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error('Invalid PS5 param.json');
    const titleName = extractHomebrewTitle(JSON.parse(fs.readFileSync(output, 'utf8'))) || localTitle;
    homebrewTitleCache.set(cacheKey, { titleName, from: titleName ? 'PS5 param.json' : 'unknown', until: Date.now() + 6 * 3600000 });
    return { titleName, from: 'PS5 param.json' };
  } catch (error) {
    if (localTitle) return { titleName: localTitle, from: 'local param.json' };
    return { titleName: '', from: 'unavailable' };
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

async function syncPs5HomebrewFromConsole(name, addr) {
  ensurePs5HomebrewDirs();
  const folder = ensureSimpleHomebrewName(name);
  const root = normalizeRemoteFsPath(ps5HomebrewRemoteRoot);
  const remote = ensureRemotePathInsideRoot(root, `${root}/${folder}`);
  const listing = await ps5UploadListDir(addr, root, { limit: 10000 });
  const entry = listing.entries.find((item) => item.name === folder && item.path === remote);
  if (!entry || !entry.isDir) throw new Error('PS5 homebrew directory not found: ' + remote);
  const stage = fs.mkdtempSync(path.join(ps5HomebrewTmpDir, 'from-ps5-'));
  const destination = resolvePs5HomebrewAppPath(folder);
  const backupDir = path.join(ps5HomebrewDir, 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  try {
    const start = await ps5UploadFetchJson('/api/transfer/download', {
      method: 'POST',
      body: JSON.stringify({ addr, src_path: remote, dest_dir: stage, kind: 'folder', unsafe_read: false })
    }, 30000);
    const jobId = extractPs5UploadJobId(start);
    if (!jobId) throw new Error('PS5Upload did not return a directory download job ID: ' + JSON.stringify(start));
    await ps5UploadPollJob(jobId, 3600000);
    // PS5Upload appends the folder basename to dest_dir for directory downloads.
    let downloaded = path.join(stage, folder);
    if (!fs.existsSync(downloaded)) {
      // Some engines place directory contents directly inside dest_dir.
      const entries = fs.readdirSync(stage);
      if (entries.length && entries.every((x) => x !== folder)) downloaded = stage;
    }
    if (!fs.existsSync(downloaded) || !fs.lstatSync(downloaded).isDirectory()) {
      throw new Error('PS5Upload completed but did not create an app directory.');
    }
    // Reject links and special files. Do not copy partial or untrusted trees.
    const pending = [downloaded];
    let files = 0, bytes = 0;
    while (pending.length) {
      const directory = pending.pop();
      for (const child of fs.readdirSync(directory)) {
        const full = path.join(directory, child);
        const stat = fs.lstatSync(full);
        if (stat.isSymbolicLink() || (!stat.isDirectory() && !stat.isFile())) {
          throw new Error('Downloaded app contains a symlink or unsupported file: ' + child);
        }
        if (stat.isDirectory()) pending.push(full);
        else { files++; bytes += stat.size; if (files > 100000) throw new Error('Too many files in homebrew download'); }
      }
    }
    if (!files) throw new Error('PS5 download is empty. Existing local copy was not touched.');
    const incoming = destination + '.incoming-' + crypto.randomBytes(5).toString('hex');
    const backup = path.join(backupDir, folder + '.from-ps5-' + new Date().toISOString().replace(/[:.]/g, '-'));
    let backedUp = false;
    try {
      copyDirectorySync(downloaded, incoming);
      if (fs.existsSync(destination)) { fs.renameSync(destination, backup); backedUp = true; }
      fs.renameSync(incoming, destination);
    } catch (error) {
      fs.rmSync(incoming, { recursive: true, force: true });
      if (backedUp && !fs.existsSync(destination)) fs.renameSync(backup, destination);
      throw error;
    }
    return { message: `Downloaded ${folder} from PS5 to local library (${files} files, ${formatDashboardSize(bytes)}).` + (backedUp ? ' Previous local copy backed up.' : ''), name: folder, files, bytes, backup: backedUp ? backup : '', jobId };
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

function getPs5RemoteHost(options = {}) {
  const host = String(options.host || process.env.PS5_ADDR || currentPS5ipadr || '').trim();

  if (!isValidHost(host.replace(/:\d+$/, ''))) {
    throw new Error('Missing or invalid PS5 host/IP');
  }

  return normalizePs5UploadAddr(host);
}

async function getProsperoEdenRemoteRoms(options = {}) {
  const addr = getPs5RemoteHost(options);
  const files = await ps5UploadListRemoteFiles(addr, switchGameRemoteRoot, switchGameExtensions, 5);

  return {
    ok: true,
    ps5_addr: addr,
    remoteRoot: switchGameRemoteRoot,
    roms: files
  };
}

async function deleteProsperoEdenRemoteRom(remotePath, options = {}) {
  const addr = getPs5RemoteHost(options);
  const target = ensureRemotePathInsideRoot(switchGameRemoteRoot, remotePath);
  const result = await ps5UploadDeletePath(addr, target, ps5FtpTimeoutMs);

  return {
    ok: true,
    message: `Deleted ${target} from ProsperoEden roms`,
    ps5_addr: addr,
    remotePath: target,
    opId: result.opId,
    opStatus: result.opStatus
  };
}


function getRetroRemoteAllowedExtensions() {
  return Array.from(new Set([
    ...ps1GameExtensions,
    ...retroGameExtensions
  ]));
}

async function getRetroRemoteGames(options = {}) {
  const addr = getPs5RemoteHost(options);
  const files = await ps5UploadListRemoteFiles(addr, retroRemoteRoot, getRetroRemoteAllowedExtensions(), 6);

  return {
    ok: true,
    ps5_addr: addr,
    remoteRoot: retroRemoteRoot,
    games: files.map((file) => {
      const relative = file.path.startsWith(`${retroRemoteRoot}/`)
        ? file.path.slice(retroRemoteRoot.length + 1)
        : file.name;
      const system = relative.split('/').filter(Boolean)[0] || 'ROMs';

      return {
        ...file,
        relative,
        system
      };
    })
  };
}

async function deleteRetroRemoteGame(remotePath, options = {}) {
  const addr = getPs5RemoteHost(options);
  const target = ensureRemotePathInsideRoot(retroRemoteRoot, remotePath);
  const result = await ps5UploadDeletePath(addr, target, ps5FtpTimeoutMs);

  return {
    ok: true,
    message: `Deleted ${target} from Retro ROMs`,
    ps5_addr: addr,
    remotePath: target,
    opId: result.opId,
    opStatus: result.opStatus
  };
}

async function getPs5sx2RemoteGames(options = {}) {
  const addr = getPs5RemoteHost(options);
  const files = await ps5UploadListRemoteFiles(addr, ps2GameRemoteRoot, ps2GameExtensions, 5);

  return {
    ok: true,
    ps5_addr: addr,
    remoteRoot: ps2GameRemoteRoot,
    games: files
  };
}

async function deletePs5sx2RemoteGame(remotePath, options = {}) {
  const addr = getPs5RemoteHost(options);
  const target = ensureRemotePathInsideRoot(ps2GameRemoteRoot, remotePath);
  const result = await ps5UploadDeletePath(addr, target, ps5FtpTimeoutMs);

  return {
    ok: true,
    message: `Deleted ${target} from PCSX2 games`,
    ps5_addr: addr,
    remotePath: target,
    opId: result.opId,
    opStatus: result.opStatus
  };
}


async function deletePs5HomebrewRemote(folderName, options = {}) {
  const folder = ensureSimpleHomebrewName(folderName);
  const host = String(options.host || process.env.PS5_ADDR || currentPS5ipadr || '').trim();

  if (!isValidHost(host.replace(/:\d+$/, ''))) {
    throw new Error('Missing or invalid PS5 host/IP');
  }

  const addr = normalizePs5UploadAddr(host);
  const remoteRoot = String(options.remoteRoot || ps5HomebrewRemoteRoot || '/data/homebrew').replace(/\/+$/, '') || '/data/homebrew';
  const remotePath = `${remoteRoot}/${folder}`;

  const result = await ps5UploadDeletePath(addr, remotePath, ps5FtpTimeoutMs);

  return {
    ok: true,
    method: 'ps5upload',
    message: `Deleted ${remotePath} from ${addr}`,
    folder,
    remotePath,
    opId: result.opId,
    opStatus: result.opStatus
  };
}


async function deployPs5HomebrewAppWithPs5Upload(folderName, options = {}) {
  const appPath = resolvePs5HomebrewAppPath(folderName);

  if (!fs.existsSync(appPath)) {
    throw new Error('Homebrew app not found');
  }

  const host = String(options.host || process.env.PS5_ADDR || currentPS5ipadr || '').trim();

  if (!isValidHost(host.replace(/:\d+$/, ''))) {
    throw new Error('Missing or invalid PS5 host/IP');
  }

  const addr = normalizePs5UploadAddr(host);
  const folder = path.basename(appPath);
  const remoteRoot = String(options.remoteRoot || ps5HomebrewRemoteRoot || '/data/homebrew').replace(/\/+$/, '') || '/data/homebrew';
  const remotePath = `${remoteRoot}/${folder}`;
  const files = listFilesRecursive(appPath);

  if (files.length === 0) {
    throw new Error('Homebrew folder is empty');
  }

  await ps5UploadMkdir(addr, remoteRoot).catch(() => {});
  await ps5UploadMkdir(addr, remotePath).catch(() => {});

  // Plain directory transfer is used here instead of /api/transfer/dir-reconcile.
  // The reconcile endpoint only accepts modes such as fast/resume, not overwrite.
  // /api/transfer/dir uploads the extracted folder contents to the chosen destination.
  const start = await ps5UploadFetchJson('/api/transfer/dir', {
    method: 'POST',
    body: JSON.stringify({
      src_dir: appPath,
      dest_root: remotePath,
      addr,
      tx_id: null,
      excludes: [],
      bandwidth_cap_mbps: null
    })
  }, 30000);

  const jobId = start.job_id || start.jobId || start.id || start.job;

  if (!jobId) {
    throw new Error(`PS5Upload did not return a transfer job id: ${JSON.stringify(start)}`);
  }

  const job = await ps5UploadPollJob(jobId, ps5FtpTimeoutMs, () => {});

  return {
    ok: true,
    method: 'ps5upload',
    message: `Deployed ${folder} to ${addr}${remotePath} with PS5Upload`,
    folder,
    remotePath,
    uploaded: files.length,
    total: files.length,
    jobId,
    job
  };
}

async function deployPs5HomebrewAppWithFtp(folderName, options = {}) {

  const appPath = resolvePs5HomebrewAppPath(folderName);

  if (!fs.existsSync(appPath)) {
    throw new Error('Homebrew app not found');
  }

  const host = String(options.host || currentPS5ipadr || '').trim();

  if (!isValidHost(host)) {
    throw new Error('Missing or invalid PS5 host/IP');
  }

  const portNumber = Number.parseInt(String(options.port || ps5FtpPort), 10);

  if (!Number.isInteger(portNumber) || portNumber <= 0 || portNumber > 65535) {
    throw new Error('Invalid PS5 FTP port');
  }

  const remoteRoot = String(options.remoteRoot || ps5HomebrewRemoteRoot || '/data/homebrew').replace(/\/+$/, '') || '/data/homebrew';
  const username = String(options.username || '').trim();
  const password = String(options.password || '');
  const files = listFilesRecursive(appPath);

  if (files.length === 0) {
    throw new Error('Homebrew folder is empty');
  }

  const uploaded = [];
  const errors = [];

  for (const file of files) {
    const remotePath = `${remoteRoot}/${path.basename(appPath)}/${file.relativePath}`;

    try {
      await runCurlFtpUpload({
        host,
        portNumber,
        username,
        password,
        localPath: file.filepath,
        remotePath
      });

      uploaded.push(file.relativePath);
    } catch (error) {
      errors.push({
        file: file.relativePath,
        message: error.message
      });
      break;
    }
  }

  if (errors.length) {
    throw new Error(`FTP upload failed after ${uploaded.length}/${files.length} file(s): ${errors[0].file}: ${errors[0].message}`);
  }

  return {
    ok: true,
    method: 'ftp',
    message: `Uploaded ${path.basename(appPath)} to ${host}:${portNumber}${remoteRoot}`,
    folder: path.basename(appPath),
    remotePath: `${remoteRoot}/${path.basename(appPath)}`,
    uploaded: uploaded.length,
    total: files.length
  };
}

async function deployPs5HomebrewApp(folderName, options = {}) {
  const method = String(options.method || ps5HomebrewDeployMethod || 'ps5upload').toLowerCase();

  if (method === 'ftp') {
    return deployPs5HomebrewAppWithFtp(folderName, options);
  }

  return deployPs5HomebrewAppWithPs5Upload(folderName, options);
}


function renderPs5StandaloneNavCss() {
  return `
    .ps5-page-nav {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      margin: 0 0 18px;
      padding: 14px 16px;
      color: var(--text);
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 20px;
      box-shadow: 0 14px 46px rgba(0, 0, 0, 0.24);
    }

    .ps5-nav-left,
    .ps5-nav-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .ps5-current-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 70px;
      padding: 8px 13px;
      color: #fff;
      background: linear-gradient(135deg, #2563eb, #0ea5e9);
      border-radius: 999px;
      font-weight: 1000;
      letter-spacing: -.04em;
    }

    .ps5-nav-title {
      display: grid;
      gap: 2px;
    }

    .ps5-nav-title strong {
      line-height: 1;
    }

    .ps5-nav-title span {
      color: var(--muted);
      font-size: .88rem;
    }

    .ps5-nav-button {
      min-height: 34px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 7px 10px;
      color: #fff;
      text-decoration: none;
      font-size: .84rem;
      font-weight: 950;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 999px;
      background: rgba(2, 6, 23, 0.28);
      box-shadow: inset 0 1px 0 rgba(255,255,255,.08);
      white-space: nowrap;
    }

    .ps5-nav-button:hover,
    .ps5-nav-button.active {
      color: #fff;
      border-color: rgba(125, 211, 252, 0.50);
      background: linear-gradient(135deg, #2563eb, #0ea5e9);
    }

    .ps5-nav-button i {
      pointer-events: none;
    }

    @media (max-width: 900px) {
      .ps5-page-nav {
        align-items: stretch;
        flex-direction: column;
      }

      .ps5-nav-left,
      .ps5-nav-actions {
        width: 100%;
      }

      .ps5-nav-actions .ps5-nav-button {
        flex: 1 1 180px;
      }
    }
  `;
}

function renderPs5NavBar(active = '') {
  const title = active === 'payloads'
    ? 'Payload / ELF manager'
    : active === 'homebrew'
      ? 'Homebrew app manager'
      : active === 'switch'
      ? 'Nintendo Switch / ProsperoEden'
      : active === 'ps5sx2'
      ? 'PS5SX2 / PCSX2 manager'
      : active === 'retro'
      ? 'Retro manager'
      : active === 'links'
      ? 'PS5 links'
      : active === 'ps5upload'
        ? 'PS5Upload web UI'
        : active === 'tools'
        ? 'Relapse / etaHEN tools'
        : 'PS5 package library';

  const subtitle = active === 'payloads'
    ? 'Upload, manage and send PS5 payloads'
    : active === 'homebrew'
      ? 'Upload ZIP folders or EXFAT files directly to /data/homebrew'
      : active === 'switch'
        ? 'Upload keys, firmware, updates and mods to /data/prosperoeden'
      : active === 'ps5sx2'
        ? 'Upload BIOS files to /data/PCSX2/bios'
      : active === 'retro'
        ? 'Manage installed RetroArch / ES-DE ROMs'
      : active === 'links'
        ? 'Open web UIs running on the PS5'
      : active === 'ps5upload'
        ? 'Manage installs through the integrated ps5upload engine'
        : active === 'tools'
        ? 'Relapse host, ELF sender and etaHEN DPI'
        : 'PS5 view: PS4 + PS5 packages';

  const navButton = (href, icon, label, key) => `
        <a class="ps5-nav-button${active === key ? ' active' : ''}" href="${href}">
          <i class="fa-solid ${icon}"></i>
          ${label}
        </a>`;

  return `
    <section class="ps5-page-nav" aria-label="PS5 navigation">
      <div class="ps5-nav-left">
        <span class="ps5-current-badge">PS5</span>
        <span class="ps5-nav-title">
          <strong>${title}</strong>
          <span>${subtitle}</span>
        </span>
      </div>
      <div class="ps5-nav-actions">
${navButton('/', 'fa-house', 'Main page', 'main')}
${navButton('/ps5', 'fa-gamepad', 'PS5 library', 'ps5')}
${navButton('/ps4', 'fa-gamepad', 'PS4 library', 'ps4')}
${navButton('/ps5/payloads', 'fa-microchip', 'Payloads / ELF', 'payloads')}
${navButton('/ps5/homebrew', 'fa-folder-tree', 'Homebrew apps', 'homebrew')}
${navButton('/ps5/nintendoswitch', 'fa-gamepad', 'Nintendo Switch', 'switch')}
${navButton('/ps5/ps5sx2', 'fa-compact-disc', 'PS5SX2', 'ps5sx2')}
${navButton('/ps5/retro', 'fa-dice-d20', 'Retro', 'retro')}
${navButton('/ps5/links', 'fa-link', 'PS5 links', 'links')}
${navButton('/ps5/tools', 'fa-wrench', 'PS5 tools', 'tools')}
      </div>
    </section>`;
}



function renderPs5HomebrewPage() {
  const uploadLimit = process.env.PS5_HOMEBREW_UPLOAD_LIMIT || '2gb';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>PS5 Homebrew Apps - PKG Sender</title>
  <link rel="stylesheet" href="/css/fontawesome.min.css">
  <link rel="stylesheet" href="/css/solid.min.css">
  <style>
    ${renderPs5StandaloneNavCss()}

    :root {
      --bg: #07111f;
      --panel: rgba(15, 23, 42, 0.86);
      --panel-2: rgba(30, 41, 59, 0.64);
      --border: rgba(255,255,255,0.14);
      --text: #eef3ff;
      --muted: #a9b8d4;
      --blue: #3b82f6;
      --green: #22c55e;
      --red: #ef4444;
      --yellow: #f59e0b;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      min-height: 100vh;
      font-family: Inter, Segoe UI, Roboto, Arial, sans-serif;
      color: var(--text);
      background:
        radial-gradient(circle at top left, rgba(59,130,246,.32), transparent 34rem),
        radial-gradient(circle at bottom right, rgba(34,197,94,.18), transparent 38rem),
        var(--bg);
    }

    .page {
      width: min(1360px, calc(100vw - 48px));
      margin: 0 auto;
      padding: 18px 0 60px;
    }

    .hero,
    .panel {
      border: 1px solid var(--border);
      background: var(--panel);
      border-radius: 26px;
      box-shadow: 0 24px 80px rgba(0,0,0,.32);
      backdrop-filter: blur(18px);
    }

    .hero {
      padding: 28px;
      margin-bottom: 18px;
    }

    .eyebrow {
      margin: 0 0 8px;
      color: #93c5fd;
      text-transform: uppercase;
      letter-spacing: .12em;
      font-size: .78rem;
      font-weight: 1000;
    }

    h1, h2, h3, p { margin-top: 0; }

    h1 {
      margin-bottom: 10px;
      font-size: clamp(2rem, 5vw, 4rem);
      line-height: .95;
      letter-spacing: -.07em;
    }

    .muted {
      color: var(--muted);
      line-height: 1.55;
    }

    .grid {
      display: grid;
      grid-template-columns: minmax(0, .95fr) minmax(0, 1.45fr);
      gap: 18px;
    }

    .panel {
      padding: 20px;
      min-width: 0;
    }

    .field {
      display: grid;
      gap: 7px;
      margin-bottom: 14px;
    }

    label {
      color: var(--muted);
      font-size: .85rem;
      font-weight: 800;
    }

    input[type="text"],
    input[type="number"],
    input[type="password"],
    input[type="file"] {
      width: 100%;
      color: var(--text);
      background: rgba(2, 6, 23, .6);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 12px 13px;
      outline: none;
    }

    .btn {
      appearance: none;
      border: 0;
      cursor: pointer;
      border-radius: 14px;
      padding: 11px 14px;
      color: #fff;
      background: linear-gradient(135deg, #2563eb, #0ea5e9);
      font-weight: 950;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      text-decoration: none;
      white-space: nowrap;
    }

    .btn.secondary { background: rgba(255,255,255,.10); border: 1px solid var(--border); }
    .btn.green { background: linear-gradient(135deg, #16a34a, #22c55e); }
    .btn.red { background: linear-gradient(135deg, #dc2626, #ef4444); }
    .btn:disabled { opacity: .55; cursor: not-allowed; }

    .homebrew-list {
      display: grid;
      gap: 12px;
    }

    .homebrew-item {
      display: flex;
      flex-direction: column;
      gap: 14px;
      align-items: stretch;
      padding: 18px;
      min-width: 0;
      border: 1px solid var(--border);
      background: var(--panel-2);
      border-radius: 18px;
    }

    .homebrew-name {
      display: grid;
      gap: 4px;
      min-width: 0;
    }

    .homebrew-name strong {
      font-size: 1.12rem;
      line-height: 1.35;
      overflow-wrap: anywhere;
    }
    .homebrew-folder { font-size: .88rem; color: var(--muted); overflow-wrap: anywhere; }
    .homebrew-title { font-weight: 850; }
    .homebrew-name small { line-height: 1.45; overflow-wrap: anywhere; }

    .homebrew-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      justify-content: flex-start;
      align-items: center;
    }
    .homebrew-actions .btn { flex: 0 0 auto; }

    .status {
      min-height: 44px;
      margin-top: 14px;
      padding: 12px 14px;
      border-radius: 16px;
      border: 1px solid var(--border);
      background: rgba(255,255,255,.06);
      color: var(--muted);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    .status.success { color: #bbf7d0; border-color: rgba(34,197,94,.35); }
    .status.error { color: #fecaca; border-color: rgba(239,68,68,.40); }

    .empty {
      padding: 22px;
      text-align: center;
      color: var(--muted);
      border: 1px dashed var(--border);
      border-radius: 18px;
    }

    .help-box {
      padding: 14px;
      margin-top: 14px;
      color: #dbeafe;
      border: 1px solid rgba(125, 211, 252, 0.25);
      border-radius: 16px;
      background: rgba(14, 165, 233, 0.08);
      line-height: 1.55;
    }

    @media (max-width: 900px) {
      .grid { grid-template-columns: 1fr; }
      .homebrew-actions .btn { flex: 1 1 145px; white-space: normal; }
      .homebrew-item { padding: 14px; }
    }
  </style>
</head>
<body>
  <main class="page">
    ${renderPs5NavBar('homebrew')}

    <section class="hero">
      <p class="eyebrow">PS5</p>
      <h1>Homebrew app manager</h1>
      <p class="muted">
        Local homebrew library is always available, even when your PS5 is offline. When online, it also shows the live PS5 <strong>/data/homebrew/</strong> directory. Download ZIP updates from GitHub, then use <strong>Sync to PS5</strong> to deploy. ZIP uploads are extracted and synced to an app folder; .exfat uploads are saved locally and transferred to /data/homebrew/ when PS5 is available.
      </p>
    </section>

    <section class="grid">
      <article class="panel">
        <p class="eyebrow">PS5Upload</p>
        <h2>Deploy settings</h2>

        <div class="field">
          <label for="ps5Host">PS5 IP / host</label>
          <input id="ps5Host" type="text" value="${escapeHtml(currentPS5ipadr || '')}" placeholder="192.168.1.110">
        </div>

        <input id="ps5Port" type="hidden" value="${ps5FtpPort}">
        <input id="ftpUser" type="hidden" value="">
        <input id="ftpPass" type="hidden" value="">

        <div class="field">
          <label for="remoteRoot">Remote folder</label>
          <input id="remoteRoot" type="text" value="${escapeHtml(ps5HomebrewRemoteRoot)}" placeholder="/data/homebrew">
        </div>

        <div class="help-box">
          This uses <strong>PS5Upload</strong>, not FTP. Keep the ps5upload payload running on the PS5
          and make sure ports <strong>9113</strong>/<strong>9114</strong> are reachable.
          The deploy target is <strong>/data/homebrew/&lt;folder&gt;</strong>, and the remote delete button removes that same folder from the PS5.
        </div>

        <hr style="border:0;border-top:1px solid rgba(255,255,255,.12);margin:18px 0">

        <p class="eyebrow">Reverse sync</p>
        <h2>Sync homebrews from PS5</h2>
        <div class="help-box">
          Copy installed homebrew folders from <strong>/data/homebrew/</strong> on the PS5
          into this server's local homebrew library. Nothing is deleted on your PS5.
        </div>
        <label class="checkrow" for="overwriteHomebrewFromPs5">
          <input id="overwriteHomebrewFromPs5" type="checkbox">
          <span>Overwrite existing local homebrews (with backups). Leave unchecked to download only missing folders.</span>
        </label>
        <button class="btn secondary" id="syncAllHomebrewFromPs5Btn" type="button">
          <i class="fa-solid fa-download"></i> Sync from PS5 to server
        </button>
        <div class="status" id="bulkHomebrewStatus" aria-live="polite" style="display:none"></div>

        <hr style="border:0;border-top:1px solid rgba(255,255,255,.12);margin:18px 0">

        <p class="eyebrow">Upload</p>
        <h2>Add homebrew ZIP or EXFAT</h2>

        <div class="field">
          <label for="homebrewFile">Homebrew ZIP / EXFAT file</label>
          <input id="homebrewFile" type="file" accept=".zip,.exfat">
        </div>

        <button class="btn green" id="uploadBtn" type="button">
          <i class="fa-solid fa-upload"></i>
          Upload to PS5
        </button>
        <label class="checkrow" for="overwriteHomebrewOnPs5">
          <input id="overwriteHomebrewOnPs5" type="checkbox">
          <span>Overwrite matching files or app folders already on PS5. Unchecked by default.</span>
        </label>
        <p class="muted" style="margin-top:12px">
          ZIP limit: ${escapeHtml(uploadLimit)}. EXFAT limit: ${escapeHtml(process.env.PS5_HOMEBREW_EXFAT_LIMIT_GB || '32')} GB. ZIP → /data/homebrew/&lt;folder&gt;/ · EXFAT saved locally first, then → /data/homebrew/&lt;filename&gt;.exfat.
        </p>

        <div class="status" id="statusBox">Ready.</div>
      </article>

      <article class="panel">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px">
          <div>
            <p class="eyebrow">Library</p>
            <h2 style="margin:0">Installed PS5 homebrew &amp; local library</h2>
          </div>
          <button class="btn secondary" id="refreshBtn" type="button">
            <i class="fa-solid fa-rotate"></i>
            Refresh
          </button>
        </div>

        <div class="homebrew-list" id="homebrewList"></div>
      </article>
    </section>
  </main>

  <script>
    (function () {
      'use strict';

      var listEl = document.getElementById('homebrewList');
      var statusBox = document.getElementById('statusBox');
      var uploadBtn = document.getElementById('uploadBtn');
      var refreshBtn = document.getElementById('refreshBtn');
      var syncAllBtn = document.getElementById('syncAllHomebrewFromPs5Btn');
      var syncAllOverwrite = document.getElementById('overwriteHomebrewFromPs5');
      var bulkStatus = document.getElementById('bulkHomebrewStatus');
      var fileInput = document.getElementById('homebrewFile');
      var overwriteHomebrewOnPs5 = document.getElementById('overwriteHomebrewOnPs5');
      var hostInput = document.getElementById('ps5Host');
      var portInput = document.getElementById('ps5Port');
      var remoteRootInput = document.getElementById('remoteRoot');
      var ftpUserInput = document.getElementById('ftpUser');
      var ftpPassInput = document.getElementById('ftpPass');
      var NL = String.fromCharCode(10);

      function trimTrailingSlashes(value) {
        value = String(value || '');
        while (value.length > 1 && value.charAt(value.length - 1) === '/') {
          value = value.slice(0, -1);
        }
        return value || '/';
      }

      function setStatus(message, type) {
        if (!statusBox) return;
        statusBox.className = 'status ' + (type || '');
        statusBox.textContent = message || '';
      }

      function escapeText(value) {
        return String(value || '').replace(/[&<>"']/g, function (char) {
          return {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
          }[char];
        });
      }

      function requestJson(url, options) {
        options = options || {};
        options.headers = options.headers || {};
        options.headers.Accept = 'application/json';

        return fetch(url, options).then(function (response) {
          return response.text().then(function (text) {
            var data = {};
            try {
              data = text ? JSON.parse(text) : {};
            } catch (error) {
              data = { message: text };
            }

            if (!response.ok) {
              throw new Error(data.message || data.error || response.statusText);
            }

            return data;
          });
        });
      }

      function appActionUrl(app, action) {
        return '/api/ps5/homebrew/apps/' + encodeURIComponent(app.name) + '/' + action;
      }

      var titleLookupQueue = [];
      var titleLookupActive = 0;
      function queueHomebrewTitleLookup(app, target) {
        titleLookupQueue.push({ app: app, target: target });
        function runNext() {
          while (titleLookupActive < 2 && titleLookupQueue.length) {
            var task = titleLookupQueue.shift();
            titleLookupActive++;
            (function (one) {
              requestJson(appActionUrl(one.app, 'title') + '?host=' + encodeURIComponent(hostInput.value.trim()))
                .then(function (data) { if (data.titleName && one.target) one.target.textContent = data.titleName; })
                .catch(function () {})
                .finally(function () { titleLookupActive--; runNext(); });
            })(task);
          }
        }
        runNext();
      }

      function renderApps(apps) {
        if (!listEl) return;
        listEl.innerHTML = '';
        if (!apps.length) {
          listEl.innerHTML = '<div class="empty">No homebrew folders or EXFAT files in the local library. Use Sync from PS5 when the console is online, or upload a ZIP to add one.</div>';
          return;
        }
        apps.forEach(function (app) {
          var item = document.createElement('div');
          item.className = 'homebrew-item';
          var local = app.localInfo;
          var source = app.source || {};
          var ps5Presence = app.ps5Online === false ? 'PS5 offline · Installation status unknown' :
            (app.installed ? 'Installed on PS5' : 'Not installed on PS5');
          var meta = ps5Presence + ' · ' +
            (app.isDir ? 'Folder' : 'File') + ' · ' +
            (local ? ('Local: ' + local.sizeLabel + ' / ' + local.fileCount + ' files') : 'No local copy') +
            (source.installedTag ? ' · Synced: ' + source.installedTag : '');
          item.innerHTML =
            '<div class="homebrew-name">' +
              '<strong class="homebrew-title" data-title>' + escapeText(app.titleName || app.name) + '</strong>' +
              '<div class="homebrew-folder">' + (app.isDir ? 'Folder: ' : 'File: ') + escapeText(app.name) + (app.titleId && app.titleId !== app.name ? ' · ID: ' + escapeText(app.titleId) : '') + '</div>' +
              '<small class="muted">' + escapeText(meta) + '</small>' +
              (source.repo ? '<small class="muted">GitHub: ' + escapeText(source.repo) + ' · Asset: ' + escapeText(source.assetHint || 'any ZIP') + '</small>' : '') +
            '</div>' +
            '<div class="homebrew-actions">' +
              '<button class="btn secondary" type="button" data-action="source" ' + (!app.isDir ? 'disabled' : '') + '>Set source</button>' +
              '<button class="btn secondary" type="button" data-action="check" ' + (!app.isDir ? 'disabled' : '') + '>Check updates</button>' +
              '<button class="btn green" type="button" data-action="download" ' + (!app.isDir ? 'disabled' : '') + '>Download update</button>' +
              '<button class="btn green" type="button" data-action="sync" ' + (!app.local ? 'disabled' : '') + '>Sync to PS5</button>' +

              (app.installed ? '<button class="btn red" type="button" data-action="delete-remote">Delete from PS5</button>' : '') +
              (app.local ? '<button class="btn secondary" type="button" data-action="delete">Delete local</button>' : '') +
            '</div>';
          item.querySelector('[data-action="source"]').onclick = function () { setSource(app); };
          item.querySelector('[data-action="check"]').onclick = function () { checkUpdate(app); };
          item.querySelector('[data-action="download"]').onclick = function () { downloadUpdate(app); };
          item.querySelector('[data-action="sync"]').onclick = function () { syncHomebrew(app); };

          if (app.installed && app.isDir && !app.titleName && /^[a-zA-Z0-9._ -]{1,180}$/.test(app.name)) {
            var titleTarget = item.querySelector('[data-title]');
            queueHomebrewTitleLookup(app, titleTarget);
          }
          var remoteDeleteButton = item.querySelector('[data-action="delete-remote"]');
          if (remoteDeleteButton) remoteDeleteButton.onclick = function () { deleteRemoteApp(app); };
          var deleteButton = item.querySelector('[data-action="delete"]');
          if (deleteButton) deleteButton.onclick = function () { deleteApp(app); };
          listEl.appendChild(item);
        });
      }

      function loadApps() {
        setStatus('Reading PS5 /data/homebrew/ via PS5Upload...');
        return requestJson('/api/ps5/homebrew/apps?host=' + encodeURIComponent(hostInput.value.trim()))
          .then(function (data) {
            renderApps(data.apps || []);
            if (data.ps5Online === false) {
              setStatus('PS5 offline or unreachable. Showing ' + (data.apps || []).length +
                ' locally saved homebrew entries. PS5 installation status cannot be verified until it reconnects.' +
                (data.ps5Error ? NL + 'PS5: ' + data.ps5Error : ''), 'error');
            } else {
              setStatus('PS5 online. Found ' + (data.apps || []).length +
                ' homebrew entries (' + (data.localCount || 0) + ' local folders).', 'success');
            }
          })
          .catch(function (error) { setStatus(error.message, 'error'); });
      }

      function setSource(app) {
        var repo = prompt('GitHub owner/repo or full repository URL for ' + app.name, app.source?.repo || '');
        if (repo === null) return;
        var assetHint = prompt('ZIP asset filename or prefix (blank matches all ZIP assets)', app.source?.assetHint || '');
        if (assetHint === null) return;
        requestJson(appActionUrl(app, 'source'), {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ repo: repo, assetHint: assetHint })
        }).then(function () { setStatus('GitHub source saved for ' + app.name, 'success'); loadApps(); })
          .catch(function (error) { setStatus(error.message, 'error'); });
      }

      function checkUpdate(app) {
        setStatus('Checking GitHub release for ' + app.name + '...');
        return requestJson(appActionUrl(app, 'updates/check')).then(function (data) {
          var assets = (data.candidates || []).map(function (a) { return a.name; });
          setStatus(app.name + NL + 'Installed: ' + data.installed + NL +
            'Latest release: ' + data.latest + NL + 'Downloaded: ' + (data.downloaded || 'None') + NL +
            'Matching ZIP assets: ' + (assets.join(', ') || 'None') +
            (data.message ? NL + data.message : '') + NL + 'Status: ' + data.status, data.status === 'asset-missing' ? 'error' : 'success');
          return data;
        }).catch(function (error) { setStatus(error.message, 'error'); throw error; });
      }

      function downloadUpdate(app) {
        checkUpdate(app).then(function (data) {
          var matches = data.candidates || [];
          if (!matches.length) return;
          var chosen = matches[0].name;
          if (matches.length > 1) {
            var answer = prompt('Multiple ZIP assets found. Enter EXACT filename:\\n' + matches.map(function (a) { return a.name; }).join('\\n'), chosen);
            if (answer === null) return;
            if (!matches.some(function (a) { return a.name === answer; })) {
              setStatus('Filename must match a listed ZIP asset exactly.', 'error'); return;
            }
            chosen = answer;
          }
          if (!confirm('Download and extract ' + chosen + ' into the local library for ' + app.name + '?\\nThis does not update the PS5 until you click Sync to PS5.')) return;
          setStatus('Downloading ' + chosen + ' from GitHub...');
          requestJson(appActionUrl(app, 'updates/download'), {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ asset: chosen })
          }).then(function (result) { setStatus(result.message || 'Downloaded.', 'success'); loadApps(); })
            .catch(function (error) { setStatus(error.message, 'error'); });
        }).catch(function () {});
      }

      function syncAllHomebrewsFromPs5() {
        var overwrite = Boolean(syncAllOverwrite && syncAllOverwrite.checked);
        if (!confirm('Sync ALL installed homebrew folders from PS5 /data/homebrew/ to the server?\\n' +
          (overwrite ? 'Existing local folders will be backed up and replaced.' : 'Existing local folders will be skipped.') +
          '\\nNothing will be deleted from the PS5.')) return;
        syncAllBtn.disabled = true;
        if (bulkStatus) { bulkStatus.style.display = ''; bulkStatus.textContent = 'Starting whole-library sync...'; }
        setStatus('Starting homebrew reverse sync...');
        requestJson('/api/ps5/homebrew/sync-from-all', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ host: hostInput.value.trim(), overwrite: overwrite })
        }).then(function (started) {
          if (!started.jobId) throw new Error('No bulk sync job ID returned.');
          var url = '/api/ps5/homebrew/sync-from-all/status?jobId=' + encodeURIComponent(started.jobId);
          var poll = function () {
            requestJson(url).then(function (state) {
              var detail = (state.message || state.state) + NL +
                'Processed: ' + state.processed + ' / ' + state.total +
                ' · Downloaded: ' + state.downloaded +
                ' · Skipped: ' + state.skipped + ' · Failed: ' + state.failed +
                (state.current ? NL + 'Current: ' + state.current : '');
              if (state.failures && state.failures.length) {
                detail += NL + 'Failures: ' + state.failures.map(function (f) { return f.folder + ': ' + f.message; }).join('; ');
              }
              if (bulkStatus) { bulkStatus.textContent = detail; bulkStatus.className = 'status ' + (state.failed ? 'error' : ''); }
              if (state.state !== 'running') {
                syncAllBtn.disabled = false;
                setStatus(detail, state.failed || state.state === 'error' ? 'error' : 'success');
                loadApps(); return;
              }
              setTimeout(poll, 3000);
            }).catch(function (error) {
              syncAllBtn.disabled = false;
              setStatus('Bulk sync status: ' + error.message, 'error');
            });
          };
          poll();
        }).catch(function (error) {
          syncAllBtn.disabled = false;
          setStatus(error.message, 'error');
        });
      }

      function syncHomebrew(app) {
        if (app.local && !app.isDir && /\.exfat$/i.test(app.name)) {
          if (!confirm('Sync saved ' + app.name + ' to /data/homebrew/ on PS5?')) return;
          setStatus('Syncing local EXFAT ' + app.name + ' to PS5...');
          requestJson('/api/ps5/homebrew/exfat/' + encodeURIComponent(app.name) + '/sync', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ host: hostInput.value.trim(), overwrite: Boolean(overwriteHomebrewOnPs5 && overwriteHomebrewOnPs5.checked) })
          }).then(function (data) {
            if (!data.jobId) throw new Error('No transfer job returned');
            var poll = function () {
              requestJson('/api/ps5/homebrew/upload/status?jobId=' + encodeURIComponent(data.jobId))
                .then(function (job) {
                  setStatus(job.message || job.state, job.state === 'error' ? 'error' : job.state === 'completed' ? 'success' : '');
                  if (job.state === 'running') setTimeout(poll, 2500);
                  else loadApps();
                }).catch(function (error) { setStatus(error.message, 'error'); });
            };
            poll();
          }).catch(function (error) { setStatus(error.message, 'error'); });
          return;
        }
        if (!app.local || !app.isDir) { setStatus('A local extracted homebrew directory is required.', 'error'); return; }
        if (!confirm('Sync local ' + app.name + ' to ' + app.remotePath + '? Existing PS5 files with the same names will be overwritten. Other files are left untouched.')) return;
        setStatus('Syncing ' + app.name + ' to PS5. This can take some time...');
        requestJson(appActionUrl(app, 'sync'), {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ host: hostInput.value.trim() })
        }).then(function (result) { setStatus(result.message || 'Synced.', 'success'); loadApps(); })
          .catch(function (error) { setStatus(error.message, 'error'); });
      }

      function uploadHomebrew() {
        var file = fileInput && fileInput.files && fileInput.files[0];
        if (!file) { setStatus('Choose a ZIP or EXFAT file first.', 'error'); return; }
        var isExfat = /\\.exfat$/i.test(file.name);
        if (!isExfat && !/\\.zip$/i.test(file.name)) {
          setStatus('Only .zip and .exfat files are supported.', 'error'); return;
        }
        var overwrite = Boolean(overwriteHomebrewOnPs5 && overwriteHomebrewOnPs5.checked);
        var destination = isExfat ? '/data/homebrew/' + file.name : '/data/homebrew/<extracted app folder>/';
        if (!confirm('Upload ' + file.name + ' to the server and install to ' + destination + '?' +
          (overwrite ? '\\nMatching existing PS5 content may be overwritten.' : '\\nExisting PS5 content will not be overwritten.'))) return;
        uploadBtn.disabled = true;
        setStatus('Uploading ' + file.name + ' to the server...');
        var xhr = new XMLHttpRequest();
        xhr.open('POST', isExfat ? '/api/ps5/homebrew/upload-exfat' : '/api/ps5/homebrew/upload', true);
        xhr.responseType = 'text';
        xhr.setRequestHeader('Content-Type', 'application/octet-stream');
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.setRequestHeader('x-homebrew-filename', encodeURIComponent(file.name));
        xhr.setRequestHeader('x-homebrew-overwrite', overwrite ? 'true' : 'false');
        xhr.setRequestHeader('x-ps5-host', hostInput.value.trim());
        xhr.upload.onprogress = function (event) {
          if (event.lengthComputable && event.total > 0) {
            var pct = Math.round(event.loaded / event.total * 100);
            setStatus('Uploading ' + file.name + ' to server: ' + pct + '%');
          }
        };
        xhr.onerror = function () {
          uploadBtn.disabled = false;
          setStatus('Upload failed. Check reverse proxy limits and PKGsender logs.', 'error');
        };
        xhr.onload = function () {
          var data = {};
          try { data = xhr.responseText ? JSON.parse(xhr.responseText) : {}; }
          catch (error) { data = { message: xhr.responseText || 'Invalid server response' }; }
          if (xhr.status < 200 || xhr.status >= 300 || !data.ok) {
            uploadBtn.disabled = false;
            setStatus(data.message || data.error || ('Upload failed: HTTP ' + xhr.status), 'error');
            return;
          }
          if (!data.jobId) {
            uploadBtn.disabled = false;
            setStatus('Upload completed but no PS5 transfer job ID returned.', 'error');
            return;
          }
          setStatus(data.message || 'PS5 transfer queued.');
          var statusUrl = '/api/ps5/homebrew/upload/status?jobId=' + encodeURIComponent(data.jobId);
          var poll = function () {
            requestJson(statusUrl).then(function (job) {
              setStatus(job.message || job.state, job.state === 'error' ? 'error' : '');
              if (job.state === 'running') { setTimeout(poll, 2500); return; }
              uploadBtn.disabled = false;
              if (job.state === 'completed') {
                if (fileInput) fileInput.value = '';
                setStatus(job.message || 'Synced to PS5.', 'success');
                loadApps();
              }
            }).catch(function (error) {
              uploadBtn.disabled = false;
              setStatus('PS5 transfer status error: ' + error.message, 'error');
            });
          };
          poll();
        };
        xhr.send(file);
      }

      function deployApp(app) {
        var host = hostInput ? hostInput.value.trim() : '';
        var port = portInput ? portInput.value.trim() : '';
        var remoteRoot = remoteRootInput ? (remoteRootInput.value.trim() || '/data/homebrew') : '/data/homebrew';

        if (!host) {
          setStatus('Enter your PS5 IP first.', 'error');
          return;
        }

        setStatus('Deploying ' + app.name + ' with PS5Upload to ' + trimTrailingSlashes(remoteRoot) + '/' + app.name + '...');

        requestJson(appActionUrl(app, 'deploy'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            method: 'ps5upload',
            host: host,
            port: port,
            remoteRoot: remoteRoot,
            username: ftpUserInput ? ftpUserInput.value.trim() : '',
            password: ftpPassInput ? ftpPassInput.value : ''
          })
        }).then(function (data) {
          var message = data.message || 'Deploy finished.';
          message += NL + 'Remote path: ' + (data.remotePath || '');
          message += NL + 'Files: ' + (data.uploaded || 0) + '/' + (data.total || 0);
          if (data.jobId) message += NL + 'PS5Upload job: ' + data.jobId;
          setStatus(message, 'success');
        }).catch(function (error) {
          setStatus(error.message, 'error');
        });
      }

      function deleteRemoteApp(app) {
        var host = hostInput ? hostInput.value.trim() : '';
        var remoteRoot = remoteRootInput ? (remoteRootInput.value.trim() || '/data/homebrew') : '/data/homebrew';
        var remotePath = trimTrailingSlashes(remoteRoot) + '/' + app.name;

        if (!host) {
          setStatus('Enter your PS5 IP first.', 'error');
          return;
        }

        if (!confirm('Delete "' + remotePath + '" from the PS5? The local extracted copy in PKG Sender will stay.')) {
          return;
        }

        setStatus('Deleting ' + remotePath + ' from PS5 with PS5Upload...');

        requestJson(appActionUrl(app, 'delete-remote'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            host: host,
            remoteRoot: remoteRoot
          })
        }).then(function (data) {
          var message = data.message || 'Remote homebrew deleted from PS5.';
          if (data.opId) message += NL + 'PS5Upload op: ' + data.opId;
          setStatus(message, 'success');
        }).catch(function (error) {
          setStatus(error.message, 'error');
        });
      }

      function deleteApp(app) {
        if (!app.isDir && /\.exfat$/i.test(app.name)) {
          if (!confirm('Delete the LOCAL saved EXFAT ' + app.name + '? PS5 copy stays untouched.')) return;
          requestJson('/api/ps5/homebrew/exfat/' + encodeURIComponent(app.name), { method: 'DELETE' })
            .then(function (data) { setStatus(data.message, 'success'); loadApps(); })
            .catch(function (error) { setStatus(error.message, 'error'); });
          return;
        }
        if (!confirm('Delete extracted app "' + app.name + '" from PKG Sender local Docker storage only? This does not remove it from the PS5.')) {
          return;
        }

        setStatus('Deleting local extracted copy ' + app.name + '...');

        requestJson('/api/ps5/homebrew/apps/' + encodeURIComponent(app.name), {
          method: 'DELETE'
        }).then(function (data) {
          setStatus(data.message || 'Local homebrew app deleted.', 'success');
          return loadApps();
        }).catch(function (error) {
          setStatus(error.message, 'error');
        });
      }

      window.addEventListener('error', function (event) {
        var message = event && event.message ? event.message : 'Unknown browser script error';
        setStatus('Browser script error: ' + message, 'error');
      });

      if (fileInput) {
        fileInput.addEventListener('change', function () {
          var file = fileInput.files && fileInput.files[0];
          if (file) {
            setStatus('Selected ' + file.name + '. Click Upload to PS5 to continue.');
          }
        });
      }

      if (uploadBtn) {
        uploadBtn.addEventListener('click', function (event) {
          event.preventDefault();
          uploadHomebrew();
        });
      }

      if (syncAllBtn) {
        syncAllBtn.addEventListener('click', function (event) {
          event.preventDefault();
          syncAllHomebrewsFromPs5();
        });
      }

      if (refreshBtn) {
        refreshBtn.addEventListener('click', function (event) {
          event.preventDefault();
          loadApps();
        });
      }

      loadApps();
    }());
  </script>
</body>
</html>`;
}



function renderProsperoEdenPage() {
  const uploadLimit = prosperoEdenUploadLimit;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Nintendo Switch / ProsperoEden - PKG Sender</title>
  <link rel="stylesheet" href="/css/fontawesome.min.css">
  <link rel="stylesheet" href="/css/solid.min.css">
  <style>
    ${renderPs5StandaloneNavCss()}

    :root {
      --bg: #07111f;
      --panel: rgba(15, 23, 42, 0.86);
      --panel-2: rgba(30, 41, 59, 0.64);
      --border: rgba(255,255,255,0.14);
      --text: #eef3ff;
      --muted: #a9b8d4;
      --blue: #3b82f6;
      --green: #22c55e;
      --red: #ef4444;
      --yellow: #f59e0b;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      min-height: 100vh;
      font-family: Inter, Segoe UI, Roboto, Arial, sans-serif;
      color: var(--text);
      background:
        radial-gradient(circle at top left, rgba(239,68,68,.25), transparent 34rem),
        radial-gradient(circle at bottom right, rgba(59,130,246,.20), transparent 38rem),
        var(--bg);
    }

    .page { width: min(1360px, calc(100vw - 48px)); margin: 0 auto; padding: 18px 0 60px; }
    .hero, .panel { border: 1px solid var(--border); background: var(--panel); border-radius: 26px; box-shadow: 0 24px 80px rgba(0,0,0,.32); backdrop-filter: blur(18px); }
    .hero { padding: 28px; margin-bottom: 18px; }
    .eyebrow { margin: 0 0 8px; color: #93c5fd; text-transform: uppercase; letter-spacing: .12em; font-size: .78rem; font-weight: 1000; }
    h1, h2, h3, p { margin-top: 0; }
    h1 { margin-bottom: 10px; font-size: clamp(2rem, 5vw, 4rem); line-height: .95; letter-spacing: -.07em; }
    .muted { color: var(--muted); line-height: 1.55; }
    .grid { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.4fr); gap: 18px; align-items: start; }
    .panel { padding: 20px; min-width: 0; }
    .field { display: grid; gap: 7px; margin-bottom: 14px; }
    label { color: var(--muted); font-size: .85rem; font-weight: 800; }
    input[type="text"], input[type="file"], select { width: 100%; color: var(--text); background: rgba(2, 6, 23, .6); border: 1px solid var(--border); border-radius: 14px; padding: 12px 13px; outline: none; }
    .btn { appearance: none; border: 0; cursor: pointer; border-radius: 14px; padding: 11px 14px; color: #fff; background: linear-gradient(135deg, #2563eb, #0ea5e9); font-weight: 950; display: inline-flex; align-items: center; justify-content: center; gap: 8px; text-decoration: none; white-space: nowrap; }
    .btn.green { background: linear-gradient(135deg, #16a34a, #22c55e); }
    .btn.red { background: linear-gradient(135deg, #dc2626, #ef4444); }
    .btn.secondary { background: rgba(255,255,255,.10); border: 1px solid var(--border); }
    .btn:disabled { opacity: .55; cursor: not-allowed; }
    .status { min-height: 44px; margin-top: 14px; padding: 12px 14px; border-radius: 16px; border: 1px solid var(--border); background: rgba(255,255,255,.06); color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; }
    .status.success { color: #bbf7d0; border-color: rgba(34,197,94,.35); }
    .status.error { color: #fecaca; border-color: rgba(239,68,68,.40); }
    .help-box { padding: 14px; margin: 14px 0; color: #dbeafe; border: 1px solid rgba(125,211,252,.25); border-radius: 16px; background: rgba(14,165,233,.08); line-height: 1.55; }
    .target-grid { display: grid; gap: 10px; grid-template-columns: repeat(2, minmax(0, 1fr)); margin-bottom: 14px; }
    .target-card { display: grid; gap: 4px; padding: 12px; border: 1px solid var(--border); border-radius: 16px; background: var(--panel-2); cursor: pointer; }
    .target-card span { color: var(--text); font-weight: 950; }
    .target-card small { color: var(--muted); overflow-wrap: anywhere; }
    .upload-list, .remote-list { display: grid; gap: 10px; margin-top: 14px; }
    .upload-item, .remote-item { padding: 12px 14px; border: 1px solid var(--border); border-radius: 16px; background: var(--panel-2); color: var(--muted); overflow-wrap: anywhere; }
    .upload-item.success { color: #bbf7d0; }
    .upload-item.error { color: #fecaca; }
    .remote-item { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 10px; }
    .remote-item strong { color: var(--text); overflow-wrap: anywhere; }
    .remote-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
    .empty { padding: 22px; text-align: center; color: var(--muted); border: 1px dashed var(--border); border-radius: 18px; }
    .section-stack { display: grid; gap: 18px; }
    @media (max-width: 900px) { .grid, .target-grid { grid-template-columns: 1fr; } .remote-item { grid-template-columns: 1fr; } .remote-actions { justify-content: flex-start; } }
  </style>
</head>
<body>
  <main class="page">
    ${renderPs5NavBar('switch')}

    <section class="hero">
      <p class="eyebrow">ProsperoEden</p>
      <h1>Nintendo Switch manager</h1>
      <p class="muted">
        Upload your own dumped keys, firmware files, updates and mods to <strong>/data/prosperoeden</strong> through PS5Upload.
        You can also list and delete ROMs currently stored in <strong>${escapeHtml(switchGameRemoteRoot)}</strong>.
      </p>
    </section>

    <section class="grid">
      <article class="panel">
        <p class="eyebrow">Target</p>
        <h2>PS5Upload settings</h2>

        <div class="field">
          <label for="ps5Host">PS5 IP / host</label>
          <input id="ps5Host" type="text" value="${escapeHtml(currentPS5ipadr || '')}" placeholder="192.168.1.110">
        </div>

        <div class="help-box">
          PS5Upload must be running on the PS5. Files are transferred from this container to the selected folder on the PS5.
        </div>

        <p class="eyebrow">Folders</p>
        <div class="target-grid">
          <label class="target-card"><input type="radio" name="target" value="keys" checked><span>Keys</span><small>${escapeHtml(prosperoEdenFolders.keys)}</small></label>
          <label class="target-card"><input type="radio" name="target" value="firmware"><span>Firmware</span><small>${escapeHtml(prosperoEdenFolders.firmware)}</small></label>
          <label class="target-card"><input type="radio" name="target" value="updates"><span>Updates</span><small>${escapeHtml(prosperoEdenFolders.updates)}</small></label>
          <label class="target-card"><input type="radio" name="target" value="mods"><span>Mods</span><small>${escapeHtml(prosperoEdenFolders.mods)}</small></label>
        </div>
      </article>

      <div class="section-stack">
        <article class="panel">
          <p class="eyebrow">Upload</p>
          <h2>Add files to ProsperoEden</h2>

          <div class="field">
            <label for="prosperoFiles">Files</label>
            <input id="prosperoFiles" type="file" multiple>
          </div>

          <div class="field">
            <label for="prosperoFolder">Folder upload, useful for mods</label>
            <input id="prosperoFolder" type="file" webkitdirectory directory multiple>
          </div>

          <button class="btn green" id="uploadBtn" type="button">
            <i class="fa-solid fa-cloud-arrow-up"></i>
            Upload selected files
          </button>

          <p class="muted" style="margin-top:12px">
            Max per file: ${escapeHtml(uploadLimit)}. Keys should be <strong>prod.keys</strong> or <strong>title.keys</strong>.
          </p>

          <div class="status" id="statusBox">Ready.</div>
          <div class="upload-list" id="uploadList"></div>
        </article>

        <article class="panel">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <div>
              <p class="eyebrow">Remote ROMs</p>
              <h2 style="margin:0">ProsperoEden roms</h2>
              <p class="muted" style="margin:6px 0 0">${escapeHtml(switchGameRemoteRoot)}</p>
            </div>
            <button class="btn secondary" id="refreshRomsBtn" type="button">
              <i class="fa-solid fa-rotate"></i>
              Refresh roms
            </button>
          </div>

          <div class="remote-list" id="romList">
            <div class="empty">Loading rom list...</div>
          </div>
        </article>
      </div>
    </section>
  </main>

  <script>
    const statusBox = document.getElementById('statusBox');
    const uploadList = document.getElementById('uploadList');
    const uploadBtn = document.getElementById('uploadBtn');
    const filesInput = document.getElementById('prosperoFiles');
    const folderInput = document.getElementById('prosperoFolder');
    const hostInput = document.getElementById('ps5Host');
    const romList = document.getElementById('romList');
    const refreshRomsBtn = document.getElementById('refreshRomsBtn');

    function setStatus(message, type) {
      statusBox.className = 'status ' + (type || '');
      statusBox.textContent = message || '';
    }

    function escapeText(value) {
      return String(value || '').replace(/[&<>"']/g, function (char) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
      });
    }

    function requestJson(url, options) {
      options = options || {};
      options.headers = options.headers || {};
      options.headers.Accept = 'application/json';

      return fetch(url, options).then(function (response) {
        return response.text().then(function (text) {
          var data = {};
          try { data = text ? JSON.parse(text) : {}; }
          catch (error) { data = { message: text }; }
          if (!response.ok) throw new Error(data.message || data.error || response.statusText);
          return data;
        });
      });
    }

    function selectedTarget() {
      var input = document.querySelector('input[name="target"]:checked');
      return input ? input.value : 'keys';
    }

    function addUploadItem(file, message, type) {
      var item = document.createElement('div');
      item.className = 'upload-item ' + (type || '');
      item.innerHTML = '<strong>' + escapeText(file.name || file.webkitRelativePath || 'file') + '</strong><br>' + escapeText(message || '');
      uploadList.prepend(item);
    }

    function allSelectedFiles() {
      var files = [];
      Array.prototype.slice.call(filesInput.files || []).forEach(function (file) { files.push(file); });
      Array.prototype.slice.call(folderInput.files || []).forEach(function (file) { files.push(file); });
      return files;
    }

    function uploadOne(file, index, total) {
      var target = selectedTarget();
      var host = hostInput.value.trim();
      var relativePath = file.webkitRelativePath || file.name;
      var url = '/api/ps5/prosperoeden/upload?target=' + encodeURIComponent(target);
      if (host) url += '&host=' + encodeURIComponent(host);

      setStatus('Uploading ' + (index + 1) + '/' + total + ': ' + relativePath + '...');

      return file.arrayBuffer().then(function (buffer) {
        return requestJson(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'x-prospero-target': target,
            'x-prospero-filename': encodeURIComponent(file.name),
            'x-prospero-relative-path': encodeURIComponent(relativePath),
            'x-ps5-host': host
          },
          body: buffer
        });
      }).then(function (data) {
        addUploadItem(file, data.message || ('Uploaded to ' + (data.remotePath || target)), 'success');
        if (target === 'roms') loadRoms();
      }).catch(function (error) {
        addUploadItem(file, error.message, 'error');
        throw error;
      });
    }

    function uploadSelected() {
      var files = allSelectedFiles();

      if (!files.length) {
        setStatus('Choose files or a folder first.', 'error');
        return;
      }

      uploadBtn.disabled = true;
      uploadList.innerHTML = '';

      var chain = Promise.resolve();
      files.forEach(function (file, index) {
        chain = chain.then(function () { return uploadOne(file, index, files.length); });
      });

      chain.then(function () {
        setStatus('Uploaded ' + files.length + ' file(s).', 'success');
        filesInput.value = '';
        folderInput.value = '';
      }).catch(function (error) {
        setStatus(error.message || 'Upload failed.', 'error');
      }).finally(function () {
        uploadBtn.disabled = false;
      });
    }

    function loadRoms() {
      var host = hostInput.value.trim();
      var url = '/api/ps5/prosperoeden/roms';
      if (host) url += '?host=' + encodeURIComponent(host);

      romList.innerHTML = '<div class="empty">Loading rom list...</div>';

      return requestJson(url).then(function (data) {
        renderRoms(data.roms || []);
      }).catch(function (error) {
        romList.innerHTML = '<div class="empty">' + escapeText(error.message) + '</div>';
      });
    }

    function renderRoms(roms) {
      romList.innerHTML = '';

      if (!roms.length) {
        romList.innerHTML = '<div class="empty">No roms found in ProsperoEden roms folder.</div>';
        return;
      }

      roms.forEach(function (rom) {
        var item = document.createElement('div');
        item.className = 'remote-item';
        item.innerHTML =
          '<div>' +
            '<strong>' + escapeText(rom.name) + '</strong>' +
            '<div class="muted">' + escapeText(rom.sizeLabel || '') + ' · ' + escapeText(rom.path || '') + '</div>' +
          '</div>' +
          '<div class="remote-actions">' +
            '<button class="btn red" type="button" data-action="delete-rom"><i class="fa-solid fa-trash"></i> Delete</button>' +
          '</div>';

        item.querySelector('[data-action="delete-rom"]').addEventListener('click', function () {
          deleteRom(rom);
        });

        romList.appendChild(item);
      });
    }

    function deleteRom(rom) {
      var host = hostInput.value.trim();

      if (!confirm('Delete "' + rom.path + '" from ProsperoEden roms?')) return;

      setStatus('Deleting ' + rom.name + ' from ProsperoEden roms...');

      requestJson('/api/ps5/prosperoeden/roms/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: host, path: rom.path })
      }).then(function (data) {
        setStatus(data.message || 'Rom deleted.', 'success');
        return loadRoms();
      }).catch(function (error) {
        setStatus(error.message, 'error');
      });
    }

    uploadBtn.addEventListener('click', uploadSelected);
    refreshRomsBtn.addEventListener('click', loadRoms);
    loadRoms();
  </script>
</body>
</html>`;
}

function renderPs5sx2Page() {
  const uploadLimit = ps5sx2UploadLimit;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>PS5SX2 Manager - PKG Sender</title>
  <link rel="stylesheet" href="/css/fontawesome.min.css">
  <link rel="stylesheet" href="/css/solid.min.css">
  <style>
    ${renderPs5StandaloneNavCss()}

    :root {
      --bg: #07111f;
      --panel: rgba(15, 23, 42, 0.86);
      --panel-2: rgba(30, 41, 59, 0.64);
      --border: rgba(255,255,255,0.14);
      --text: #eef3ff;
      --muted: #a9b8d4;
      --blue: #3b82f6;
      --green: #22c55e;
      --red: #ef4444;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      min-height: 100vh;
      font-family: Inter, Segoe UI, Roboto, Arial, sans-serif;
      color: var(--text);
      background:
        radial-gradient(circle at top left, rgba(59,130,246,.30), transparent 34rem),
        radial-gradient(circle at bottom right, rgba(168,85,247,.18), transparent 38rem),
        var(--bg);
    }

    .page { width: min(1360px, calc(100vw - 48px)); margin: 0 auto; padding: 18px 0 60px; }
    .hero, .panel { border: 1px solid var(--border); background: var(--panel); border-radius: 26px; box-shadow: 0 24px 80px rgba(0,0,0,.32); backdrop-filter: blur(18px); }
    .hero { padding: 28px; margin-bottom: 18px; }
    .eyebrow { margin: 0 0 8px; color: #93c5fd; text-transform: uppercase; letter-spacing: .12em; font-size: .78rem; font-weight: 1000; }
    h1, h2, h3, p { margin-top: 0; }
    h1 { margin-bottom: 10px; font-size: clamp(2rem, 5vw, 4rem); line-height: .95; letter-spacing: -.07em; }
    .muted { color: var(--muted); line-height: 1.55; }
    .grid { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.4fr); gap: 18px; align-items: start; }
    .panel { padding: 20px; min-width: 0; }
    .field { display: grid; gap: 7px; margin-bottom: 14px; }
    label { color: var(--muted); font-size: .85rem; font-weight: 800; }
    input[type="text"], input[type="file"] { width: 100%; color: var(--text); background: rgba(2, 6, 23, .6); border: 1px solid var(--border); border-radius: 14px; padding: 12px 13px; outline: none; }
    .btn { appearance: none; border: 0; cursor: pointer; border-radius: 14px; padding: 11px 14px; color: #fff; background: linear-gradient(135deg, #2563eb, #0ea5e9); font-weight: 950; display: inline-flex; align-items: center; justify-content: center; gap: 8px; text-decoration: none; white-space: nowrap; }
    .btn.green { background: linear-gradient(135deg, #16a34a, #22c55e); }
    .btn.red { background: linear-gradient(135deg, #dc2626, #ef4444); }
    .btn.secondary { background: rgba(255,255,255,.10); border: 1px solid var(--border); }
    .btn:disabled { opacity: .55; cursor: not-allowed; }
    .status { min-height: 44px; margin-top: 14px; padding: 12px 14px; border-radius: 16px; border: 1px solid var(--border); background: rgba(255,255,255,.06); color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; }
    .status.success { color: #bbf7d0; border-color: rgba(34,197,94,.35); }
    .status.error { color: #fecaca; border-color: rgba(239,68,68,.40); }
    .help-box { padding: 14px; margin: 14px 0; color: #dbeafe; border: 1px solid rgba(125,211,252,.25); border-radius: 16px; background: rgba(14,165,233,.08); line-height: 1.55; }
    .upload-list, .remote-list { display: grid; gap: 10px; margin-top: 14px; }
    .upload-item, .remote-item { padding: 12px; border: 1px solid var(--border); background: var(--panel-2); border-radius: 14px; color: var(--muted); overflow-wrap: anywhere; }
    .upload-item.success { border-color: rgba(34,197,94,.35); color: #bbf7d0; }
    .upload-item.error { border-color: rgba(239,68,68,.40); color: #fecaca; }
    .remote-item { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 10px; }
    .remote-item strong { color: var(--text); overflow-wrap: anywhere; }
    .remote-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
    .empty { padding: 22px; text-align: center; color: var(--muted); border: 1px dashed var(--border); border-radius: 18px; }
    .section-stack { display: grid; gap: 18px; }

    @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } .remote-item { grid-template-columns: 1fr; } .remote-actions { justify-content: flex-start; } }
  </style>
</head>
<body>
  <main class="page">
    ${renderPs5NavBar('ps5sx2')}

    <section class="hero">
      <p class="eyebrow">PS5SX2 / PCSX2</p>
      <h1>PS5SX2 manager</h1>
      <p class="muted">
        Upload your own legally dumped PS2 BIOS files to <strong>${escapeHtml(pcsx2BiosRemoteDir)}</strong>,
        and manage PS2 games stored in <strong>${escapeHtml(ps2GameRemoteRoot)}</strong> on the PS5.
      </p>
    </section>

    <section class="grid">
      <article class="panel">
        <p class="eyebrow">Target</p>
        <h2>Deploy settings</h2>

        <div class="field">
          <label for="ps5Host">PS5 IP / host</label>
          <input id="ps5Host" type="text" value="${escapeHtml(currentPS5ipadr || '')}" placeholder="192.168.1.110">
        </div>

        <div class="field">
          <label>Remote BIOS folder</label>
          <input type="text" value="${escapeHtml(pcsx2BiosRemoteDir)}" readonly>
        </div>

        <div class="field">
          <label>Remote games folder</label>
          <input type="text" value="${escapeHtml(ps2GameRemoteRoot)}" readonly>
        </div>

        <div class="help-box">
          PS5Upload must be running on the PS5. Use this page to upload BIOS files and delete PS2 games from the PS5SX2 games folder.
        </div>

        <p class="muted">
          Accepted BIOS/support extensions: <strong>${escapeHtml(pcsx2BiosExtensions.join(', '))}</strong>. Extensionless support files are also allowed.
        </p>
      </article>

      <div class="section-stack">
        <article class="panel">
          <p class="eyebrow">Upload</p>
          <h2>Add BIOS files</h2>

          <div class="field">
            <label for="biosFiles">BIOS files</label>
            <input id="biosFiles" type="file" multiple>
          </div>

          <div class="field">
            <label for="biosFolder">Folder upload, optional</label>
            <input id="biosFolder" type="file" webkitdirectory directory multiple>
          </div>

          <button class="btn green" id="uploadBtn" type="button">
            <i class="fa-solid fa-cloud-arrow-up"></i>
            Upload BIOS files
          </button>

          <p class="muted" style="margin-top:12px">
            Max per file: ${escapeHtml(uploadLimit)}.
          </p>

          <div class="status" id="statusBox">Ready.</div>
          <div class="upload-list" id="uploadList"></div>
        </article>

        <article class="panel">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <div>
              <p class="eyebrow">Remote games</p>
              <h2 style="margin:0">PCSX2 games</h2>
              <p class="muted" style="margin:6px 0 0">${escapeHtml(ps2GameRemoteRoot)}</p>
            </div>
            <button class="btn secondary" id="refreshGamesBtn" type="button">
              <i class="fa-solid fa-rotate"></i>
              Refresh games
            </button>
          </div>

          <div class="remote-list" id="gameList">
            <div class="empty">Loading game list...</div>
          </div>
        </article>
      </div>
    </section>
  </main>

  <script>
    const statusBox = document.getElementById('statusBox');
    const uploadList = document.getElementById('uploadList');
    const uploadBtn = document.getElementById('uploadBtn');
    const filesInput = document.getElementById('biosFiles');
    const folderInput = document.getElementById('biosFolder');
    const hostInput = document.getElementById('ps5Host');
    const gameList = document.getElementById('gameList');
    const refreshGamesBtn = document.getElementById('refreshGamesBtn');

    function setStatus(message, type) {
      statusBox.className = 'status ' + (type || '');
      statusBox.textContent = message || '';
    }

    function escapeText(value) {
      return String(value || '').replace(/[&<>"']/g, function (char) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
      });
    }

    function requestJson(url, options) {
      options = options || {};
      options.headers = options.headers || {};
      options.headers.Accept = 'application/json';

      return fetch(url, options).then(function (response) {
        return response.text().then(function (text) {
          var data = {};
          try { data = text ? JSON.parse(text) : {}; }
          catch (error) { data = { message: text }; }
          if (!response.ok) throw new Error(data.message || data.error || response.statusText);
          return data;
        });
      });
    }

    function addUploadItem(file, message, type) {
      var item = document.createElement('div');
      item.className = 'upload-item ' + (type || '');
      item.innerHTML = '<strong>' + escapeText(file.webkitRelativePath || file.name || 'file') + '</strong><br>' + escapeText(message || '');
      uploadList.prepend(item);
    }

    function allSelectedFiles() {
      var files = [];
      Array.prototype.slice.call(filesInput.files || []).forEach(function (file) { files.push(file); });
      Array.prototype.slice.call(folderInput.files || []).forEach(function (file) { files.push(file); });
      return files;
    }

    function uploadOne(file, index, total) {
      var host = hostInput.value.trim();
      var relativePath = file.webkitRelativePath || file.name;
      var url = '/api/ps5/ps5sx2/bios/upload';
      if (host) url += '?host=' + encodeURIComponent(host);

      setStatus('Uploading ' + (index + 1) + '/' + total + ': ' + relativePath + '...');

      return file.arrayBuffer().then(function (buffer) {
        return requestJson(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'x-ps5sx2-filename': encodeURIComponent(file.name),
            'x-ps5sx2-relative-path': encodeURIComponent(relativePath),
            'x-ps5-host': host
          },
          body: buffer
        });
      }).then(function (data) {
        addUploadItem(file, data.message || ('Uploaded to ' + (data.remotePath || 'BIOS folder')), 'success');
      }).catch(function (error) {
        addUploadItem(file, error.message, 'error');
        throw error;
      });
    }

    function uploadSelected() {
      var files = allSelectedFiles();

      if (!files.length) {
        setStatus('Choose BIOS files or a folder first.', 'error');
        return;
      }

      uploadBtn.disabled = true;
      uploadList.innerHTML = '';

      var chain = Promise.resolve();
      files.forEach(function (file, index) {
        chain = chain.then(function () { return uploadOne(file, index, files.length); });
      });

      chain.then(function () {
        setStatus('Uploaded ' + files.length + ' BIOS file(s).', 'success');
        filesInput.value = '';
        folderInput.value = '';
      }).catch(function (error) {
        setStatus(error.message || 'Upload failed.', 'error');
      }).finally(function () {
        uploadBtn.disabled = false;
      });
    }

    function loadGames() {
      var host = hostInput.value.trim();
      var url = '/api/ps5/ps5sx2/games';
      if (host) url += '?host=' + encodeURIComponent(host);

      gameList.innerHTML = '<div class="empty">Loading game list...</div>';

      return requestJson(url).then(function (data) {
        renderGames(data.games || []);
      }).catch(function (error) {
        gameList.innerHTML = '<div class="empty">' + escapeText(error.message) + '</div>';
      });
    }

    function renderGames(games) {
      gameList.innerHTML = '';

      if (!games.length) {
        gameList.innerHTML = '<div class="empty">No PS2 games found in PCSX2 games folder.</div>';
        return;
      }

      games.forEach(function (game) {
        var item = document.createElement('div');
        item.className = 'remote-item';
        item.innerHTML =
          '<div>' +
            '<strong>' + escapeText(game.name) + '</strong>' +
            '<div class="muted">' + escapeText(game.sizeLabel || '') + ' · ' + escapeText(game.path || '') + '</div>' +
          '</div>' +
          '<div class="remote-actions">' +
            '<button class="btn red" type="button" data-action="delete-game"><i class="fa-solid fa-trash"></i> Delete</button>' +
          '</div>';

        item.querySelector('[data-action="delete-game"]').addEventListener('click', function () {
          deleteGame(game);
        });

        gameList.appendChild(item);
      });
    }

    function deleteGame(game) {
      var host = hostInput.value.trim();

      if (!confirm('Delete "' + game.path + '" from PCSX2 games?')) return;

      setStatus('Deleting ' + game.name + ' from PCSX2 games...');

      requestJson('/api/ps5/ps5sx2/games/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: host, path: game.path })
      }).then(function (data) {
        setStatus(data.message || 'Game deleted.', 'success');
        return loadGames();
      }).catch(function (error) {
        setStatus(error.message, 'error');
      });
    }

    uploadBtn.addEventListener('click', uploadSelected);
    refreshGamesBtn.addEventListener('click', loadGames);
    loadGames();
  </script>
</body>
</html>`;
}


function renderPs5LinksPage() {
  const escapedHost = escapeHtml(currentPS5ipadr || '');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>PS5 Links - PKG Sender</title>
  <link rel="stylesheet" href="/css/fontawesome.min.css">
  <link rel="stylesheet" href="/css/solid.min.css">
  <style>
    ${renderPs5StandaloneNavCss()}

    :root {
      --bg: #07111f;
      --panel: rgba(15, 23, 42, 0.86);
      --panel-2: rgba(30, 41, 59, 0.64);
      --border: rgba(255,255,255,0.14);
      --text: #eef3ff;
      --muted: #a9b8d4;
    }

    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; font-family: Inter, Segoe UI, Roboto, Arial, sans-serif; color: var(--text); background: radial-gradient(circle at top left, rgba(59,130,246,.32), transparent 34rem), radial-gradient(circle at bottom right, rgba(34,197,94,.18), transparent 38rem), var(--bg); }
    .page { width: min(1220px, calc(100vw - 48px)); margin: 0 auto; padding: 18px 0 60px; }
    .hero, .panel { border: 1px solid var(--border); background: var(--panel); border-radius: 26px; box-shadow: 0 24px 80px rgba(0,0,0,.32); backdrop-filter: blur(18px); }
    .hero { padding: 28px; margin-bottom: 18px; }
    .eyebrow { margin: 0 0 8px; color: #93c5fd; text-transform: uppercase; letter-spacing: .12em; font-size: .78rem; font-weight: 1000; }
    h1, h2, h3, p { margin-top: 0; }
    h1 { margin-bottom: 10px; font-size: clamp(2rem, 5vw, 4rem); line-height: .95; letter-spacing: -.07em; }
    .muted { color: var(--muted); line-height: 1.55; }
    .panel { padding: 22px; }
    .field { display: grid; gap: 7px; margin-bottom: 18px; }
    label { color: var(--muted); font-size: .85rem; font-weight: 800; }
    input[type="text"] { width: 100%; color: var(--text); background: rgba(2, 6, 23, .6); border: 1px solid var(--border); border-radius: 14px; padding: 12px 13px; outline: none; }
    .links-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; margin-top: 18px; }
    .link-card { display: grid; gap: 10px; min-height: 190px; padding: 18px; color: var(--text); text-decoration: none; border: 1px solid var(--border); border-radius: 22px; background: var(--panel-2); transition: transform .18s ease, border-color .18s ease, background .18s ease; }
    .link-card:hover { transform: translateY(-3px); border-color: rgba(125,211,252,.42); background: rgba(30,41,59,.86); color: var(--text); }
    .link-icon { width: 46px; height: 46px; display: grid; place-items: center; border-radius: 16px; background: rgba(59,130,246,.22); color: #bfdbfe; font-size: 1.25rem; }
    .link-card strong { font-size: 1.15rem; }
    .link-card small { color: var(--muted); overflow-wrap: anywhere; line-height: 1.45; }
    .status { min-height: 44px; margin-top: 14px; padding: 12px 14px; border-radius: 16px; border: 1px solid var(--border); background: rgba(255,255,255,.06); color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; }
    @media (max-width: 900px) { .links-grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <main class="page">
    ${renderPs5NavBar('links')}

    <section class="hero">
      <p class="eyebrow">PS5</p>
      <h1>PS5 links</h1>
      <p class="muted">Open web interfaces running directly on the PS5. The links update when you change the PS5 IP / host.</p>
    </section>

    <section class="panel">
      <div class="field">
        <label for="ps5Host">PS5 IP / host</label>
        <input id="ps5Host" type="text" value="${escapedHost}" placeholder="192.168.1.110">
      </div>

      <div class="links-grid">
        <a class="link-card" id="pldmgrLink" href="#" target="_blank" rel="noopener"><span class="link-icon"><i class="fa-solid fa-list-check"></i></span><strong>PLDMGR</strong><small>Payload Manager web UI on port 8084.</small></a>
        <a class="link-card" id="retroarchLink" href="#" target="_blank" rel="noopener"><span class="link-icon"><i class="fa-solid fa-gamepad"></i></span><strong>RetroArch WebUI</strong><small>RetroArch remote/web interface on port 6769.</small></a>
        <a class="link-card" id="ps5FileWebuiLink" href="#" target="_blank" rel="noopener"><span class="link-icon"><i class="fa-solid fa-folder-open"></i></span><strong>PS5 File WebUI</strong><small>PS5 file web UI manager on port 8888.</small></a>
        <a class="link-card" href="/ps5upload"><span class="link-icon"><i class="fa-solid fa-upload"></i></span><strong>PS5Upload</strong><small>Integrated PS5Upload web UI through PKG Sender.</small></a>
      </div>

      <div class="status" id="statusBox">Enter PS5 IP and open a link.</div>
    </section>
  </main>

  <script>
    (function () {
      'use strict';

      var hostInput = document.getElementById('ps5Host');
      var statusBox = document.getElementById('statusBox');
      var pldmgrLink = document.getElementById('pldmgrLink');
      var retroarchLink = document.getElementById('retroarchLink');
      var ps5FileWebuiLink = document.getElementById('ps5FileWebuiLink');

      function cleanHost(value) {
        var host = String(value || '').trim();
        var protocolIndex = host.indexOf('://');

        if (protocolIndex >= 0) {
          host = host.slice(protocolIndex + 3);
        }

        var slashIndex = host.indexOf('/');

        if (slashIndex >= 0) {
          host = host.slice(0, slashIndex);
        }

        var colonIndex = host.lastIndexOf(':');

        if (colonIndex > 0) {
          host = host.slice(0, colonIndex);
        }

        return host.trim();
      }

      function setLink(anchor, host, port) {
        if (!anchor) return;

        if (!host) {
          anchor.href = '#';
          anchor.title = 'Enter your PS5 IP first';
          return;
        }

        anchor.href = 'http://' + host + ':' + port + '/';
        anchor.title = anchor.href;
      }

      function updateLinks() {
        var host = cleanHost(hostInput ? hostInput.value : '');

        setLink(pldmgrLink, host, 8084);
        setLink(retroarchLink, host, 6769);
        setLink(ps5FileWebuiLink, host, 8888);

        if (statusBox) {
          statusBox.textContent = host ? ('Links are using PS5 host: ' + host) : 'Enter PS5 IP and open a link.';
        }
      }

      if (hostInput) {
        hostInput.addEventListener('input', updateLinks);
        hostInput.addEventListener('change', updateLinks);
      }

      updateLinks();
    }());
  </script>
</body>
</html>`;
}



function renderRetroManagerPage() {
  const escapedRoot = escapeHtml(retroRemoteRoot);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Retro Manager - PKG Sender</title>
  <link rel="stylesheet" href="/css/fontawesome.min.css">
  <link rel="stylesheet" href="/css/solid.min.css">
  <style>
    ${renderPs5StandaloneNavCss()}

    :root {
      --bg: #07111f;
      --panel: rgba(15, 23, 42, 0.86);
      --panel-2: rgba(30, 41, 59, 0.64);
      --border: rgba(255,255,255,0.14);
      --text: #eef3ff;
      --muted: #a9b8d4;
      --green: #22c55e;
      --red: #ef4444;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      min-height: 100vh;
      font-family: Inter, Segoe UI, Roboto, Arial, sans-serif;
      color: var(--text);
      background:
        radial-gradient(circle at top left, rgba(139,92,246,.30), transparent 34rem),
        radial-gradient(circle at bottom right, rgba(6,182,212,.18), transparent 38rem),
        var(--bg);
    }

    .page { width: min(1360px, calc(100vw - 48px)); margin: 0 auto; padding: 18px 0 60px; }
    .hero, .panel { border: 1px solid var(--border); background: var(--panel); border-radius: 26px; box-shadow: 0 24px 80px rgba(0,0,0,.32); backdrop-filter: blur(18px); }
    .hero { padding: 28px; margin-bottom: 18px; }
    .eyebrow { margin: 0 0 8px; color: #93c5fd; text-transform: uppercase; letter-spacing: .12em; font-size: .78rem; font-weight: 1000; }
    h1, h2, h3, p { margin-top: 0; }
    h1 { margin-bottom: 10px; font-size: clamp(2rem, 5vw, 4rem); line-height: .95; letter-spacing: -.07em; }
    .muted { color: var(--muted); line-height: 1.55; }
    .panel { padding: 20px; min-width: 0; }
    .field { display: grid; gap: 7px; margin-bottom: 14px; }
    label { color: var(--muted); font-size: .85rem; font-weight: 800; }
    input[type="text"] { width: 100%; color: var(--text); background: rgba(2, 6, 23, .6); border: 1px solid var(--border); border-radius: 14px; padding: 12px 13px; outline: none; }
    .btn { appearance: none; border: 0; cursor: pointer; border-radius: 14px; padding: 11px 14px; color: #fff; background: linear-gradient(135deg, #2563eb, #0ea5e9); font-weight: 950; display: inline-flex; align-items: center; justify-content: center; gap: 8px; text-decoration: none; white-space: nowrap; }
    .btn.red { background: linear-gradient(135deg, #dc2626, #ef4444); }
    .btn.secondary { background: rgba(255,255,255,.10); border: 1px solid var(--border); }
    .status { min-height: 44px; margin-top: 14px; padding: 12px 14px; border-radius: 16px; border: 1px solid var(--border); background: rgba(255,255,255,.06); color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; }
    .status.success { color: #bbf7d0; border-color: rgba(34,197,94,.35); }
    .status.error { color: #fecaca; border-color: rgba(239,68,68,.40); }
    .remote-list { display: grid; gap: 10px; margin-top: 14px; }
    .remote-item { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 12px; border: 1px solid var(--border); background: var(--panel-2); border-radius: 14px; color: var(--muted); overflow-wrap: anywhere; }
    .remote-item strong { color: var(--text); overflow-wrap: anywhere; }
    .system-pill { display: inline-flex; width: fit-content; padding: 5px 9px; margin-bottom: 6px; border-radius: 999px; color: #fff; background: linear-gradient(135deg, #8b5cf6, #06b6d4); font-weight: 950; font-size: .74rem; }
    .remote-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
    .empty { padding: 22px; text-align: center; color: var(--muted); border: 1px dashed var(--border); border-radius: 18px; }
    @media (max-width: 900px) { .remote-item { grid-template-columns: 1fr; } .remote-actions { justify-content: flex-start; } }
  </style>
</head>
<body>
  <main class="page">
    ${renderPs5NavBar('retro')}

    <section class="hero">
      <p class="eyebrow">RetroArch / ES-DE</p>
      <h1>Retro manager</h1>
      <p class="muted">
        View and delete installed Retro / PS1 games from <strong>${escapedRoot}</strong>.
        PS2 games stay under the PS5SX2 manager and upload to <strong>/data/PCSX2/games</strong>.
      </p>
    </section>

    <section class="panel">
      <div class="field">
        <label for="ps5Host">PS5 IP / host</label>
        <input id="ps5Host" type="text" value="${escapeHtml(currentPS5ipadr || '')}" placeholder="192.168.1.110">
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div>
          <p class="eyebrow">Remote games</p>
          <h2 style="margin:0">Retro / PS1 games</h2>
          <p class="muted" style="margin:6px 0 0">${escapedRoot}</p>
        </div>
        <button class="btn secondary" id="refreshGamesBtn" type="button">
          <i class="fa-solid fa-rotate"></i>
          Refresh games
        </button>
      </div>

      <div class="status" id="statusBox">Ready.</div>
      <div class="remote-list" id="gameList">
        <div class="empty">Loading retro game list...</div>
      </div>
    </section>
  </main>

  <script>
    const statusBox = document.getElementById('statusBox');
    const hostInput = document.getElementById('ps5Host');
    const gameList = document.getElementById('gameList');
    const refreshGamesBtn = document.getElementById('refreshGamesBtn');

    function setStatus(message, type) {
      statusBox.className = 'status ' + (type || '');
      statusBox.textContent = message || '';
    }

    function escapeText(value) {
      return String(value || '').replace(/[&<>"']/g, function (char) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
      });
    }

    function requestJson(url, options) {
      options = options || {};
      options.headers = options.headers || {};
      options.headers.Accept = 'application/json';

      return fetch(url, options).then(function (response) {
        return response.text().then(function (text) {
          var data = {};
          try { data = text ? JSON.parse(text) : {}; }
          catch (error) { data = { message: text }; }
          if (!response.ok) throw new Error(data.message || data.error || response.statusText);
          return data;
        });
      });
    }

    function loadGames() {
      var host = hostInput.value.trim();
      var url = '/api/ps5/retro/games';
      if (host) url += '?host=' + encodeURIComponent(host);

      gameList.innerHTML = '<div class="empty">Loading retro game list...</div>';
      setStatus('Loading retro game list...');

      return requestJson(url).then(function (data) {
        renderGames(data.games || []);
        setStatus('Loaded ' + ((data.games || []).length) + ' retro game file(s).', 'success');
      }).catch(function (error) {
        gameList.innerHTML = '<div class="empty">' + escapeText(error.message) + '</div>';
        setStatus(error.message, 'error');
      });
    }

    function renderGames(games) {
      gameList.innerHTML = '';

      if (!games.length) {
        gameList.innerHTML = '<div class="empty">No retro games found.</div>';
        return;
      }

      games.forEach(function (game) {
        var item = document.createElement('div');
        item.className = 'remote-item';
        item.innerHTML =
          '<div>' +
            '<span class="system-pill">' + escapeText(game.system || 'ROMs') + '</span>' +
            '<strong>' + escapeText(game.name) + '</strong>' +
            '<div class="muted">' + escapeText(game.sizeLabel || '') + ' · ' + escapeText(game.path || '') + '</div>' +
          '</div>' +
          '<div class="remote-actions">' +
            '<button class="btn red" type="button" data-action="delete-game"><i class="fa-solid fa-trash"></i> Delete</button>' +
          '</div>';

        item.querySelector('[data-action="delete-game"]').addEventListener('click', function () {
          deleteGame(game);
        });

        gameList.appendChild(item);
      });
    }

    function deleteGame(game) {
      var host = hostInput.value.trim();

      if (!confirm('Delete "' + game.path + '" from Retro ROMs?')) return;

      setStatus('Deleting ' + game.name + ' from Retro ROMs...');

      requestJson('/api/ps5/retro/games/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: host, path: game.path })
      }).then(function (data) {
        setStatus(data.message || 'Retro game deleted.', 'success');
        return loadGames();
      }).catch(function (error) {
        setStatus(error.message, 'error');
      });
    }

    refreshGamesBtn.addEventListener('click', loadGames);
    loadGames();
  </script>
</body>
</html>`;
}


function renderPs5PayloadPage() {
  const payloadLimit = process.env.PS5_PAYLOAD_LIMIT || '200mb';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>PS5 Payload Manager</title>
  <link rel="stylesheet" href="/css/fontawesome.min.css">
  <link rel="stylesheet" href="/css/solid.min.css">
  <style>
    ${renderPs5StandaloneNavCss()}

    :root {
      --bg: #07111f;
      --panel: rgba(15, 23, 42, 0.86);
      --panel-2: rgba(30, 41, 59, 0.64);
      --border: rgba(255,255,255,0.14);
      --text: #eef3ff;
      --muted: #a9b8d4;
      --blue: #3b82f6;
      --green: #22c55e;
      --red: #ef4444;
      --yellow: #f59e0b;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      min-height: 100vh;
      font-family: Inter, Segoe UI, Roboto, Arial, sans-serif;
      color: var(--text);
      background:
        radial-gradient(circle at top left, rgba(59,130,246,.32), transparent 34rem),
        radial-gradient(circle at bottom right, rgba(34,197,94,.18), transparent 38rem),
        var(--bg);
    }

    .page {
      width: min(1360px, calc(100vw - 48px));
      margin: 0 auto;
      padding: 18px 0 60px;
    }

    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
      margin-bottom: 18px;
    }

    .back {
      color: var(--text);
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 14px;
      border: 1px solid var(--border);
      background: rgba(255,255,255,.06);
      border-radius: 999px;
      font-weight: 800;
    }

    .hero,
    .panel {
      border: 1px solid var(--border);
      background: var(--panel);
      border-radius: 26px;
      box-shadow: 0 24px 80px rgba(0,0,0,.32);
      backdrop-filter: blur(18px);
    }

    .hero {
      padding: 28px;
      margin-bottom: 18px;
    }

    .eyebrow {
      margin: 0 0 8px;
      color: #93c5fd;
      text-transform: uppercase;
      letter-spacing: .12em;
      font-size: .78rem;
      font-weight: 1000;
    }

    h1, h2, h3, p { margin-top: 0; }

    h1 {
      margin-bottom: 10px;
      font-size: clamp(2rem, 5vw, 4rem);
      line-height: .95;
      letter-spacing: -.07em;
    }

    .muted {
      color: var(--muted);
      line-height: 1.55;
    }

    .grid {
      display: grid;
      grid-template-columns: minmax(0, .95fr) minmax(0, 1.45fr);
      gap: 18px;
    }

    .panel {
      padding: 20px;
      min-width: 0;
    }

    .field {
      display: grid;
      gap: 7px;
      margin-bottom: 14px;
    }

    label {
      color: var(--muted);
      font-size: .85rem;
      font-weight: 800;
    }

    input[type="text"],
    input[type="number"],
    input[type="file"] {
      width: 100%;
      color: var(--text);
      background: rgba(2, 6, 23, .6);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 12px 13px;
      outline: none;
    }

    .btn {
      appearance: none;
      border: 0;
      cursor: pointer;
      border-radius: 14px;
      padding: 11px 14px;
      color: #fff;
      background: linear-gradient(135deg, #2563eb, #0ea5e9);
      font-weight: 950;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      text-decoration: none;
      white-space: nowrap;
    }

    .btn.secondary { background: rgba(255,255,255,.10); border: 1px solid var(--border); }
    .btn.green { background: linear-gradient(135deg, #16a34a, #22c55e); }
    .btn.red { background: linear-gradient(135deg, #dc2626, #ef4444); }
    .btn:disabled { opacity: .55; cursor: not-allowed; }

    .payload-list {
      display: grid;
      gap: 12px;
    }

    .payload-item {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 12px;
      align-items: center;
      padding: 14px;
      border: 1px solid var(--border);
      background: var(--panel-2);
      border-radius: 18px;
    }

    .payload-name {
      display: grid;
      gap: 4px;
      min-width: 0;
    }

    .payload-name strong {
      overflow-wrap: anywhere;
    }

    .payload-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }

    .status {
      min-height: 44px;
      margin-top: 14px;
      padding: 12px 14px;
      border-radius: 16px;
      border: 1px solid var(--border);
      background: rgba(255,255,255,.06);
      color: var(--muted);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    .status.success { color: #bbf7d0; border-color: rgba(34,197,94,.35); }
    .status.error { color: #fecaca; border-color: rgba(239,68,68,.40); }

    .empty {
      padding: 22px;
      text-align: center;
      color: var(--muted);
      border: 1px dashed var(--border);
      border-radius: 18px;
    }

    .checkrow {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 12px;
      margin: 10px 0 14px;
      border: 1px solid var(--border);
      border-radius: 16px;
      background: rgba(255,255,255,.05);
      color: var(--muted);
      line-height: 1.45;
    }

    .checkrow input {
      width: 18px;
      height: 18px;
      margin-top: 2px;
    }

    .help-box {
      padding: 14px;
      margin: 14px 0;
      color: #dbeafe;
      border: 1px solid rgba(125, 211, 252, 0.25);
      border-radius: 16px;
      background: rgba(14, 165, 233, 0.08);
      line-height: 1.55;
    }

    @media (max-width: 880px) {
      .grid { grid-template-columns: 1fr; }
      .payload-item { grid-template-columns: 1fr; }
      .payload-actions { justify-content: flex-start; }
    }
  </style>
</head>
<body>
  <main class="page">
${renderPs5NavBar('payloads')}

    <section class="hero">
      <p class="eyebrow">PS5</p>
      <h1>Payload / ELF manager</h1>
      <p class="muted">
        Upload, list, delete, download, and send PS5 payload files.
        New uploads can also be copied into <strong>Payload Manager</strong> on port <strong>${ps5PayloadManagerPort}</strong>,
        so they appear at <strong>http://${escapeHtml(currentPS5ipadr || 'PS5-IP')}:${ps5PayloadManagerPort}/</strong>.
      </p>
    </section>

    <section class="grid">
      <article class="panel">
        <p class="eyebrow">Target</p>
        <h2>Send settings</h2>

        <div class="field">
          <label for="ps5Host">PS5 IP / host</label>
          <input id="ps5Host" type="text" value="${escapeHtml(currentPS5ipadr || '')}" placeholder="192.168.1.110">
        </div>

        <div class="field">
          <label for="ps5Port">ELF loader port</label>
          <input id="ps5Port" type="number" value="${ps5ElfPort}" min="1" max="65535">
        </div>

        <p class="muted">
          Max upload size: ${escapeHtml(payloadLimit)}.
          The payload is sent as raw bytes over TCP to the configured host and port.
        </p>

        <div class="help-box">
          To send payloads from this page, the PS5 must already have <strong>elfldr / ELF loader</strong>
          running and listening on port <strong>9021</strong>. If you are using your current ps5upload setup,
          load/enable elfldr first, then use this page to send extra <strong>.elf</strong>, <strong>.bin</strong>,
          or <strong>.payload</strong> files.
        </div>

        <div class="help-box">
          <strong>Payload Manager integration:</strong> sending to port 9021 executes the payload in memory only.
          To make the payload show in <strong>http://${escapeHtml(currentPS5ipadr || 'PS5-IP')}:${ps5PayloadManagerPort}/</strong>,
          this page can also copy it to <strong>${escapeHtml(ps5PayloadManagerRemoteDir)}/&lt;payload&gt;/</strong>
          using PS5Upload filesystem access.
        </div>

        <label class="checkrow" for="syncPayloadManager">
          <input id="syncPayloadManager" type="checkbox" ${ps5PayloadManagerAutoSync ? 'checked' : ''}>
          <span>
            Sync new uploads to Payload Manager ${ps5PayloadManagerPort} automatically.
            You can also sync any saved payload with the <strong>Sync to PS5</strong> button.
          </span>
        </label>

        <div class="help-box">
          <strong>Reverse sync:</strong> copy newer payload files from
          <strong>${escapeHtml(ps5PayloadManagerRemoteDir)}</strong> on the PS5 back into this server's payload folder.
        </div>

        <label class="checkrow" for="overwriteFromPs5">
          <input id="overwriteFromPs5" type="checkbox">
          <span>
            Overwrite local server payloads if the same filename already exists.
            Leave unchecked to only import missing files.
          </span>
        </label>

        <button class="btn secondary" id="syncFromPs5Btn" type="button">
          <i class="fa-solid fa-download"></i>
          Sync from PS5 to server
        </button>

        <hr style="border:0;border-top:1px solid rgba(255,255,255,.12);margin:18px 0">

        <p class="eyebrow">Upload</p>
        <h2>Add payload</h2>

        <div class="field">
          <label for="payloadFile">Payload file</label>
          <input id="payloadFile" type="file" accept=".elf,.bin,.payload">
        </div>

        <button class="btn green" id="uploadBtn" type="button">
          <i class="fa-solid fa-upload"></i>
          Upload payload
        </button>

        <div class="status" id="statusBox">Ready.</div>
      </article>

      <article class="panel">
        <div class="topbar" style="margin-bottom:12px">
          <div>
            <p class="eyebrow">Library</p>
            <h2 style="margin:0">Saved payloads</h2>
          </div>
          <button class="btn secondary" id="refreshBtn" type="button">
            <i class="fa-solid fa-rotate"></i>
            Refresh
          </button>
        </div>

        <div class="payload-list" id="payloadList"></div>
        <hr style="border:0;border-top:1px solid rgba(255,255,255,.12);margin:24px 0 18px">
        <div class="topbar" style="margin-bottom:10px">
          <div>
            <p class="eyebrow">Version tracking</p>
            <h2 style="margin:0">Payload updates</h2>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn secondary" id="checkPayloadUpdatesBtn" type="button"><i class="fa-solid fa-magnifying-glass"></i> Check for newer versions</button>
            <button class="btn green" id="updateAllPayloadsBtn" type="button" disabled><i class="fa-solid fa-cloud-arrow-down"></i> Update all verified</button>
          </div>
        </div>
        <p class="muted">Checks GitHub releases for each saved payload. Add the correct GitHub project for files not recognized. Only confirmed newer versions are included in Update all. Updates are downloaded, verified, synced to the PS5, and old local versions are removed only after successful synchronization. Repository-managed payloads are never deleted.</p>
        <div class="status" id="payloadUpdateStatus">Not checked yet.</div>
        <div id="payloadEngineVersion" class="muted" style="margin:12px 0"></div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">
          <button class="btn secondary" id="updatePs5EngineBtn" type="button"><i class="fa-solid fa-rotate"></i> Update PS5Upload Engine</button>
          <span class="muted" id="ps5EngineUpdateStatus" style="font-size:.85rem">Checking updater...</span>
        </div>
        <div class="payload-list" id="payloadUpdateList"></div>
      </article>
    </section>
  </main>

  <script>
    const listEl = document.getElementById('payloadList');
    const statusBox = document.getElementById('statusBox');
    const uploadBtn = document.getElementById('uploadBtn');
    const refreshBtn = document.getElementById('refreshBtn');
    const fileInput = document.getElementById('payloadFile');
    const hostInput = document.getElementById('ps5Host');
    const portInput = document.getElementById('ps5Port');
    const syncPayloadManagerInput = document.getElementById('syncPayloadManager');
    const syncFromPs5Btn = document.getElementById('syncFromPs5Btn');
    const overwriteFromPs5Input = document.getElementById('overwriteFromPs5');
    const pldmgrLink = document.getElementById('pldmgrLink');
    const retroarchLink = document.getElementById('retroarchLink');
    const ps5FileWebuiLink = document.getElementById('ps5FileWebuiLink');


    // Payload update checker: downloads and syncs verified files; never executes them.
    const checkPayloadUpdatesBtn = document.getElementById('checkPayloadUpdatesBtn');
    const updateAllPayloadsBtn = document.getElementById('updateAllPayloadsBtn');
    const payloadUpdateStatus = document.getElementById('payloadUpdateStatus');
    const payloadUpdateList = document.getElementById('payloadUpdateList');
    const payloadEngineVersion = document.getElementById('payloadEngineVersion');
    const updatePs5EngineBtn = document.getElementById('updatePs5EngineBtn');
    const ps5EngineUpdateStatus = document.getElementById('ps5EngineUpdateStatus');
    var engineUpdateBusy = false;

    function refreshEngineUpdaterStatus() {
      return requestJson('/api/ps5/engine-update/status').then(function (data) {
        var state = data.state || 'idle';
        ps5EngineUpdateStatus.textContent = data.message || state;
        updatePs5EngineBtn.disabled = !data.configured || engineUpdateBusy || state === 'queued' || state === 'building' || state === 'restarting' || state === 'checking';
        return data;
      }).catch(function (error) {
        ps5EngineUpdateStatus.textContent = 'Updater status unavailable: ' + error.message;
      });
    }

    updatePs5EngineBtn.addEventListener('click', function () {
      if (!confirm('Update the bundled PS5Upload engine using the latest official GitHub release? PKGsender and active PS5 transfers will be temporarily interrupted. The current Docker image will be saved for rollback.')) return;
      engineUpdateBusy = true;
      updatePs5EngineBtn.disabled = true;
      ps5EngineUpdateStatus.textContent = 'Submitting update request...';
      requestJson('/api/ps5/engine-update/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      }).then(function (result) {
        ps5EngineUpdateStatus.textContent = result.message || 'Update queued';
      }).catch(function (error) {
        ps5EngineUpdateStatus.textContent = error.message;
      }).finally(function () {
        engineUpdateBusy = false;
        refreshEngineUpdaterStatus();
      });
    });
    refreshEngineUpdaterStatus();
    setInterval(refreshEngineUpdaterStatus, 7000);

    var checkedPayloadVersions = [];

    function setUpdateStatus(message, bad) {
      payloadUpdateStatus.textContent = message;
      payloadUpdateStatus.className = 'status' + (bad ? ' error' : '');
    }

    function renderPayloadUpdateRows(data) {
      checkedPayloadVersions = data.payloads || [];
      payloadUpdateList.innerHTML = '';
      var confirmed = checkedPayloadVersions.filter(function (row) { return row.status === 'update-available'; }).length;
      updateAllPayloadsBtn.disabled = confirmed === 0;
      var countMissing = checkedPayloadVersions.filter(function (row) { return row.status === 'source-needed'; }).length;
      setUpdateStatus(checkedPayloadVersions.length + ' files checked; ' + confirmed + ' confirmed updates; ' + countMissing + ' need a GitHub source.', false);
      var engine = data.engine || {};
      payloadEngineVersion.innerHTML = '<strong>PS5Upload engine:</strong> ' + escapeText(engine.installed || 'Unknown') +
        ' · <strong>Latest app release:</strong> ' + escapeText(engine.latest || 'Unknown') +
        ' · <a href="https://github.com/phantomptr/ps5upload/releases/latest" target="_blank" rel="noopener" style="color:#93c5fd">Releases</a>' +
        '<div style="font-size:.85rem">Updating the Docker engine and console helper is separate from payload-file updates.</div>';
      if (!checkedPayloadVersions.length) {
        payloadUpdateList.innerHTML = '<div class="empty">No saved payloads to check.</div>';
      }
      checkedPayloadVersions.forEach(function (row) {
        var item = document.createElement('div');
        item.className = 'payload-item';
        var status = row.status.replace(/-/g, ' ');
        var detail = row.message || '';
        item.innerHTML = '<div class="payload-name"><strong>' + escapeText(row.name) + '</strong>' +
          '<small class="muted">' + escapeText(status) + ' · Installed: ' + escapeText(row.current) +
          ' · Latest: ' + escapeText(row.latest || 'Unknown') + '</small>' +
          '<small class="muted">' + escapeText(row.repo || 'No source configured') +
          (row.asset ? ' · ' + escapeText(row.asset) : '') + (detail ? ' · ' + escapeText(detail) : '') + '</small>' +
          '</div><div class="payload-actions"><button class="btn secondary" type="button" data-action="source">Set source</button>' +
          (row.releaseUrl ? '<a class="btn secondary" target="_blank" rel="noopener" href="' + escapeText(row.releaseUrl) + '">Release</a>' : '') +
          ((row.status === 'update-available' || row.status === 'version-unknown') && row.asset ?
            '<button class="btn green" data-action="update" type="button">' + (row.status === 'update-available' ? 'Update' : 'Review and update') + '</button>' : '') +
          '</div>';
        if (row.status === 'asset-ambiguous' && row.candidates && row.candidates.length > 1) {
          var actions = item.querySelector('.payload-actions');
          var select = document.createElement('select');
          select.style.cssText = 'max-width:250px;padding:8px;border-radius:8px;background:#1f2937;color:white';
          row.candidates.forEach(function (candidate) {
            var option = document.createElement('option');
            option.value = candidate.name;
            option.textContent = candidate.name;
            select.appendChild(option);
          });
          var chooseBtn = document.createElement('button');
          chooseBtn.className = 'btn green';
          chooseBtn.textContent = 'Update selected';
          chooseBtn.addEventListener('click', function () {
            var selected = select.value;
            if (!confirm('Update ' + row.name + ' using ' + selected + ' and sync to PS5?')) return;
            updatePayloadFromGitHub(row, true, selected, true).catch(function () {});
          });
          actions.appendChild(select);
          actions.appendChild(chooseBtn);
        }
        item.querySelector('[data-action="source"]').addEventListener('click', function () {
          var repo = prompt('Trusted GitHub repository for ' + row.name + ' (owner/repo). Clear to remove mapping.', row.repo || '');
          if (repo === null) return;
          var hint = repo.trim() ? prompt('Asset filename prefix (optional, e.g. BackPork or kstuff):', row.assetHint || '') : '';
          if (hint === null) return;
          requestJson('/api/ps5/payload-updates/source', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename: row.name, repo: repo.trim(), assetHint: hint || '' })
          }).then(checkPayloadUpdates).catch(function (error) { setUpdateStatus(error.message, true); });
        });
        var updateBtn = item.querySelector('[data-action="update"]');
        if (updateBtn) updateBtn.addEventListener('click', function () { updatePayloadFromGitHub(row); });
        payloadUpdateList.appendChild(item);
      });
    }

    function checkPayloadUpdates() {
      checkPayloadUpdatesBtn.disabled = true;
      updateAllPayloadsBtn.disabled = true;
      setUpdateStatus('Checking local payloads and GitHub releases...', false);
      return requestJson('/api/ps5/payload-updates/check').then(function (data) {
        renderPayloadUpdateRows(data);
        return data;
      }).catch(function (error) {
        setUpdateStatus(error.message, true);
        throw error;
      }).finally(function () { checkPayloadUpdatesBtn.disabled = false; });
    }

    function updatePayloadFromGitHub(row, skipConfirm, assetName, forceSelected) {
      if (row.status !== 'update-available' && row.status !== 'version-unknown' && !(row.status === 'asset-ambiguous' && assetName)) {
        return Promise.reject(new Error('No matching release for this payload.'));
      }
      if (!skipConfirm && !confirm('Download ' + (row.asset || 'the selected payload') + ' from ' + row.repo +
          ' and sync the updated ELF to PS5? The old local version will be backed up and removed only after successful sync.')) return Promise.resolve(null);
      setUpdateStatus('Downloading ' + row.name + ' from ' + row.repo + '...', false);
      return requestJson('/api/ps5/payload-updates/apply', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: row.name, force: forceSelected === true || row.status === 'version-unknown', assetName: assetName || row.asset || '', host: getCleanPs5Host() })
      }).then(function (result) {
        setUpdateStatus(result.message || 'Payload updated on the server.', false);
        return loadPayloads().then(function () { return result; });
      }).catch(function (error) {
        setUpdateStatus(error.message, true);
        throw error;
      });
    }

    function updateAllVerifiedPayloads() {
      var updates = checkedPayloadVersions.filter(function (row) { return row.status === 'update-available'; });
      if (!updates.length) return;
      if (!confirm('Update ' + updates.length + ' verified payloads and sync each one to PS5? Original files will be backed up.')) return;
      updateAllPayloadsBtn.disabled = true;
      var done = 0;
      var failed = [];
      return updates.reduce(function (chain, row) {
        return chain.then(function () {
          setUpdateStatus('Updating ' + (done + 1) + '/' + updates.length + ': ' + row.name, false);
          return updatePayloadFromGitHub(row, true).then(function () { done++; }).catch(function (error) {
            failed.push(row.name + ': ' + error.message);
          });
        });
      }, Promise.resolve()).then(function () {
        return checkPayloadUpdates().then(function () {
          setUpdateStatus('Updated ' + done + ' of ' + updates.length + ' payloads.' +
            (failed.length ? ' Failed: ' + failed.join('; ') : '') + ' Successful updates were synced to PS5.', failed.length > 0);
        });
      });
    }

    checkPayloadUpdatesBtn.addEventListener('click', function () {
      checkPayloadUpdates().catch(function () {});
    });
    updateAllPayloadsBtn.addEventListener('click', function () {
      updateAllVerifiedPayloads().catch(function (error) { setUpdateStatus(error.message, true); });
    });

    function getCleanPs5Host() {
      var host = hostInput && hostInput.value ? hostInput.value.trim() : '';

      if (!host) {
        return '';
      }

      var cleanHost = host;
      var protocolIndex = cleanHost.indexOf('://');
      if (protocolIndex >= 0) {
        cleanHost = cleanHost.slice(protocolIndex + 3);
      }

      var slashIndex = cleanHost.indexOf('/');
      if (slashIndex >= 0) {
        cleanHost = cleanHost.slice(0, slashIndex);
      }

      var colonIndex = cleanHost.lastIndexOf(':');
      if (colonIndex > 0) {
        cleanHost = cleanHost.slice(0, colonIndex);
      }

      return cleanHost;
    }

    function updatePs5WebUiLinks() {
      var cleanHost = getCleanPs5Host();

      if (!cleanHost) {
        if (pldmgrLink) {
          pldmgrLink.href = '#';
          pldmgrLink.title = 'Enter your PS5 IP first';
        }

        if (retroarchLink) {
          retroarchLink.href = '#';
          retroarchLink.title = 'Enter your PS5 IP first';
        }

        if (ps5FileWebuiLink) {
          ps5FileWebuiLink.href = '#';
          ps5FileWebuiLink.title = 'Enter your PS5 IP first';
        }

        return;
      }

      if (pldmgrLink) {
        pldmgrLink.href = 'http://' + cleanHost + ':${ps5PayloadManagerPort}/';
        pldmgrLink.title = pldmgrLink.href;
      }

      if (retroarchLink) {
        retroarchLink.href = 'http://' + cleanHost + ':6769/';
        retroarchLink.title = retroarchLink.href;
      }

      if (ps5FileWebuiLink) {
        ps5FileWebuiLink.href = 'http://' + cleanHost + ':8888/';
        ps5FileWebuiLink.title = ps5FileWebuiLink.href;
      }
    }

    function setStatus(message, type) {
      statusBox.className = 'status ' + (type || '');
      statusBox.textContent = message || '';
    }

    function escapeText(value) {
      return String(value || '').replace(/[&<>"']/g, function (char) {
        return {
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;'
        }[char];
      });
    }

    function requestJson(url, options) {
      options = options || {};
      options.headers = options.headers || {};
      options.headers.Accept = 'application/json';

      return fetch(url, options).then(function (response) {
        return response.text().then(function (text) {
          var data = {};
          try { data = text ? JSON.parse(text) : {}; }
          catch (error) { data = { message: text }; }

          if (!response.ok) {
            throw new Error(data.message || data.error || response.statusText);
          }

          return data;
        });
      });
    }

    function payloadActionUrl(payload, action) {
      return '/api/ps5/payloads/' + encodeURIComponent(payload.name) + '/' + action;
    }

    function renderPayloads(payloads) {
      listEl.innerHTML = '';

      if (!payloads.length) {
        listEl.innerHTML = '<div class="empty">No payload files uploaded yet.</div>';
        return;
      }

      payloads.forEach(function (payload) {
        var item = document.createElement('div');
        item.className = 'payload-item';

        item.innerHTML =
          '<div class="payload-name">' +
            '<strong>' + escapeText(payload.name) + '</strong>' +
            '<small class="muted">' + escapeText(payload.sizeLabel) + ' · Modified ' + escapeText(new Date(payload.modifiedAt).toLocaleString()) + '</small>' +
          '</div>' +
          '<div class="payload-actions">' +
            '<a class="btn secondary" href="' + escapeText(payload.downloadUrl) + '" download><i class="fa-solid fa-download"></i> Download</a>' +
            '<button class="btn green" type="button" data-action="send"><i class="fa-solid fa-paper-plane"></i> Send</button>' +
            '<button class="btn secondary" type="button" data-action="sync"><i class="fa-solid fa-list-check"></i> Sync to PS5</button>' +
            '<button class="btn red" type="button" data-action="delete"><i class="fa-solid fa-trash"></i> Delete</button>' +
          '</div>';

        item.querySelector('[data-action="send"]').addEventListener('click', function () {
          sendPayload(payload);
        });

        item.querySelector('[data-action="sync"]').addEventListener('click', function () {
          syncPayloadToManager(payload);
        });

        item.querySelector('[data-action="delete"]').addEventListener('click', function () {
          deletePayload(payload);
        });

        listEl.appendChild(item);
      });
    }

    function loadPayloads() {
      setStatus('Loading payload list...');
      return requestJson('/api/ps5/payloads')
        .then(function (data) {
          renderPayloads(data.payloads || []);
          setStatus('Ready.');
        })
        .catch(function (error) {
          setStatus(error.message, 'error');
        });
    }

    function syncPayloadToManager(payload) {
      var host = hostInput.value.trim();

      if (!host) {
        setStatus('Enter your PS5 IP first.', 'error');
        return Promise.reject(new Error('Missing PS5 IP'));
      }

      setStatus('Syncing ' + payload.name + ' to Payload Manager on ' + host + ':${ps5PayloadManagerPort}...');

      return requestJson(payloadActionUrl(payload, 'sync-manager'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: host })
      }).then(function (data) {
        setStatus((data.message || 'Synced to Payload Manager.') + '\\nRemote path: ' + (data.remotePath || '') + '\\nOpen: ' + (data.managerUrl || ''), 'success');
        return data;
      }).catch(function (error) {
        setStatus(error.message, 'error');
        throw error;
      });
    }

    function syncPayloadsFromPs5() {
      var host = hostInput.value.trim();

      if (!host) {
        setStatus('Enter your PS5 IP first.', 'error');
        return;
      }

      if (syncFromPs5Btn) {
        syncFromPs5Btn.disabled = true;
      }

      var overwrite = overwriteFromPs5Input && overwriteFromPs5Input.checked;
      setStatus('Syncing payloads from PS5 Payload Manager to this server...');

      requestJson('/api/ps5/payloads/import-remote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: host, overwrite: overwrite })
      }).then(function (data) {
        var lines = [];

        if (Array.isArray(data.results)) {
          data.results.forEach(function (item) {
            var label = item.payload || item.remotePath || 'payload';
            var status = item.ok ? (item.skipped ? 'SKIPPED' : 'IMPORTED') : 'ERROR';
            lines.push(status + ': ' + label + (item.error ? ' - ' + item.error : ''));
          });
        }

        setStatus((data.message || 'Sync finished.') + (lines.length ? '\\n' + lines.join('\\n') : ''), data.failedCount ? 'error' : 'success');
        return loadPayloads();
      }).catch(function (error) {
        setStatus(error.message, 'error');
      }).finally(function () {
        if (syncFromPs5Btn) {
          syncFromPs5Btn.disabled = false;
        }
      });
    }

    function uploadPayload() {
      var file = fileInput.files && fileInput.files[0];

      if (!file) {
        setStatus('Choose a .elf, .bin, or .payload file first.', 'error');
        return;
      }

      uploadBtn.disabled = true;
      setStatus('Uploading ' + file.name + '...');

      file.arrayBuffer()
        .then(function (buffer) {
          return requestJson('/api/ps5/payloads/upload', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/octet-stream',
              'x-payload-filename': encodeURIComponent(file.name)
            },
            body: buffer
          });
        })
        .then(function (data) {
          setStatus(data.message || 'Payload uploaded.', 'success');
          fileInput.value = '';

          if (syncPayloadManagerInput && syncPayloadManagerInput.checked && data.payload) {
            return syncPayloadToManager(data.payload).then(function () {
              return loadPayloads();
            }).catch(function () {
              return loadPayloads();
            });
          }

          return loadPayloads();
        })
        .catch(function (error) {
          setStatus(error.message, 'error');
        })
        .finally(function () {
          uploadBtn.disabled = false;
        });
    }

    function sendPayload(payload) {
      var host = hostInput.value.trim();
      var port = portInput.value.trim();

      setStatus('Sending ' + payload.name + ' to ' + host + ':' + port + '...');

      requestJson(payloadActionUrl(payload, 'send'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: host, port: port })
      }).then(function (data) {
        setStatus((data.message || 'Payload sent.') + '\\nBytes: ' + (data.bytes || 0), 'success');
      }).catch(function (error) {
        setStatus(error.message, 'error');
      });
    }

    function deletePayload(payload) {
      if (!confirm('Delete payload "' + payload.name + '"?')) return;

      setStatus('Deleting ' + payload.name + '...');

      requestJson('/api/ps5/payloads/' + encodeURIComponent(payload.name), {
        method: 'DELETE'
      }).then(function (data) {
        setStatus(data.message || 'Payload deleted.', 'success');
        return loadPayloads();
      }).catch(function (error) {
        setStatus(error.message, 'error');
      });
    }

    uploadBtn.addEventListener('click', uploadPayload);
    refreshBtn.addEventListener('click', loadPayloads);
    if (syncFromPs5Btn) {
      syncFromPs5Btn.addEventListener('click', syncPayloadsFromPs5);
    }
    if (hostInput) {
      hostInput.addEventListener('input', updatePs5WebUiLinks);
      hostInput.addEventListener('change', updatePs5WebUiLinks);
    }
    updatePs5WebUiLinks();
    loadPayloads();
  </script>
</body>
</html>`;
}


function renderConsoleSelectPage() {
  const ps5RelapseAvailable = fs.existsSync(ps5RelapseDir);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>PKG Sender</title>
  <link rel="stylesheet" href="/css/fontawesome.min.css">
  <link rel="stylesheet" href="/css/solid.min.css">
  <style>
    :root {
      --bg: #07111f;
      --panel: rgba(15, 23, 42, 0.86);
      --border: rgba(255,255,255,0.14);
      --text: #eef3ff;
      --muted: #a9b8d4;
      --blue: #3b82f6;
      --cyan: #06b6d4;
      --green: #22c55e;
      --shadow: 0 30px 100px rgba(0,0,0,.45);
    }

    * { box-sizing: border-box; }

    body {
      min-height: 100vh;
      margin: 0;
      color: var(--text);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background:
        radial-gradient(circle at 16% 12%, rgba(59,130,246,.28), transparent 34rem),
        radial-gradient(circle at 84% 16%, rgba(34,197,94,.18), transparent 32rem),
        linear-gradient(135deg, #050914, var(--bg));
    }

    main {
      min-height: 100vh;
      width: min(1180px, calc(100% - 32px));
      margin: 0 auto;
      display: grid;
      place-items: center;
      padding: 32px 0;
    }

    .landing-wrap {
      width: 100%;
    }

    .landing-hero {
      margin-bottom: 22px;
      text-align: center;
    }

    .eyebrow {
      margin: 0 0 12px;
      color: #7dd3fc;
      font-size: .78rem;
      font-weight: 950;
      letter-spacing: .18em;
      text-transform: uppercase;
    }

    h1 {
      margin: 0 0 14px;
      font-size: clamp(3.4rem, 9vw, 7.6rem);
      line-height: .9;
      letter-spacing: -.07em;
      text-shadow: 0 16px 58px rgba(0,0,0,.48);
    }

    .landing-hero p {
      max-width: 760px;
      margin: 0 auto;
      color: var(--muted);
      font-size: clamp(1rem, 1.7vw, 1.25rem);
      line-height: 1.6;
    }

    .console-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 22px;
      margin-top: 32px;
    }

    .console-button {
      position: relative;
      min-height: 330px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
      padding: 28px;
      color: var(--text);
      text-decoration: none;
      border: 1px solid var(--border);
      border-radius: 30px;
      background: var(--panel);
      box-shadow: var(--shadow);
      transition: transform .18s ease, border-color .18s ease, background .18s ease;
      isolation: isolate;
    }

    .console-button::before {
      content: "";
      position: absolute;
      inset: -40%;
      z-index: -1;
      opacity: .72;
      background:
        radial-gradient(circle at 20% 22%, rgba(59,130,246,.42), transparent 35%),
        radial-gradient(circle at 80% 78%, rgba(14,165,233,.28), transparent 36%);
      transition: transform .25s ease, opacity .18s ease;
    }

    .console-button.ps5::before {
      background:
        radial-gradient(circle at 20% 22%, rgba(34,197,94,.34), transparent 35%),
        radial-gradient(circle at 80% 78%, rgba(6,182,212,.28), transparent 36%);
    }

    .console-button:hover {
      transform: translateY(-5px);
      border-color: rgba(125,211,252,.42);
      background: rgba(15, 23, 42, .94);
    }

    .console-button:hover::before {
      opacity: 1;
      transform: scale(1.05);
    }

    .console-logo {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: min(100%, 380px);
      min-height: 130px;
      color: #fff;
      font-size: clamp(5rem, 14vw, 8.6rem);
      font-weight: 1000;
      letter-spacing: -.12em;
      line-height: .85;
      text-shadow: 0 18px 58px rgba(0,0,0,.54);
    }

    .console-logo span {
      letter-spacing: -.04em;
    }

    .console-title {
      margin-top: 20px;
    }

    .console-title h2 {
      margin: 0 0 10px;
      font-size: clamp(1.8rem, 4vw, 2.8rem);
      line-height: 1;
    }

    .console-title p {
      margin: 0;
      color: var(--muted);
      font-size: 1rem;
      line-height: 1.55;
    }

    .console-meta {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      margin-top: 20px;
    }

    .pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      color: #e0f2fe;
      background: rgba(255,255,255,.08);
      border: 1px solid rgba(255,255,255,.14);
      border-radius: 999px;
      font-size: .86rem;
      font-weight: 850;
    }

    .landing-footer {
      margin-top: 20px;
      display: flex;
      justify-content: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .small-link {
      color: #bae6fd;
      text-decoration: none;
      font-weight: 800;
    }

    .small-link:hover { text-decoration: underline; }

    @media (max-width: 820px) {
      .console-grid {
        grid-template-columns: 1fr;
      }

      .console-button {
        min-height: 260px;
      }
    }
  </style>
</head>
<body>
  <main>
    <section class="landing-wrap">
      <div class="landing-hero">
        <p class="eyebrow">PKG Sender</p>
        <h1>Choose console</h1>
        <p>Select the console you want to manage. PS4 shows only PS4Games. PS5 shows PS4Games plus PS5Games and sends install URLs through etaHEN Direct PKG Installer.</p>
      </div>

      <div class="console-grid">
        <a class="console-button ps4" href="/ps4" aria-label="Open PS4 package library">
          <div>
            <div class="console-logo">PS<span>4</span></div>
            <div class="console-title">
              <h2>PS4 library</h2>
              <p>Browse your packages and send install requests to your PS4.</p>
            </div>
          </div>
          <div class="console-meta">
            <span class="pill"><i class="fa-solid fa-cloud-arrow-down"></i> Port 12800</span>
            <span class="pill">Package installer</span>
          </div>
        </a>

        <a class="console-button ps5" href="/ps5" aria-label="Open PS5 package library">
          <div>
            <div class="console-logo">PS<span>5</span></div>
            <div class="console-title">
              <h2>PS5 library</h2>
              <p>Browse PS4-compatible packages and native PS5 packages, then send install URLs with etaHEN DPI.</p>
            </div>
          </div>
          <div class="console-meta">
            <span class="pill"><i class="fa-solid fa-bolt"></i> Relapse ${ps5RelapseAvailable ? 'ready' : 'missing'}</span>
            <span class="pill">DPI ${ps5DpiPort}</span>
          </div>
        </a>
      </div>

      <div class="landing-footer">
        <a class="small-link" href="/ps5/tools">PS5 Relapse tools</a>
        <span style="color:rgba(255,255,255,.24)">•</span>
        <a class="small-link" href="/ps5/relapse/">Open Relapse host</a>
        <span style="color:rgba(255,255,255,.24)">•</span>
        <a class="small-link" href="/ps5/payloads">PS5 Payload / ELF manager</a>
        <span style="color:rgba(255,255,255,.24)">•</span>
        <a class="small-link" href="/ps5/links">PS5 links</a>
        <span style="color:rgba(255,255,255,.24)">•</span>
        <a class="small-link" href="/ps5/homebrew">PS5 Homebrew apps</a>
      </div>
    </section>
  </main>
</body>
</html>`;
}


function renderPs5SupportPage() {
  const escapedHost = escapeHtml(currentPS5ipadr || '');
  const relapseAvailable = fs.existsSync(ps5RelapseDir);
  const etaHenWebUrl = currentPS5ipadr ? `http://${escapeHtml(currentPS5ipadr)}:${ps5DpiWebPort}` : '#';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>PS5 Tools - PKG Sender</title>
  <link rel="stylesheet" href="/css/fontawesome.min.css">
  <link rel="stylesheet" href="/css/solid.min.css">
  <style>
    ${renderPs5StandaloneNavCss()}

    :root {
      --bg: #07111f;
      --panel: rgba(15, 23, 42, 0.86);
      --panel-2: rgba(30, 41, 59, 0.64);
      --border: rgba(255,255,255,0.14);
      --text: #eef3ff;
      --muted: #a9b8d4;
      --blue: #3b82f6;
      --green: #22c55e;
      --red: #ef4444;
      --yellow: #f59e0b;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      min-height: 100vh;
      font-family: Inter, Segoe UI, Roboto, Arial, sans-serif;
      color: var(--text);
      background:
        radial-gradient(circle at top left, rgba(59,130,246,.32), transparent 34rem),
        radial-gradient(circle at bottom right, rgba(34,197,94,.18), transparent 38rem),
        var(--bg);
    }

    .page {
      width: min(1360px, calc(100vw - 48px));
      margin: 0 auto;
      padding: 18px 0 60px;
    }

    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
      margin-bottom: 18px;
    }

    .nav-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .back,
    .nav-pill {
      color: var(--text);
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 42px;
      padding: 10px 14px;
      border: 1px solid var(--border);
      background: rgba(255,255,255,.06);
      border-radius: 999px;
      font-weight: 900;
      white-space: nowrap;
    }

    .nav-pill.active {
      background: linear-gradient(135deg, #2563eb, #0ea5e9);
      border-color: rgba(125, 211, 252, .5);
    }

    .hero,
    .panel {
      border: 1px solid var(--border);
      background: var(--panel);
      border-radius: 26px;
      box-shadow: 0 24px 80px rgba(0,0,0,.32);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
    }

    .hero {
      padding: 28px;
      margin-bottom: 18px;
    }

    .eyebrow {
      margin: 0 0 8px;
      color: #93c5fd;
      text-transform: uppercase;
      letter-spacing: .12em;
      font-size: .78rem;
      font-weight: 1000;
    }

    h1, h2, h3, p { margin-top: 0; }

    h1 {
      margin-bottom: 10px;
      font-size: clamp(2rem, 5vw, 4rem);
      line-height: .95;
      letter-spacing: -.07em;
    }

    h2 { margin-bottom: 14px; }

    .muted,
    p {
      color: var(--muted);
      line-height: 1.55;
    }

    .tools-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 18px;
      align-items: stretch;
    }

    .panel {
      padding: 20px;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .panel.equal-panel { min-height: 100%; }

    .field {
      display: grid;
      gap: 7px;
      margin-bottom: 10px;
    }

    label,
    .label {
      color: var(--muted);
      font-size: .85rem;
      font-weight: 850;
    }

    input[type="text"],
    input[type="number"],
    input[type="file"],
    input:not([type]) {
      width: 100%;
      min-height: 46px;
      color: var(--text);
      background: rgba(2, 6, 23, .6);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 12px 13px;
      outline: none;
    }

    input:focus {
      border-color: rgba(125, 211, 252, .75);
      box-shadow: 0 0 0 4px rgba(59, 130, 246, .16);
    }

    .btn,
    button,
    a.button {
      appearance: none;
      border: 0;
      cursor: pointer;
      border-radius: 14px;
      min-height: 44px;
      padding: 11px 14px;
      color: #fff;
      background: linear-gradient(135deg, #2563eb, #0ea5e9);
      font-weight: 950;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      text-decoration: none;
      white-space: nowrap;
    }

    .btn.secondary,
    button.secondary,
    a.secondary {
      background: rgba(255,255,255,.10);
      border: 1px solid var(--border);
    }

    .btn.green,
    button.green {
      background: linear-gradient(135deg, #16a34a, #22c55e);
    }

    .btn:disabled,
    button:disabled {
      opacity: .55;
      cursor: not-allowed;
    }

    .button-row {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      align-items: center;
      margin-top: auto;
    }

    .status {
      min-height: 44px;
      margin-top: 2px;
      padding: 12px 14px;
      border-radius: 16px;
      border: 1px solid var(--border);
      background: rgba(255,255,255,.06);
      color: #7dd3fc;
      font-weight: 800;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    .status.empty {
      color: var(--muted);
      font-weight: 700;
    }

    code {
      color: #93c5fd;
      overflow-wrap: anywhere;
    }

    .path-box {
      padding: 12px 14px;
      border-radius: 16px;
      background: rgba(2, 6, 23, .55);
      border: 1px solid var(--border);
      color: var(--muted);
      overflow-wrap: anywhere;
    }

    @media (max-width: 900px) {
      .tools-grid { grid-template-columns: 1fr; }
      .topbar { align-items: stretch; flex-direction: column; }
      .nav-actions { align-items: stretch; }
      .back, .nav-pill, .button-row .btn, .button-row button, .button-row a.button { width: 100%; }
    }
  </style>
</head>
<body>
  <main class="page">
${renderPs5NavBar('tools')}

    <section class="hero">
      <p class="eyebrow">PS5</p>
      <h1>Relapse / etaHEN tools</h1>
      <p class="muted">
        Host the Relapse page locally, save the PS5 target IP, send a one-off ELF/BIN payload,
        and send direct PKG URLs to etaHEN Direct PKG Installer.
      </p>
    </section>

    <section class="tools-grid">
      <article class="panel equal-panel">
        <p class="eyebrow">Target</p>
        <h2>PS5 connection</h2>

        <div class="field">
          <label for="ps5Host">PS5 IP / host</label>
          <input id="ps5Host" value="${escapedHost}" placeholder="192.168.1.110">
        </div>

        <div class="button-row">
          <button id="saveHost" type="button"><i class="fa-solid fa-floppy-disk"></i> Save PS5 IP</button>
          <a id="etaHenWeb" class="button secondary" href="${etaHenWebUrl}" target="_blank" rel="noopener">
            <i class="fa-solid fa-up-right-from-square"></i> Open etaHEN WebUI
          </a>
        </div>

        <div id="hostStatus" class="status empty">Ready.</div>
      </article>

      <article class="panel equal-panel">
        <p class="eyebrow">Relapse</p>
        <h2>Local Relapse host</h2>
        <p class="muted">Open this on the PS5 browser when you need to run the exploit / loader page.</p>
        <div class="path-box">
          Relapse folder:<br>
          <code>${escapeHtml(ps5RelapseDir)}</code><br>
          ${relapseAvailable ? '✅ found' : '⚠️ not found yet'}
        </div>
        <div class="button-row">
          <a class="button" href="/ps5/relapse/" target="_blank" rel="noopener">
            <i class="fa-solid fa-globe"></i> Open Relapse host
          </a>
        </div>
      </article>

      <article class="panel equal-panel">
        <p class="eyebrow">Payload</p>
        <h2>Send one-off ELF/BIN</h2>
        <p class="muted">Run Relapse on the PS5 first. After the ELF loader is listening, send a payload to port ${ps5ElfPort}.</p>

        <div class="field">
          <label for="elfFile">ELF/BIN payload</label>
          <input id="elfFile" type="file" accept=".elf,.bin,application/octet-stream">
        </div>

        <div class="button-row">
          <button id="sendElf" class="green" type="button"><i class="fa-solid fa-paper-plane"></i> Send payload</button>
          <a class="button secondary" href="/ps5/payloads"><i class="fa-solid fa-folder-open"></i> Payload manager</a>
        </div>

        <div id="elfStatus" class="status empty">Ready.</div>
      </article>

      <article class="panel equal-panel">
        <p class="eyebrow">etaHEN</p>
        <h2>Direct PKG Installer</h2>
        <p class="muted">Send any HTTP/HTTPS PKG URL to etaHEN on port ${ps5DpiPort}.</p>

        <div class="field">
          <label for="pkgUrl">PKG URL</label>
          <input id="pkgUrl" placeholder="${escapeHtml(publicBaseUrl)}/pkgfiles/ps5/Game.pkg">
        </div>

        <div class="button-row">
          <button id="sendPkgUrl" type="button"><i class="fa-solid fa-download"></i> Send install URL</button>
        </div>

        <div id="pkgStatus" class="status empty">Ready.</div>
      </article>
    </section>
  </main>

  <script>
    const qs = (id) => document.getElementById(id);

    function host() { return qs('ps5Host').value.trim(); }

    function setStatus(element, message, isError) {
      element.textContent = message || '';
      element.classList.toggle('empty', !message || message === 'Ready.');
      element.style.color = isError ? '#fecaca' : '#7dd3fc';
    }

    function updateEtaHenLink() {
      const value = host();
      qs('etaHenWeb').href = value ? 'http://' + value + ':${ps5DpiWebPort}' : '#';
    }

    qs('ps5Host').addEventListener('input', updateEtaHenLink);

    qs('saveHost').addEventListener('click', async () => {
      setStatus(qs('hostStatus'), 'Saving...', false);
      const res = await fetch('/api/ps5ip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPS5ipadr: host() })
      });
      const data = await res.json();
      setStatus(qs('hostStatus'), data.message || data.error || (res.ok ? 'Saved' : 'Failed'), !res.ok);
      updateEtaHenLink();
    });

    qs('sendElf').addEventListener('click', async () => {
      const file = qs('elfFile').files[0];
      if (!host()) { setStatus(qs('elfStatus'), 'Missing PS5 IP.', true); return; }
      if (!file) { setStatus(qs('elfStatus'), 'Choose an ELF/BIN file first.', true); return; }

      setStatus(qs('elfStatus'), 'Sending ' + file.name + '...', false);
      try {
        const res = await fetch('/api/ps5/send-elf?host=' + encodeURIComponent(host()), {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: await file.arrayBuffer()
        });
        const data = await res.json();
        setStatus(qs('elfStatus'), data.message || (res.ok ? 'Payload sent.' : 'Failed.'), !res.ok);
      } catch (error) {
        setStatus(qs('elfStatus'), error.message, true);
      }
    });

    qs('sendPkgUrl').addEventListener('click', async () => {
      if (!host()) { setStatus(qs('pkgStatus'), 'Missing PS5 IP.', true); return; }
      const url = qs('pkgUrl').value.trim();
      if (!url) { setStatus(qs('pkgStatus'), 'Missing PKG URL.', true); return; }

      setStatus(qs('pkgStatus'), 'Sending install URL...', false);
      try {
        const res = await fetch('/api/ps5/install-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ host: host(), url })
        });
        const data = await res.json();
        setStatus(qs('pkgStatus'), data.message || (res.ok ? 'Install URL sent.' : 'Failed.'), !res.ok);
      } catch (error) {
        setStatus(qs('pkgStatus'), error.message, true);
      }
    });
  </script>
</body>
</html>`;
}


function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}


function getCoverPlatform(pkg) {
  const platform = String(pkg?.platform || '').toLowerCase();
  if (platform === 'retro' && (pkg?.pkgUrlPrefix === 'ps1' || pkg?.retroSystem === 'psx')) return 'ps1';
  return platform || 'ps4';
}

function getMissingCovers(dirs, platformFilter = 'all') {
  const missing = [];
  const addedFolderThumbs = new Set();
  const addedImageTargets = new Set();
  const selected = String(platformFilter || 'all').toLowerCase();
  const allowed = new Set(['all', 'ps1', 'ps2', 'ps4', 'ps5', 'switch', 'retro']);
  if (!allowed.has(selected)) throw new Error(`Invalid cover platform: ${selected}`);

  dirs.forEach((dir) => {
    const pkgs = dir.pkgs.filter((pkg) => selected === 'all' || getCoverPlatform(pkg) === selected);
    if (!pkgs.length) return;
    const firstPkg = pkgs[0];

    if (!imageExistsWithLegacyAlias(thumbnailImagesPath, dir.folderThumbname) && !addedFolderThumbs.has(dir.root)) {
      missing.push({
        type: 'thumbnail',
        platform: getCoverPlatform(firstPkg),
        retroSystem: firstPkg.retroSystem || '',
        root: dir.root,
        dir: firstPkg.dir,
        name: `${dir.root} folder thumbnail`,
        package: firstPkg.name,
        targetName: dir.folderThumbname,
        lookupText: `${dir.root} ${firstPkg.dir} ${firstPkg.name}`,
        searchTitle: buildCoverSourceTitle(firstPkg)
      });

      addedFolderThumbs.add(dir.root);
    }

    pkgs.forEach((pkg) => {
      if (!imageExistsWithLegacyAlias(coverImagesPath, pkg.imgname) && !addedImageTargets.has(pkg.imgname.toLowerCase())) {
        addedImageTargets.add(pkg.imgname.toLowerCase());
        missing.push({
          type: 'image',
          platform: getCoverPlatform(pkg),
          retroSystem: pkg.retroSystem || '',
          root: dir.root,
          dir: pkg.dir,
          name: pkg.name,
          package: pkg.name,
          targetName: pkg.imgname,
          lookupText: `${dir.root} ${pkg.root || ''} ${pkg.dir} ${pkg.name}`,
          searchTitle: buildCoverSourceTitle(pkg)
        });
      }
    });
  });

  return missing;
}


function isBadSerialStationImageUrl(imageUrl) {
  const value = String(imageUrl || '').toLowerCase();

  return (
    !value ||
    value.includes('/favicon') ||
    value.includes('apple-touch-icon') ||
    value.includes('android-chrome') ||
    value.includes('mstile') ||
    value.includes('/logo') ||
    value.includes('playstation.svg') ||
    value.includes('ps.svg') ||
    value.includes('xbox.svg') ||
    value.includes('nintendo.svg')
  );
}

function decodeHtmlEntities(value) {
  return String(value || '')
    .replace(/&amp;/g, '&')
    .replace(/&#x2F;/g, '/')
    .replace(/&#x3D;/g, '=')
    .replace(/&#x3F;/g, '?')
    .replace(/&#x26;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function normalizeImageUrl(imageUrl, baseUrl = 'https://serialstation.com') {
  let value = decodeHtmlEntities(String(imageUrl || '').trim());

  if (value.startsWith('//')) {
    value = `https:${value}`;
  } else if (value.startsWith('/')) {
    value = `${baseUrl}${value}`;
  }

  return value;
}

function isProbablyImageUrl(imageUrl) {
  const value = normalizeImageUrl(imageUrl).toLowerCase();

  if (!/^https?:\/\//i.test(value)) {
    return false;
  }

  if (isBadSerialStationImageUrl(value)) {
    return false;
  }

  if (
    value.includes('/store/api/') ||
    value.includes('/chihiro-api/') ||
    value.includes('/container/') ||
    value.includes('/titlecontainer/') ||
    value.includes('/concept/')
  ) {
    return false;
  }

  return (
    /\.(jpg|jpeg|png|webp)(\?.*)?$/i.test(value) ||
    value.includes('image.api.playstation.com') ||
    value.includes('store.playstation.com/store/api/chihiro/00_09_000/image') ||
    value.includes('/media/') ||
    value.includes('/images/')
  );
}

function absolutizeUrl(url, baseUrl = 'https://serialstation.com') {
  return normalizeImageUrl(url, baseUrl);
}

function extractSerialStationLinks(html) {
  const links = [];
  const source = String(html || '');
  const regex = /href=["']([^"']+)["']/gi;
  let match;

  while ((match = regex.exec(source)) !== null) {
    const url = absolutizeUrl(match[1]);

    if (url.includes('serialstation.com/titles/') || url.includes('serialstation.com/games/')) {
      links.push(url);
    }
  }

  return [...new Set(links)];
}

function extractContentIdsFromHtml(html) {
  return [...new Set(
    Array.from(
      String(html || '').matchAll(/\b[A-Z]{2}\d{4}-[A-Z0-9_-]+_00-[A-Z0-9_]+\b/gi)
    ).map((match) => match[0].toUpperCase())
  )];
}

function getObjectKeyScore(key) {
  const normalized = String(key || '').toLowerCase();

  if (['url', 'src', 'imageurl', 'thumbnailurl', 'previewurl'].includes(normalized)) return 5;
  if (normalized.includes('image')) return 4;
  if (normalized.includes('thumbnail')) return 4;
  if (normalized.includes('cover')) return 4;
  if (normalized.includes('poster')) return 3;
  if (normalized.includes('media')) return 2;

  return 0;
}


function extractAllTitleIds(value) {
  const text = String(value || '');
  const ids = [];

  // PS4 CUSA and PS5 PPSA IDs. Use custom boundaries so IDs after underscores are detected.
  for (const match of text.matchAll(/(^|[^A-Z0-9])((?:CUSA|PPSA)\d{5})(?=$|[^A-Z0-9])/gi)) {
    ids.push(match[2].toUpperCase());
  }

  // PS1/PS2/PSP/PSN style SerialStation IDs.
  // This also matches filenames like Castlevania_SLUS00067.pkg and Metal_Gear_Solid_2_SLUS20144.pkg.
  for (const match of text.matchAll(/(^|[^A-Z0-9])(SLUS|SCUS|SCES|SLES|SLPS|SLPM|NPUJ|NPUI|NPEF|NPUG|NPEG|NPUB|NPEB|NPHG|ULUS|ULES|UCUS|UCES)[\s._-]*(\d{5})(?=$|[^A-Z0-9])/gi)) {
    ids.push(`${match[2].toUpperCase()}${match[3]}`);
  }

  return [...new Set(ids)];
}


function isCusaTitleId(titleId) {
  return /^CUSA\d{5}$/i.test(String(titleId || ''));
}

function isPpsaTitleId(titleId) {
  return /^PPSA\d{5}$/i.test(String(titleId || ''));
}

function isPlayStationStoreTitleId(titleId) {
  return /^(CUSA|PPSA)\d{5}$/i.test(String(titleId || ''));
}

function isSerialStationTitleId(titleId) {
  return /^(CUSA|SLUS|SCUS|SCES|SLES|SLPS|SLPM|NPUJ|NPUI|NPEF|NPUG|NPEG|NPUB|NPEB|NPHG|ULUS|ULES|UCUS|UCES)\d{5}$/i.test(String(titleId || ''));
}


function extractTitleId(value) {
  const ids = extractAllTitleIds(value);
  return ids.find((id) => isPlayStationStoreTitleId(id)) || ids[0] || null;
}

function extractLegacyTitleId(value) {
  const ids = extractAllTitleIds(value);
  return ids.find((id) => !isCusaTitleId(id)) || null;
}

function extractContentId(value) {
  const match = String(value || '').match(/\b[A-Z]{2}\d{4}-[A-Z0-9_-]+_00-[A-Z0-9_]+\b/i);
  return match ? match[0].toUpperCase() : null;
}


async function loadCoverMap() {
  const response = await fetchWithTimeout(coverMapUrl, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'ps4-pkg-sender'
    }
  });

  if (!response.ok) {
    throw new Error(`Could not download cover map: HTTP ${response.status}`);
  }

  const data = await response.json();

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Cover map is not a valid JSON object');
  }

  return data;
}


// Console-specific Libretro Named_Boxarts catalogs. The first folder name under /Retro
// identifies the system; this never sends a GEN game to the SNES catalog.
const libretroCoverSystemNames = {
  ps1: 'Sony - PlayStation', ps2: 'Sony - PlayStation 2', ps4: 'Sony - PlayStation 4',
  nes: 'Nintendo - Nintendo Entertainment System', snes: 'Nintendo - Super Nintendo Entertainment System',
  n64: 'Nintendo - Nintendo 64', gb: 'Nintendo - Game Boy', gbc: 'Nintendo - Game Boy Color',
  gba: 'Nintendo - Game Boy Advance', nds: 'Nintendo - Nintendo DS', n3ds: 'Nintendo - Nintendo 3DS',
  gc: 'Nintendo - GameCube', wii: 'Nintendo - Wii', wiiu: 'Nintendo - Wii U',
  megadrive: 'Sega - Mega Drive - Genesis', gen: 'Sega - Mega Drive - Genesis', md: 'Sega - Mega Drive - Genesis', mastersystem: 'Sega - Master System - Mark III',
  gamegear: 'Sega - Game Gear', sega32x: 'Sega - 32X', segacd: 'Sega - Mega-CD - Sega CD',
  saturn: 'Sega - Saturn', dreamcast: 'Sega - Dreamcast', sg1000: 'Sega - SG-1000',
  psp: 'Sony - PlayStation Portable', pcengine: 'NEC - PC Engine - TurboGrafx 16',
  pcenginecd: 'NEC - PC Engine CD - TurboGrafx-CD', neogeo: 'SNK - Neo Geo',
  ngp: 'SNK - Neo Geo Pocket', ngpc: 'SNK - Neo Geo Pocket Color',
  atari2600: 'Atari - 2600', atari5200: 'Atari - 5200', atari7800: 'Atari - 7800',
  atarilynx: 'Atari - Lynx', atarijaguar: 'Atari - Jaguar',
  c64: 'Commodore - 64', amiga: 'Commodore - Amiga',
  arcade: 'MAME', mame: 'MAME', fbneo: 'FBNeo - Arcade Games',
  scummvm: 'ScummVM', zxspectrum: 'Sinclair - ZX Spectrum',
  wonderswan: 'Bandai - WonderSwan', wonderswancolor: 'Bandai - WonderSwan Color'
};

function getLibretroCoverSystem(item) {
  const platform = String(item.platform || '').toLowerCase();
  if (platform === 'ps1' || platform === 'ps2' || platform === 'ps4') return libretroCoverSystemNames[platform];
  if (platform !== 'retro') return null;
  const rawSystem = item.retroSystem || item.root?.replace(/^Retro\s*\/\s*/i, '') || '';
  const alias = getRetroSystemRemoteFolder(rawSystem);
  return libretroCoverSystemNames[alias] || libretroCoverSystemNames[normalizeRetroSystemKey(rawSystem)] || null;
}

function cleanMultiplatformCoverTitle(value) {
  let title = path.basename(String(value || '').replace(/\\/g, '/')).trim();
  // Images and ROMs can have more than one extension, e.g. .img.ecm, .tar.gz.
  for (let i = 0; i < 3; i += 1) {
    const cleaned = title.replace(/\.(?:pkg|iso|chd|cso|cue|ccd|sub|pbp|bin|img|ecm|mdf|nrg|m3u|zip|7z|gz|nsp|xci|nsz|xcz|nes|fds|sfc|smc|fig|gb|gbc|gba|n64|z64|v64|md|smd|gen|sms|gg|32x|pce|sgx|ws|wsc|ngp|ngc|a26|a52|a78|lnx|j64|rom|nds|3ds|cia|wad|wbfs|rvz|cdi|gdi|adf|ipf)$/i, '');
    if (cleaned === title) break;
    title = cleaned;
  }
  return title
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((?:USA|Europe|World|Japan|Asia|Rev|Disc|Disk|Track|En|Fr|De|Es|Beta|Proto|v\d)[^)]*\)/gi, ' ')
    .replace(/\b(?:SLUS|SCUS|SLES|SCES|SLPM|SLPS|CUSA|PPSA)[-_ ]*\d{4,6}\b/gi, ' ')
    .replace(/\b(?:update|backport|duplex|repack|fixed|dlc|nsp|xci)\b/gi, ' ')
    .replace(/\b(?:v|ver|version)[ ._-]*\d+(?:[._]\d+)*\b/gi, ' ')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalCoverTitle(value) {
  let title = cleanMultiplatformCoverTitle(value)
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/\b([^,]+), the\b/i, 'the $1').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ').trim();
  // Libretro No-Intro files may spell "The Legend ..." as "Legend ..., The".
  if (title.endsWith(' the')) title = `the ${title.slice(0, -4)}`;
  return title;
}

function buildCoverSourceTitle(pkg) {
  const platform = getCoverPlatform(pkg);
  const name = cleanMultiplatformCoverTitle(pkg.name || '');
  if (['ps1', 'ps2', 'retro', 'switch'].includes(platform)) {
    return name || cleanCoverSearchTitle(pkg.root || '');
  }
  return buildSearchTitle(pkg.root || '', pkg.name || '');
}

function coverRegionScore(filename, sourceName = '') {
  const userRegion = String(sourceName || '').match(/\((USA|Europe|Japan|World|Asia)\)/i)?.[1]?.toLowerCase() || '';
  const candidateRegion = String(filename || '').match(/\((USA|Europe|Japan|World|Asia)\)/i)?.[1]?.toLowerCase() || '';
  if (userRegion && candidateRegion === userRegion) return 8;
  if (candidateRegion === 'usa' || candidateRegion === 'world') return 5;
  if (candidateRegion === 'europe') return 4;
  if (candidateRegion === 'japan') return 2;
  return 1;
}

function getCoverIndexCandidateScore(wanted, candidate) {
  if (!wanted || !candidate) return -1;
  if (wanted === candidate) return 100;
  const wantedNumbers = (wanted.match(/\b\d+\b/g) || []).join(',');
  const candidateNumbers = (candidate.match(/\b\d+\b/g) || []).join(',');
  if (wantedNumbers !== candidateNumbers) return -1; // Don't use sequel artwork.
  const a = wanted.split(' ');
  const b = candidate.split(' ');
  if (a[0] !== b[0]) return -1;
  // Conservative fuzzy match for slight punctuation/spelling differences only.
  const left = a.filter((word) => b.includes(word)).length;
  const right = b.filter((word) => a.includes(word)).length;
  const score = (2 * Math.min(left, right)) / (a.length + b.length);
  if (score < 0.94) return -1;
  return score * 100 - 5;
}

async function loadLibretroCoverIndex(systemName) {
  if (!coverLibretroEnabled || !systemName) return [];
  const cached = coverLibretroIndexCache.get(systemName);
  if (cached && Date.now() - cached.time < (cached.failed ? 15 * 60 * 1000 : 6 * 60 * 60 * 1000)) {
    return cached.promise;
  }
  const promise = (async () => {
    const url = `${coverLibretroBaseUrl}/${encodeURIComponent(systemName)}/Named_Boxarts/`;
    const response = await fetchWithTimeout(url, { headers: { Accept: 'text/html' } }, coverLibretroTimeoutMs);
    if (!response.ok) throw new Error(`Libretro ${systemName} catalog: HTTP ${response.status}`);
    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > 24 * 1024 * 1024) throw new Error('Libretro catalog exceeds 24MB');
    let html = '';
    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      const chunks = [];
      let size = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 24 * 1024 * 1024) throw new Error('Libretro catalog exceeds 24MB');
          chunks.push(Buffer.from(value));
        }
      } finally {
        reader.releaseLock();
      }
      html = Buffer.concat(chunks).toString('utf8');
    } else {
      html = await response.text();
      if (Buffer.byteLength(html) > 24 * 1024 * 1024) throw new Error('Libretro catalog exceeds 24MB');
    }
    const entries = [];
    const links = /<a\b[^>]*href\s*=\s*["']([^"']+\.png(?:\?[^"']*)?)["'][^>]*>/gi;
    let match;
    while ((match = links.exec(html)) !== null) {
      try {
        const imageUrl = new URL(decodeHtmlEntities(match[1]), url);
        if (imageUrl.origin !== new URL(url).origin || !imageUrl.pathname.startsWith(new URL(url).pathname)) continue;
        const filename = decodeURIComponent(imageUrl.pathname.split('/').pop() || '').replace(/\.png$/i, '');
        if (!filename) continue;
        entries.push({ filename, key: canonicalCoverTitle(filename), url: imageUrl.href });
      } catch (_) { /* Ignore invalid catalog rows. */ }
    }
    return entries;
  })();
  coverLibretroIndexCache.set(systemName, { time: Date.now(), promise });
  try {
    return await promise;
  } catch (error) {
    coverLibretroIndexCache.set(systemName, { time: Date.now(), failed: true, promise: Promise.resolve([]) });
    return [];
  }
}

async function findCoverUrlFromLibretro(item) {
  const systemName = getLibretroCoverSystem(item);
  if (!systemName) return { url: null, reason: `No Libretro boxart catalog for ${item.retroSystem || item.platform || 'unknown platform'}` };
  const entries = await loadLibretroCoverIndex(systemName);
  const wanted = canonicalCoverTitle(item.searchTitle || item.package || item.name);
  if (!entries.length) return { url: null, reason: `Libretro ${systemName} catalog empty/unavailable` };
  let best = null;
  let bestScore = -1;
  for (const entry of entries) {
    const score = getCoverIndexCandidateScore(wanted, entry.key);
    if (score < 0) continue;
    const fullScore = score + coverRegionScore(entry.filename, item.package || item.name) / 10;
    if (fullScore > bestScore) { best = entry; bestScore = fullScore; }
  }
  if (!best) return { url: null, reason: `No confident Libretro ${systemName} match for "${item.searchTitle}"` };
  return { url: best.url, source: `libretro-${systemName}: ${best.filename}` };
}

async function findCoverUrlFromSteamGridDB(item) {
  if (!coverSteamGridDbApiKey) return { url: null, reason: 'SteamGridDB key not configured (STEAMGRIDDB_API_KEY)' };
  const title = cleanMultiplatformCoverTitle(item.searchTitle || item.name);
  if (!title || title.length < 3) return { url: null, reason: 'No usable title for SteamGridDB' };
  const key = canonicalCoverTitle(title);
  const cacheKey = `${item.platform || 'unknown'}:${key}`;
  const cached = coverSteamGridDbCache.get(cacheKey);
  if (cached) return cached;
  const headers = { Authorization: `Bearer ${coverSteamGridDbApiKey}`, Accept: 'application/json' };
  const result = (async () => {
    try {
      const searchUrl = `https://www.steamgriddb.com/api/v2/search/autocomplete/${encodeURIComponent(title)}`;
      const response = await fetchWithTimeout(searchUrl, { headers });
      if (!response.ok) return { url: null, reason: `SteamGridDB search HTTP ${response.status}` };
      const data = await response.json();
      const candidates = Array.isArray(data.data) ? data.data : [];
      const winner = candidates.find((game) => canonicalCoverTitle(game.name || '') === key && Number.isInteger(game.id));
      if (!winner) return { url: null, reason: 'No exact title match in SteamGridDB' };
      const gridUrl = `https://www.steamgriddb.com/api/v2/grids/game/${winner.id}?dimensions=600x900`;
      const gridResponse = await fetchWithTimeout(gridUrl, { headers });
      if (!gridResponse.ok) return { url: null, reason: `SteamGridDB grids HTTP ${gridResponse.status}` };
      const grids = (await gridResponse.json()).data || [];
      const posters = grids.filter((grid) => !grid.nsfw && !grid.humor && grid.width < grid.height && /^https:\/\//i.test(grid.url || ''))
        .sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
      const best = posters[0];
      return best ? { url: best.url, source: `steamgriddb: ${winner.name}` } : { url: null, reason: 'SteamGridDB returned no suitable portrait covers' };
    } catch (error) {
      return { url: null, reason: `SteamGridDB error: ${error.message}` };
    }
  })();
  coverSteamGridDbCache.set(cacheKey, result);
  if (coverSteamGridDbCache.size > 500) coverSteamGridDbCache.clear();
  return result;
}

async function findCoverUrlForPlatform(titleId, coverMap, item) {
  const platform = String(item.platform || 'ps4').toLowerCase();
  const reasons = [];
  const trySource = async (callback) => {
    const result = await callback();
    if (result?.url) return result;
    if (result?.reason) reasons.push(result.reason);
    return null;
  };

  if (platform === 'switch') {
    const match = await trySource(() => findCoverUrlFromSteamGridDB(item));
    return match || { url: null, reason: reasons.join('; ') };
  }
  if (platform === 'ps1' || platform === 'ps2' || platform === 'retro') {
    const libretro = await trySource(() => findCoverUrlFromLibretro(item));
    if (libretro) return libretro;
    const steamgrid = await trySource(() => findCoverUrlFromSteamGridDB(item));
    if (steamgrid) return steamgrid;
    if (platform === 'ps1' || platform === 'ps2') {
      const serial = await trySource(() => findCoverUrlFromSerialStationSearch(item.searchTitle || ''));
      if (serial) return serial;
    }
    return { url: null, reason: reasons.join('; ') };
  }
  if (platform === 'ps4') {
    // Keep the existing ID-based CUSA map when available, before catalog search.
    if (titleId && coverMap && coverMap[titleId]) return { url: coverMap[titleId], source: 'github-cover-map' };
    const libretro = await trySource(() => findCoverUrlFromLibretro(item));
    if (libretro) return libretro;
    const legacy = await trySource(() => findCoverUrl(titleId, coverMap, item));
    if (legacy) return legacy;
    const grid = await trySource(() => findCoverUrlFromSteamGridDB(item));
    return grid || { url: null, reason: reasons.join('; ') };
  }
  if (platform === 'ps5') {
    const grid = await trySource(() => findCoverUrlFromSteamGridDB(item));
    if (grid) return grid;
    const legacy = await trySource(() => findCoverUrl(titleId, coverMap, item));
    return legacy || { url: null, reason: reasons.join('; ') };
  }
  return { url: null, reason: `Unknown platform ${platform}` };
}

async function findCoverUrl(titleId, coverMap, item = {}) {
  const lookupText = item.lookupText || '';
  const allTitleIds = extractAllTitleIds(lookupText);
  const playStationStoreTitleIds = allTitleIds.filter((id) => isPlayStationStoreTitleId(id));
  const cusaTitleIds = allTitleIds.filter((id) => isCusaTitleId(id));
  const serialTitleIds = allTitleIds.filter((id) => isSerialStationTitleId(id));
  const contentId = extractContentId(lookupText);
  const searchTitle = item.searchTitle || cleanGameTitle(lookupText);
  const tried = [];

  // 1. GitHub cover map for CUSA IDs and PlayStation Store for CUSA/PPSA IDs.
  for (const storeTitleId of playStationStoreTitleIds) {
    if (isCusaTitleId(storeTitleId) && coverMap && coverMap[storeTitleId]) {
      return {
        url: coverMap[storeTitleId],
        source: 'github-cover-map'
      };
    }

    const storeResult = await findCoverUrlFromPlayStationStore(storeTitleId);
    tried.push(`PlayStation Store ${storeTitleId}: ${storeResult.reason || (storeResult.url ? 'ok' : 'no result')}`);

    if (storeResult.url) {
      return storeResult;
    }
  }

  // 2. SerialStation by any supported title ID, not only CUSA.
  for (const serialId of serialTitleIds) {
    const serialTitleResult = await findCoverUrlFromSerialStationTitleId(serialId);
    tried.push(`SerialStation ${serialId}: ${serialTitleResult.reason || (serialTitleResult.url ? 'ok' : 'no result')}`);

    if (serialTitleResult.url) {
      return serialTitleResult;
    }
  }

  // 3. ORBISPatches early fallback for CUSA IDs.
  // Some titles are found quickly in ORBISPatches, while generic title searches can be slow.
  // Trying ORBIS here prevents CUSA items from timing out before ORBIS is reached.
  if (coverEnableOrbisPatches) {
    for (const cusaId of cusaTitleIds) {
      const orbisResult = await findCoverUrlFromOrbisPatches(cusaId);
      tried.push(`ORBISPatches early ${cusaId}: ${orbisResult.reason || (orbisResult.url ? 'ok' : 'no result')}`);

      if (orbisResult.url) {
        return orbisResult;
      }
    }
  }

  // 4. Content ID lookup, if the filename includes one.
  if (contentId) {
    const contentResult = await findCoverUrlFromContentId(contentId);
    tried.push(`Content ID ${contentId}: ${contentResult.reason || (contentResult.url ? 'ok' : 'no result')}`);

    if (contentResult.url) {
      return contentResult;
    }
  }

  // 4. If this is an old PS1/PS2/PSP ID, try the clean alias title before the noisy filename title.
  const aliasSearchTitle = cleanCoverSearchTitle(lookupText);

  if (aliasSearchTitle && aliasSearchTitle !== searchTitle) {
    const aliasSerialSearchResult = await findCoverUrlFromSerialStationSearch(aliasSearchTitle);
    tried.push(`SerialStation alias search "${aliasSearchTitle}": ${aliasSerialSearchResult.reason || (aliasSerialSearchResult.url ? 'ok' : 'no result')}`);

    if (aliasSerialSearchResult.url) {
      return aliasSerialSearchResult;
    }

    const aliasStoreSearchResult = await findCoverUrlByStoreSearch(aliasSearchTitle);
    tried.push(`PlayStation alias search "${aliasSearchTitle}": ${aliasStoreSearchResult.reason || (aliasStoreSearchResult.url ? 'ok' : 'no result')}`);

    if (aliasStoreSearchResult.url) {
      return aliasStoreSearchResult;
    }
  }

  // 5. SerialStation title search, then PlayStation Store title search.
  if (searchTitle) {
    const serialSearchResult = await findCoverUrlFromSerialStationSearch(searchTitle);
    tried.push(`SerialStation title search "${searchTitle}": ${serialSearchResult.reason || (serialSearchResult.url ? 'ok' : 'no result')}`);

    if (serialSearchResult.url) {
      return serialSearchResult;
    }

    const storeSearchResult = await findCoverUrlByStoreSearch(searchTitle);
    tried.push(`PlayStation title search "${searchTitle}": ${storeSearchResult.reason || (storeSearchResult.url ? 'ok' : 'no result')}`);

    if (storeSearchResult.url) {
      return storeSearchResult;
    }

    const cleanerSearchTitle = cleanCoverSearchTitle(searchTitle);

    if (cleanerSearchTitle && cleanerSearchTitle !== searchTitle) {
      const cleanerStoreResult = await findCoverUrlByStoreSearch(cleanerSearchTitle);
      tried.push(`PlayStation clean title search "${cleanerSearchTitle}": ${cleanerStoreResult.reason || (cleanerStoreResult.url ? 'ok' : 'no result')}`);

      if (cleanerStoreResult.url) {
        return cleanerStoreResult;
      }
    }
  }

  return {
    url: null,
    reason: [
      allTitleIds.length ? `title IDs checked: ${allTitleIds.join(', ')}` : 'No title ID found',
      searchTitle ? `search title: "${searchTitle}"` : 'no usable title text',
      tried.length ? tried.join('; ') : null
    ].filter(Boolean).join('; ')
  };
}


async function findCoverUrlFromPlayStationStore(titleId) {
  const errors = [];

  for (const region of coverStoreRegions) {
    const [country, language] = region.split('/');
    if (!country || !language) continue;

    const url = `https://store.playstation.com/store/api/chihiro/00_09_000/titlecontainer/${encodeURIComponent(country)}/${encodeURIComponent(language)}/999/${encodeURIComponent(titleId)}_00`;

    try {
      const response = await fetchWithTimeout(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'ps4-pkg-sender'
        }
      });

      if (!response.ok) {
        errors.push(`${country}/${language}: HTTP ${response.status}`);
        continue;
      }

      const data = await response.json();
      const imageUrl = findImageUrlInObject(data);

      if (imageUrl) {
        return {
          url: imageUrl,
          source: `playstation-store-${country}-${language}`
        };
      }

      errors.push(`${country}/${language}: no image`);
    } catch (error) {
      errors.push(`${country}/${language}: ${error.message}`);
    }
  }

  return {
    url: null,
    reason: errors.join('; ')
  };
}

async function findCoverUrlFromContentId(contentId) {
  const errors = [];

  for (const region of coverStoreRegions) {
    const [country, language] = region.split('/');
    if (!country || !language) continue;

    const url = `https://store.playstation.com/store/api/chihiro/00_09_000/container/${encodeURIComponent(country)}/${encodeURIComponent(language)}/999/${encodeURIComponent(contentId)}`;

    try {
      const response = await fetchWithTimeout(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'ps4-pkg-sender'
        }
      });

      if (!response.ok) {
        errors.push(`${country}/${language}: HTTP ${response.status}`);
        continue;
      }

      const data = await response.json();
      const imageUrl = findImageUrlInObject(data);

      if (imageUrl) {
        return {
          url: imageUrl,
          source: `playstation-store-content-${country}-${language}`
        };
      }

      errors.push(`${country}/${language}: no image`);
    } catch (error) {
      errors.push(`${country}/${language}: ${error.message}`);
    }
  }

  return {
    url: null,
    reason: errors.join('; ')
  };
}

async function findCoverUrlFromOrbisPatches(titleId) {
  try {
    const response = await fetchWithTimeout(`https://orbispatches.com/${encodeURIComponent(titleId)}`, {
      headers: {
        Accept: 'text/html',
        'User-Agent': 'ps4-pkg-sender'
      }
    });

    if (!response.ok) {
      return { url: null, reason: `orbispatches HTTP ${response.status}` };
    }

    const html = await response.text();

    // Best source from ORBISPatches is the Content ID because it can be used
    // against PlayStation/Sony metadata endpoints.
    const contentMatch = html.match(/\b[A-Z]{2}\d{4}-CUSA\d{5}_00-[A-Z0-9_]+\b/i);

    if (contentMatch) {
      const contentResult = await findCoverUrlFromContentId(contentMatch[0].toUpperCase());

      if (contentResult.url) {
        return {
          ...contentResult,
          source: `orbispatches-content-id-${contentResult.source}`
        };
      }
    }

    // If PlayStation Store metadata fails, use the visible ORBISPatches image.
    // ORBISPatches often uses webp CDN images and may not always return a useful
    // content-type header, so downloadImageToFolder validates the actual bytes too.
    const imageUrl = findImageUrlInHtml(html);

    if (imageUrl) {
      return {
        url: imageUrl,
        source: 'orbispatches-direct-image'
      };
    }

    return { url: null, reason: 'orbispatches had no usable content ID or image' };
  } catch (error) {
    return { url: null, reason: `orbispatches: ${error.message}` };
  }
}


async function findCoverUrlFromSerialStationTitleId(titleId, visited = new Set()) {
  const match = String(titleId || '').match(/^([A-Z]{4})(\d{5})$/i);
  if (!match) return { url: null, reason: 'invalid SerialStation title ID' };

  const normalizedTitleId = `${match[1].toUpperCase()}${match[2]}`;
  const url = `https://serialstation.com/titles/${match[1].toUpperCase()}/${match[2]}`;

  if (visited.has(url)) {
    return { url: null, reason: 'serialstation title already checked' };
  }

  visited.add(url);

  try {
    const response = await fetchWithTimeout(url, {
      headers: {
        Accept: 'text/html',
        'User-Agent': 'ps4-pkg-sender'
      }
    });

    if (!response.ok) {
      return { url: null, reason: `serialstation title HTTP ${response.status}` };
    }

    const html = await response.text();

    const imageUrl = findImageUrlInHtml(html);
    if (imageUrl) {
      return {
        url: imageUrl,
        source: `serialstation-title-image-${normalizedTitleId}`
      };
    }

    const contentIds = extractContentIdsFromHtml(html);

    for (const contentId of contentIds) {
      const contentResult = await findCoverUrlFromContentId(contentId);

      if (contentResult.url) {
        return {
          ...contentResult,
          source: `serialstation-content-id-${normalizedTitleId}-${contentResult.source}`
        };
      }
    }

    const links = extractSerialStationLinks(html);

    for (const link of links) {
      if (link.includes('/games/')) {
        const gameResult = await findCoverUrlFromSerialStationGamePage(link, normalizedTitleId, visited);

        if (gameResult.url) {
          return gameResult;
        }
      }
    }

    return { url: null, reason: `serialstation title ${normalizedTitleId} had no usable image/content ID/game image` };
  } catch (error) {
    return { url: null, reason: `serialstation title ${normalizedTitleId}: ${error.message}` };
  }
}


async function findCoverUrlFromSerialStationGamePage(gameUrl, originalTitleId, visited = new Set()) {
  if (visited.has(gameUrl)) {
    return { url: null, reason: 'serialstation game already checked' };
  }

  visited.add(gameUrl);

  try {
    const response = await fetchWithTimeout(gameUrl, {
      headers: {
        Accept: 'text/html',
        'User-Agent': 'ps4-pkg-sender'
      }
    });

    if (!response.ok) {
      return { url: null, reason: `serialstation game HTTP ${response.status}` };
    }

    const html = await response.text();

    const imageUrl = findImageUrlInHtml(html);
    if (imageUrl) {
      return {
        url: imageUrl,
        source: 'serialstation-game-image'
      };
    }

    const contentIds = extractContentIdsFromHtml(html);

    for (const contentId of contentIds) {
      const contentResult = await findCoverUrlFromContentId(contentId);

      if (contentResult.url) {
        return {
          ...contentResult,
          source: `serialstation-game-content-id-${contentResult.source}`
        };
      }
    }

    const originalNumber = String(originalTitleId || '').replace(/^[A-Z]+/i, '');
    const titleLinks = extractSerialStationLinks(html)
      .filter((link) => link.includes('/titles/'))
      .filter((link) => !originalNumber || link.includes(originalNumber));

    for (const titleLink of titleLinks) {
      const titleMatch = titleLink.match(/\/titles\/([A-Z]{4})\/(\d{5})/i);

      if (!titleMatch) continue;

      const linkedTitleId = `${titleMatch[1].toUpperCase()}${titleMatch[2]}`;

      if (linkedTitleId === originalTitleId) continue;

      const titleResult = await findCoverUrlFromSerialStationTitleId(linkedTitleId, visited);

      if (titleResult.url) {
        return {
          ...titleResult,
          source: `serialstation-linked-title-${linkedTitleId}-${titleResult.source}`
        };
      }
    }

    return { url: null, reason: 'serialstation game page had no usable image/content ID/title image' };
  } catch (error) {
    return { url: null, reason: `serialstation game: ${error.message}` };
  }
}

async function findCoverUrlFromSerialStationSearch(searchTitle) {
  try {
    const response = await fetchWithTimeout(`https://serialstation.com/titles/?name=${encodeURIComponent(searchTitle)}`, {
      headers: {
        Accept: 'text/html',
        'User-Agent': 'ps4-pkg-sender'
      }
    });

    if (!response.ok) {
      return { url: null, reason: `serialstation search HTTP ${response.status}` };
    }

    const html = await response.text();
    const links = extractSerialStationLinks(html);

    for (const link of links) {
      const titleMatch = link.match(/\/titles\/([A-Z]{4})\/(\d{5})/i);

      if (titleMatch) {
        const titleId = `${titleMatch[1].toUpperCase()}${titleMatch[2]}`;
        const result = await findCoverUrlFromSerialStationTitleId(titleId);

        if (result.url) {
          return {
            ...result,
            source: `serialstation-search-${result.source}`
          };
        }
      }
    }

    for (const link of links) {
      if (link.includes('/games/')) {
        const result = await findCoverUrlFromSerialStationGamePage(link, '', new Set());

        if (result.url) {
          return {
            ...result,
            source: `serialstation-search-${result.source}`
          };
        }
      }
    }

    return { url: null, reason: 'serialstation search had no usable title/game result' };
  } catch (error) {
    return { url: null, reason: `serialstation search: ${error.message}` };
  }
}


async function findCoverUrlByStoreSearch(searchTitle) {
  const errors = [];

  for (const region of coverSearchRegions) {
    const [country, language] = region.split('/');
    if (!country || !language) continue;

    const urls = [
      `https://store.playstation.com/store/api/chihiro/00_09_000/search/${encodeURIComponent(country)}/${encodeURIComponent(language)}/999/${encodeURIComponent(searchTitle)}`,
      `https://store.playstation.com/chihiro-api/search/${encodeURIComponent(country)}/${encodeURIComponent(language)}/999/${encodeURIComponent(searchTitle)}`
    ];

    for (const url of urls) {
      try {
        const response = await fetchWithTimeout(url, {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'ps4-pkg-sender'
          }
        });

        if (!response.ok) {
          errors.push(`${country}/${language}: HTTP ${response.status}`);
          continue;
        }

        const data = await response.json();
        const imageUrl = findImageUrlInObject(data);

        if (imageUrl) {
          return {
            url: imageUrl,
            source: `playstation-store-search-${country}-${language}`
          };
        }

        errors.push(`${country}/${language}: search returned no usable image URL`);
      } catch (error) {
        errors.push(`${country}/${language}: ${error.message}`);
      }
    }
  }

  return {
    url: null,
    reason: errors.join('; ')
  };
}

function normalizeImageUrl(imageUrl, baseUrl = 'https://serialstation.com') {
  let value = decodeHtmlEntities(String(imageUrl || '').trim());

  if (value.startsWith('//')) {
    value = `https:${value}`;
  } else if (value.startsWith('/')) {
    value = `${baseUrl}${value}`;
  }

  return value;
}

function isProbablyImageUrl(imageUrl) {
  const value = normalizeImageUrl(imageUrl).toLowerCase();

  if (!/^https?:\/\//i.test(value)) {
    return false;
  }

  if (isBadSerialStationImageUrl(value)) {
    return false;
  }

  // Do not treat PlayStation Store API/product JSON URLs as images.
  if (
    value.includes('/store/api/') ||
    value.includes('/chihiro-api/') ||
    value.includes('/container/') ||
    value.includes('/titlecontainer/') ||
    value.includes('/concept/')
  ) {
    return false;
  }

  return (
    /\.(jpg|jpeg|png|webp)(\?.*)?$/i.test(value) ||
    value.includes('image.api.playstation.com') ||
    value.includes('store.playstation.com/store/api/chihiro/00_09_000/image') ||
    value.includes('/media/') ||
    value.includes('/images/')
  );
}

function getObjectKeyScore(key) {
  const normalized = String(key || '').toLowerCase();

  if (['url', 'src', 'imageurl', 'thumbnailurl', 'previewurl'].includes(normalized)) return 5;
  if (normalized.includes('image')) return 4;
  if (normalized.includes('thumbnail')) return 4;
  if (normalized.includes('cover')) return 4;
  if (normalized.includes('poster')) return 3;
  if (normalized.includes('media')) return 2;

  return 0;
}


function findImageUrlInObject(value, keyHint = '') {
  if (!value) return null;

  if (typeof value === 'string') {
    return isProbablyImageUrl(value) ? normalizeImageUrl(value) : null;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findImageUrlInObject(item, keyHint);
      if (found) return found;
    }

    return null;
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value)
      .sort(([keyA], [keyB]) => getObjectKeyScore(keyB) - getObjectKeyScore(keyA));

    for (const [key, item] of entries) {
      if (typeof item === 'string' && getObjectKeyScore(key) > 0 && isProbablyImageUrl(item)) {
        return normalizeImageUrl(item);
      }
    }

    const preferredKeys = [
      'images',
      'image',
      'media',
      'cover',
      'thumbnail',
      'thumbnailUrl',
      'imageUrl',
      'previewUrl',
      'gameContentTypesList',
      'included'
    ];

    for (const key of preferredKeys) {
      if (value[key]) {
        const found = findImageUrlInObject(value[key], key);
        if (found) return found;
      }
    }

    for (const [key, item] of entries) {
      const found = findImageUrlInObject(item, key);
      if (found) return found;
    }
  }

  return null;
}


function findImageUrlInHtml(html) {
  const source = String(html || '');

  const patterns = [
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/gi,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/gi,
    /<a[^>]+href=["']([^"']*(?:serialstation\/media|linodeobjects\.com|\.jpg|\.jpeg|\.png|\.webp)[^"']*)["']/gi,
    /<img[^>]+src=["']([^"']+)["']/gi,
    /(?:href|src)=["']([^"']+\.(?:jpg|jpeg|png|webp)(?:\?[^"']*)?)["']/gi,
    /(https?:\/\/[^"'<> ]+\.(?:jpg|jpeg|png|webp)(?:\?[^"'<> ]*)?)/gi
  ];

  for (const pattern of patterns) {
    let match;

    while ((match = pattern.exec(source)) !== null) {
      if (!match[1]) continue;

      const imageUrl = normalizeImageUrl(match[1]);

      if (isProbablyImageUrl(imageUrl)) {
        return imageUrl;
      }
    }
  }

  return null;
}


function looksLikeImageBuffer(buffer) {
  if (!buffer || buffer.length < 12) return false;

  // JPG
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return true;

  // PNG
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return true;
  }

  // WebP: RIFF....WEBP
  if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return true;
  }

  return false;
}

function urlLooksLikeImage(imageUrl) {
  return /\.(jpg|jpeg|png|webp)(\?.*)?$/i.test(String(imageUrl || ''));
}


async function downloadImageToFolder(imageUrl, imgname, targetDir) {
  if (!/^https?:\/\//i.test(imageUrl)) {
    throw new Error('Cover URL is not http/https');
  }

  const response = await fetchWithTimeout(imageUrl, {
    headers: {
      'User-Agent': 'ps4-pkg-sender'
    }
  });

  if (!response.ok) {
    throw new Error(`Image download failed: HTTP ${response.status}`);
  }

  const contentType = response.headers.get('content-type') || '';

  if (contentType.toLowerCase().includes('application/json')) {
    const data = await response.json();
    const nestedImageUrl = findImageUrlInObject(data);

    if (nestedImageUrl && nestedImageUrl !== imageUrl) {
      return downloadImageToFolder(nestedImageUrl, imgname, targetDir);
    }

    throw new Error(`URL returned JSON but no usable image URL was found (${contentType})`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const maxBytes = 10 * 1024 * 1024;

  if (buffer.length > maxBytes) {
    throw new Error('Image is larger than 10 MB');
  }

  const isImageByBytes = looksLikeImageBuffer(buffer);

  if (!isImageByBytes) {
    throw new Error(`Cover download was not a recognized JPEG/PNG/WebP image (${contentType || 'unknown content type'})`);
  }

  fs.mkdirSync(targetDir, { recursive: true });

  const originalName = safeLocalImageFilename(imgname);
  const actualExtension = buffer[0] === 0x89 ? '.png'
    : buffer[0] === 0xff ? '.jpg' : '.webp';
  const parsedName = path.parse(originalName);
  const safeImgname = `${parsedName.name}${actualExtension}`;
  const targetPath = path.join(targetDir, safeImgname);
  // Never replace a valid image just because the selected source changed.
  if (!fs.existsSync(targetPath)) fs.writeFileSync(targetPath, buffer, { flag: 'wx' });

  return safeImgname;
}

async function downloadCoverImage(imageUrl, imgname) {
  return downloadImageToFolder(imageUrl, imgname, coverImagesPath);
}


function isValidHost(value) {
  if (!value || value.length > 253) return false;
  return /^(localhost|[a-zA-Z0-9.-]+|\[[a-fA-F0-9:]+\]|[a-fA-F0-9:]+)$/.test(value);
}
