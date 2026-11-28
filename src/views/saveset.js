let ui = null;
let resolver = null;

function nodes() {
  if (ui) return ui;
  ui = {
    root: document.getElementById('saveset'),
    hint: document.getElementById('saveset-hint'),
    input: document.getElementById('saveset-comment'),
    cancel: document.getElementById('saveset-cancel'),
    save: document.getElementById('saveset-save'),
  };

  ui.cancel.addEventListener('click', () => finish(null));
  ui.save.addEventListener('click', () => finish(ui.input.value.trim()));
  ui.root.addEventListener('click', (event) => {
    if (event.target === ui.root) finish(null);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && resolver) finish(null);
  });
  return ui;
}

function finish(comment) {
  nodes();
  ui.root.hidden = true;
  const done = resolver;
  resolver = null;
  if (done) done(comment);
}

export function isSaveSetOpen() {
  const root = document.getElementById('saveset');
  return Boolean(root) && !root.hidden;
}

export function askForSetComment(options = {}) {
  nodes();
  ui.hint.textContent = options.hint || '';
  ui.input.value = '';
  ui.root.hidden = false;
  return new Promise((resolve) => {
    resolver = resolve;
  });
}
