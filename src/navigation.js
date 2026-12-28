// Shared by the Mustache templates and the standalone management pages.
function navigation(active, withQueue = true) {
  const library = ['ps4', 'ps5', 'ps3', 'retro', 'switch'].includes(active) && withQueue;
  const queue = library
    ? '<button id="queueToggle" aria-controls="installQueueBox"><i class="fa-solid fa-list"></i>Send queue <b id="queueCount"></b></button>'
    : '<a href="/ps5#queue"><i class="fa-solid fa-list"></i>Send queue</a>';
  const links = `
    <aside id="rail">
      <nav id="navigation" aria-label="PKG Sender">
        <header><a class="brand" href="/"><i class="fa-solid fa-cube"></i> PKG Sender</a>
          <button id="closeNav" aria-label="Close menu"><i class="fa-solid fa-xmark"></i></button>
        </header>
        <button type="button" id="appearance" aria-haspopup="dialog"><i class="fa-solid fa-palette"></i> Themes <span id="activeSwatch"></span></button>
        <div class="navLabel">Game Libraries</div>
        <a href="/ps5/retro"><i class="fa-solid fa-dice-d20"></i>Retro</a>
        <a href="/ps5/ps3"><i class="fa-solid fa-compact-disc"></i>PS3</a>
        <a href="/ps4"><i class="fa-solid fa-gamepad"></i>PS4</a>
        <a href="/ps5"><i class="fa-solid fa-gamepad"></i>PS5</a>
        <a href="/ps5/nintendoswitch"><i class="fa-solid fa-toggle-on"></i>Switch</a>
        <div class="navLabel">My PS5</div>
        ${queue}
        <a href="/ps5#settings"><i class="fa-solid fa-gear"></i>PS5 address</a>
        <details open>
          <summary>PS5 tools</summary>
          <a href="/ps5/homebrew"><i class="fa-solid fa-folder-tree"></i>Homebrew apps</a>
          <a href="/ps5/payloads"><i class="fa-solid fa-microchip"></i>Payloads &amp; ELF</a>
          <a href="/ps5/tools"><i class="fa-solid fa-wrench"></i>Console tools</a>
          <a href="/ps5/links"><i class="fa-solid fa-link"></i>Links</a>
        </details>
      </nav>
    </aside>
    <dialog id="drawer" aria-label="Navigation"></dialog>
`;
  const route =
    active === 'home'
      ? '/'
      : active === 'ps4' || active === 'ps5'
        ? '/' + active
        : '/ps5/' + (active === 'switch' ? 'nintendoswitch' : active);
  return links.replace('href="' + route + '"', 'href="' + route + '" aria-current="page"');
}

const mobileBar = `<div class="mobileBar"><button id="openNav" aria-controls="drawer" aria-expanded="false"><i class="fa-solid fa-bars"></i> Menu</button>
        <a href="/" class="brand"><i class="fa-solid fa-cube"></i> PKG Sender</a>
      </div>`;
module.exports = { navigation, mobileBar };
