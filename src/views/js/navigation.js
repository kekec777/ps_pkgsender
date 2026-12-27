(() => {
  const byId = (id) => document.getElementById(id);
  // A single navigation tree moves into a modal drawer on narrow screens.
  const rail = byId('rail'),
    drawer = byId('drawer'),
    menu = byId('navigation');
  const menuButton = byId('openNav');
  const narrow = matchMedia('(max-width: 900px)');
  function placeMenu() {
    drawer.close();
    (narrow.matches ? drawer : rail).append(menu);
  }
  narrow.addEventListener('change', placeMenu);
  placeMenu();
  menuButton.onclick = () => {
    drawer.showModal();
    menuButton.setAttribute('aria-expanded', 'true');
    byId('closeNav').focus();
  };
  drawer.onclose = () => menuButton.setAttribute('aria-expanded', 'false');
  drawer.onclick = (e) => {
    if (e.target === drawer || e.target.closest('a,button')) drawer.close();
  };
})();
