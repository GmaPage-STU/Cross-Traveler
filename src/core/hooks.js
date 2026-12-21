// Cross-module hook registry (eliminates circular imports) & DOM event delegation
export const hooks = {};
export const actions = {};

export function registerHooks(map) {
  Object.assign(hooks, map);
}

export function registerActions(map) {
  Object.assign(actions, map);
}

function parseArg(raw, type) {
  if (raw === undefined) return undefined;
  if (type === 'number') return Number(raw);
  if (type === 'boolean') return raw === 'true';
  return raw;
}

let delegatedBound = false;
export function bindDelegatedEvents() {
  if (delegatedBound || typeof document === 'undefined') return;
  delegatedBound = true;

  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const stopEl = target.closest('[data-stop-prop]');
    if (stopEl) event.stopPropagation();

    const actionEl = target.closest('[data-action]');
    if (!actionEl) return;

    if (actionEl.dataset.selfOnly === '1' && event.target !== actionEl) return;
    if (actionEl.hasAttribute('disabled')) return;

    const name = actionEl.dataset.action;
    const fn = actions[name];
    if (typeof fn !== 'function') return;

    const arg1 = parseArg(actionEl.dataset.arg, actionEl.dataset.argType);
    const arg2 = parseArg(actionEl.dataset.arg2, actionEl.dataset.arg2Type);
    const arg3 = parseArg(actionEl.dataset.arg3, actionEl.dataset.arg3Type);

    if (actionEl.dataset.arg3 !== undefined) fn(arg1, arg2, arg3, event, actionEl);
    else if (actionEl.dataset.arg2 !== undefined) fn(arg1, arg2, event, actionEl);
    else if (actionEl.dataset.arg !== undefined) fn(arg1, event, actionEl);
    else fn(event, actionEl);
  });

  document.addEventListener('change', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const changeEl = target.closest('[data-change]');
    if (!changeEl) return;
    const name = changeEl.dataset.change;
    const fn = actions[name];
    if (typeof fn === 'function') fn(event, changeEl);
  });

  document.addEventListener('input', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const inputEl = target.closest('[data-input]');
    if (!inputEl) return;
    const name = inputEl.dataset.input;
    const fn = actions[name];
    if (typeof fn === 'function') fn(event, inputEl);
  });
}
