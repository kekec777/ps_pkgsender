(() => {
  const buttons = document.querySelectorAll('.remoteSwitch button');
  const key = 'layout:' + location.pathname;
  function render(mode) {
    document.querySelector('.remote-list').classList.toggle('consoleGrid', mode === 'grid');
    for (const button of buttons)
      button.setAttribute('aria-pressed', String(button.dataset.layout === mode));
  }
  let mode = 'list';
  try {
    mode = localStorage.getItem(key) || mode;
  } catch {}
  render(mode);
  for (const button of buttons)
    button.onclick = () => {
      render(button.dataset.layout);
      try {
        localStorage.setItem(key, button.dataset.layout);
      } catch {}
    };
})();
