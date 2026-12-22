// Preload for the Net Browser UI window only (NOT for web pages).
// Web pages run in <webview> tabs with no Node access and no preload
// from this file, so sites cannot reach Electron APIs through it.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('minimal', {
  platform: process.platform,
  onMenuAction: (callback) => ipcRenderer.on('menu-action', (_event, action) => callback(action)),
  newWindow: () => ipcRenderer.send('new-window'),
  getBlockerStatus: () => ipcRenderer.invoke('blocker-status'),
  setTheme: (theme) => ipcRenderer.invoke('set-theme', theme),
  toggleBlocker: () => ipcRenderer.invoke('toggle-blocker'),
  // Links a page asked to open in a new tab: right-click → Open Link
  // in New Tab, target=_blank, window.open() (see main.js).
  onOpenInNewTab: (callback) => ipcRenderer.on('open-in-new-tab', (_event, url, options) => callback(url, options)),
  // History menu → a page, opened in the current tab.
  onNavigateActive: (callback) => ipcRenderer.on('navigate-active', (_event, url) => callback(url)),
  // Tabs pane: pointer position over the <webview> tabs (see main.js),
  // and the macOS traffic lights following the pane.
  onGuestPointer: (callback) => ipcRenderer.on('guest-pointer', (_event, point) => callback(point)),
  setWindowButtons: (visible, side, paneWidth, inset, offsetLeft, offsetRight) =>
    ipcRenderer.invoke('window-buttons', { visible, side, paneWidth, inset, offsetLeft, offsetRight }),
  // Tabs pane → Archive: saved links, kept by main.js in archive.json.
  archiveList: () => ipcRenderer.invoke('archive-list'),
  archiveAdd: (link) => ipcRenderer.invoke('archive-add', link),
  archiveRemove: (url) => ipcRenderer.invoke('archive-remove', url),
  onArchiveChanged: (callback) => ipcRenderer.on('archive-changed', (_event, links) => callback(links)),
  // Claude pane: this window's terminals, one per agent ('claude' or
  // 'opencode', ai/terminal.js), and the agent's cursor over the page
  // (ai/browser-tools.js).
  termStart: (agent, cols, rows, restart = false) => ipcRenderer.invoke('term-start', { agent, cols, rows, restart }),
  termInput: (agent, data) => ipcRenderer.send('term-input', agent, data),
  termResize: (agent, cols, rows) => ipcRenderer.send('term-resize', { agent, cols, rows }),
  termFocus: (focused) => ipcRenderer.send('term-focus', focused),
  termLeave: () => ipcRenderer.send('term-leave'),
  termMenu: (hasSelection) => ipcRenderer.invoke('term-menu', hasSelection),
  onTermData: (callback) => ipcRenderer.on('term-data', (_event, agent, data) => callback(agent, data)),
  onTermExit: (callback) => ipcRenderer.on('term-exit', (_event, agent, code) => callback(agent, code)),
  readClipboard: () => ipcRenderer.invoke('clipboard-read'),
  writeClipboard: (text) => ipcRenderer.send('clipboard-write', text),
  onAICursor: (callback) => ipcRenderer.on('ai-cursor', (_event, move) => callback(move)),
  onAIFocusTerminal: (callback) => ipcRenderer.on('ai-focus-terminal', () => callback()),
});
