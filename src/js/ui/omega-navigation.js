// Manual-activation tabs. The caller applies focus and renders the active panel.
const OmegaNavigation = Object.freeze({
  tabs: Object.freeze(['scenario', 'results', 'action', 'compare']),

  initial(tab = 'scenario') {
    const active = OmegaNavigation.tabs.includes(tab) ? tab : 'scenario';
    return { active, focused: active };
  },

  transition(state, event) {
    const tabs = OmegaNavigation.tabs;
    if (!state || !tabs.includes(state.active) || !tabs.includes(state.focused) || !event) return null;
    if (event.type === 'leave') return { active: state.active, focused: state.active };
    if (event.type === 'select' || event.type === 'focus') {
      if (!tabs.includes(event.tab)) return null;
      return { active: event.type === 'select' ? event.tab : state.active, focused: event.tab };
    }
    if (event.type !== 'key') return null;
    const index = tabs.indexOf(state.focused);
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      return { active: state.active, focused: tabs[(index + direction + tabs.length) % tabs.length] };
    }
    if (event.key === 'Home') return { active: state.active, focused: tabs[0] };
    if (event.key === 'End') return { active: state.active, focused: tabs[tabs.length - 1] };
    if (event.key === 'Enter' || event.key === ' ') return { active: state.focused, focused: state.focused };
    return null;
  },

  describe(state, idPrefix = 'omega') {
    const tabs = OmegaNavigation.tabs;
    if (!state || !tabs.includes(state.active) || !tabs.includes(state.focused) ||
        typeof idPrefix !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(idPrefix)) return null;
    return tabs.map((key) => {
      const tabId = `${idPrefix}-tab-${key}`;
      const panelId = `${idPrefix}-panel-${key}`;
      const selected = state.active === key;
      return {
        key,
        tab: { id: tabId, role: 'tab', 'aria-controls': panelId,
          'aria-selected': String(selected), tabindex: state.focused === key ? '0' : '-1' },
        panel: { id: panelId, role: 'tabpanel', 'aria-labelledby': tabId, tabindex: '0', hidden: !selected },
      };
    });
  },

  mount({ list, panels, labels, label, idPrefix = 'omega', initialTab, onSelect } = {}) {
    const tabs = OmegaNavigation.tabs;
    let state = OmegaNavigation.initial(initialTab);
    const description = OmegaNavigation.describe(state, idPrefix);
    if (!description || list?.nodeType !== 1 || !list.ownerDocument || list.children.length ||
        typeof label !== 'string' || !label.trim() ||
        (onSelect != null && typeof onSelect !== 'function') ||
        !tabs.every((key) => panels?.[key]?.nodeType === 1 &&
          panels[key].ownerDocument === list.ownerDocument && !panels[key].contains(list) &&
          !list.contains(panels[key]) && typeof labels?.[key] === 'string' && labels[key].trim()) ||
        new Set(tabs.map((key) => panels[key])).size !== tabs.length) return null;
    const document = list.ownerDocument;
    if (description.some(({ key, tab, panel }) => {
      const presentPanel = document.getElementById(panel.id);
      return document.getElementById(tab.id) || (presentPanel && presentPanel !== panels[key]) ||
        tabs.some((other) => other !== key && panels[key].contains(panels[other]));
    })) return null;

    const listAttributes = ['role', 'aria-label', 'aria-orientation'];
    const panelAttributes = ['id', 'role', 'aria-labelledby', 'tabindex', 'hidden'];
    const remember = (element, names) => names.map((name) => [name, element.getAttribute(name)]);
    const restore = (element, values) => {
      for (const [name, value] of values) {
        if (value === null) element.removeAttribute(name);
        else element.setAttribute(name, value);
      }
    };
    const originalList = remember(list, listAttributes);
    const originalPanels = tabs.map((key) => remember(panels[key], panelAttributes));
    const buttons = {};
    const apply = (element, attributes) => {
      for (const [name, value] of Object.entries(attributes)) {
        if (name === 'hidden') element.toggleAttribute(name, value);
        else element.setAttribute(name, value);
      }
    };
    const render = () => {
      for (const row of OmegaNavigation.describe(state, idPrefix)) {
        apply(buttons[row.key], row.tab);
        apply(panels[row.key], row.panel);
      }
    };
    let mounted = true;
    const dispatch = (event, focus = false) => {
      if (!mounted) return false;
      const next = OmegaNavigation.transition(state, event);
      if (!next) return false;
      const changed = next.active !== state.active;
      state = next;
      render();
      if (focus) buttons[state.focused].focus();
      if (changed) onSelect?.(state.active);
      return true;
    };
    apply(list, { role: 'tablist', 'aria-label': label, 'aria-orientation': 'horizontal' });
    for (const key of tabs) {
      const button = list.ownerDocument.createElement('button');
      button.type = 'button';
      button.textContent = labels[key];
      buttons[key] = button;
      list.append(button);
    }
    render();

    const keyOf = (target) => tabs.find((key) => buttons[key] === target);
    const click = (event) => {
      const tab = keyOf(event.target);
      if (tab) dispatch({ type: 'select', tab }, true);
    };
    const keydown = (event) => {
      if (!keyOf(event.target) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (dispatch({ type: 'key', key: event.key }, true)) event.preventDefault();
    };
    const focusin = (event) => {
      const tab = keyOf(event.target);
      if (tab) dispatch({ type: 'focus', tab });
    };
    const focusout = (event) => {
      if (!list.contains(event.relatedTarget)) dispatch({ type: 'leave' });
    };
    const listeners = { click, keydown, focusin, focusout };
    for (const [event, listener] of Object.entries(listeners)) list.addEventListener(event, listener);

    return {
      select: (tab, focus = false) => dispatch({ type: 'select', tab }, focus),
      destroy() {
        if (!mounted) return;
        mounted = false;
        for (const [event, listener] of Object.entries(listeners)) list.removeEventListener(event, listener);
        for (const [index, key] of tabs.entries()) {
          buttons[key].remove();
          restore(panels[key], originalPanels[index]);
        }
        restore(list, originalList);
      },
    };
  },
});

if (typeof module !== 'undefined' && module.exports) module.exports = OmegaNavigation;
