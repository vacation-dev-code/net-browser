// Preload for the web pages in tabs: every frame of the "persist:minimal"
// session (main.js registers it). Not preload.js, which is the UI's.
// Sandboxed: no Node here, and nothing is exposed to pages.
//
// Full screen in the page area. A page's full screen — YouTube's ⛶, F,
// a double-click on the video — fills the page area, not the window or
// the screen: the Claude pane, the tabs pane and the window stay as they
// are, as in a Mac app with a sidebar. Chromium's own full screen would
// cover the whole window, panes included, and on some setups (Hyprland)
// takes the window into true full screen. So it is never entered: the
// page's full-screen calls are answered here instead. The element is
// pinned over the page, and the page is told it is in full screen
// (document.fullscreenElement, fullscreenchange), which is all players
// look at to switch to their full-screen layout. Esc leaves. For the
// whole screen, View → Toggle Full Screen.
const { contextBridge } = require('electron');

function fullScreenInPageArea() {
  if (window.__netFullScreen) return;
  Object.defineProperty(window, '__netFullScreen', { value: true });
  const ATTR = 'data-net-full-screen';
  let element = null; // the element in full screen, or null
  let style = null;

  const fire = (target) => {
    // Chromium fires both, at the element (it bubbles to the document).
    for (const type of ['fullscreenchange', 'webkitfullscreenchange']) {
      target.dispatchEvent(new Event(type, { bubbles: true, composed: true }));
    }
  };
  // position: fixed is relative to the nearest ancestor with a transform,
  // filter or containment, not to the page, so those are lifted too.
  const ancestors = (el) => {
    const list = [];
    for (let node = el.parentElement; node && node !== document.documentElement; node = node.parentElement) list.push(node);
    return list;
  };
  const tellParent = (state) => { if (window.parent !== window) window.parent.postMessage({ netFullScreen: state }, '*'); };

  const nativeGetter = (name) => Object.getOwnPropertyDescriptor(Document.prototype, name)?.get;
  const fullscreenAllowed = nativeGetter('fullscreenEnabled'); // the page's permissions policy

  function enter(el, fromChild = false) {
    if (!(el instanceof Element) || !el.isConnected) return Promise.reject(new TypeError('Not an element in the document.'));
    // The real API's rules: allowed in this frame (an <iframe> needs
    // allowfullscreen from its page), and only in answer to a click or
    // key press.
    if (fullscreenAllowed && !fullscreenAllowed.call(document)) return Promise.reject(new TypeError('Disallowed by permissions policy.'));
    if (!fromChild && !navigator.userActivation.isActive) return Promise.reject(new TypeError('Permissions check failed.'));
    if (element === el) return Promise.resolve();
    if (element) clear();
    if (!style) {
      style = document.createElement('style');
      style.textContent = `
        [${ATTR}] { position: fixed !important; inset: 0 !important; width: 100% !important; height: 100% !important;
          min-width: 0 !important; min-height: 0 !important; max-width: none !important; max-height: none !important;
          margin: 0 !important; box-sizing: border-box !important; transform: none !important;
          z-index: 2147483647 !important; object-fit: contain; background: #000; }
        iframe[${ATTR}] { border: 0 !important; padding: 0 !important; }
        [${ATTR}-ancestor] { transform: none !important; filter: none !important; contain: none !important;
          will-change: auto !important; perspective: none !important; z-index: 2147483647 !important; }
        html[${ATTR}-on], html[${ATTR}-on] body { overflow: hidden !important; }`;
    }
    (document.head || document.documentElement).appendChild(style);
    element = el;
    el.setAttribute(ATTR, '');
    for (const node of ancestors(el)) node.setAttribute(`${ATTR}-ancestor`, '');
    document.documentElement.setAttribute(`${ATTR}-on`, '');
    tellParent('enter');
    Promise.resolve().then(() => fire(el));
    return Promise.resolve();
  }
  function clear() {
    element.removeAttribute(ATTR);
    for (const node of document.querySelectorAll(`[${ATTR}-ancestor]`)) node.removeAttribute(`${ATTR}-ancestor`);
    document.documentElement.removeAttribute(`${ATTR}-on`);
    // An embedded player in full screen leaves it too.
    if (element.contentWindow) element.contentWindow.postMessage({ netFullScreen: 'exit' }, '*');
    element = null;
  }
  function exit() {
    if (!element) return Promise.resolve();
    const el = element;
    clear();
    tellParent('exit');
    fire(el.isConnected ? el : document);
    return Promise.resolve();
  }

  // Chromium's own full screen can still happen (a video's native
  // controls): while this one is off, its state shows through.
  const define = (proto, name, descriptor) => { if (proto) Object.defineProperty(proto, name, { configurable: true, ...descriptor }); };
  for (const name of ['requestFullscreen', 'webkitRequestFullscreen', 'webkitRequestFullScreen']) {
    define(Element.prototype, name, { writable: true, value: function () { return enter(this); } });
  }
  for (const name of ['webkitEnterFullscreen', 'webkitEnterFullScreen']) {
    define(HTMLVideoElement.prototype, name, { writable: true, value: function () { enter(this); } });
  }
  for (const name of ['exitFullscreen', 'webkitExitFullscreen', 'webkitCancelFullScreen']) {
    const native = Document.prototype[name];
    define(Document.prototype, name, { writable: true, value: function () { return element || !native ? exit() : native.call(this); } });
  }
  for (const name of ['fullscreenElement', 'webkitFullscreenElement', 'webkitCurrentFullScreenElement']) {
    const native = nativeGetter(name);
    define(Document.prototype, name, { get() { return element ?? (native ? native.call(this) : null); } });
  }
  for (const name of ['fullscreen', 'webkitIsFullScreen']) {
    const native = nativeGetter(name);
    define(Document.prototype, name, { get() { return element !== null || (native ? native.call(this) : false); } });
  }

  addEventListener('keydown', (e) => {
    if (element && e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      exit();
    }
  }, true);

  // An embedded player (a YouTube <iframe> on another site) in full
  // screen: its frame fills this page, and so on up to the tab. The
  // frame already checked it may (its permissions policy); this checks
  // again, as a page script there could post the message itself: a
  // frame of this site, or one this page marked allowfullscreen, right
  // after a click or key press in it.
  const mayGoFullScreen = (frame) => frame.hasAttribute('allowfullscreen')
    || /(^|;)\s*fullscreen\b/.test(frame.getAttribute('allow') || '')
    || frame.contentDocument !== null; // same origin
  addEventListener('message', (e) => {
    const state = e.data && e.data.netFullScreen;
    if (!state || !e.source) return;
    if (state === 'exit' && e.source === window.parent) { exit(); return; }
    const frame = [...document.querySelectorAll('iframe, frame')].find((f) => f.contentWindow === e.source);
    if (!frame) return;
    if (state === 'enter' && navigator.userActivation.isActive && mayGoFullScreen(frame)) {
      enter(frame, true);
    } else if (state === 'exit' && element === frame) {
      exit();
    }
  });
}

try {
  contextBridge.executeInMainWorld({ func: fullScreenInPageArea });
} catch {
  fullScreenInPageArea(); // no context isolation: this already is the page's world
}
