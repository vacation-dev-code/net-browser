---
name: verify
description: Launch Net (Electron) on macOS or on Linux (Hyprland), drive the UI and tabs through CDP, and capture the real window — native traffic lights, popups and window-manager state included.
---

# Verify Net on macOS

## Launch
```bash
npm install                                   # first time; downloads Electron
npm start -- --remote-debugging-port=9333     # prestart renames Electron.app's plist to "Net"
bash assets/build-mac-app.sh                  # packaged: dist/Net.app -> /Applications/Net.app
```
Wait for `curl -s localhost:9333/json` to answer before driving.

## Drive
- Evaluate in the UI page: connect to the `renderer/index.html` target from
  `/json` and send `Runtime.evaluate` (Node 22+ has global `WebSocket`).
  Renderer globals such as `tabs`, `newTab(url)`, `selectTab(id)`, `settings` are reachable.
- Real input: `Input.dispatchMouseEvent` (mouseMoved at x≈5 or x≈width-4 opens the tabs pane).

## Screenshot
`screencapture -x -o -l <windowId> out.png`. Bring the window forward first
(`osascript ... set frontmost of (first process whose unix id is PID)`) and pick the
window id from `CGWindowListCopyWindowInfo` (owner PID, named, >600px wide).
Electron's `capturePage` misses the native traffic lights, so use screencapture.

## Gotchas
- Focusing the window makes macOS send a mousemove from the REAL cursor, which
  closes the hover pane. Pin it (⋯ → Keep pane open, or `#pin-pane` click) for stills.
- Dev runs and Net.app share userData `~/Library/Application Support/net-browser`
  with the user's real profile. Restore any settings you change
  (`localStorage['net-browser.settings']`).
- Traffic lights: probe the FIRST pane open after launch. Positioning bugs show up there.
- The Dock auto-hides here and osascript lacks accessibility access, so the Dock tile
  itself can't be screenshotted. Check the bundle plist/icon and the process name instead.

# Verify Net on Linux (Hyprland / Omarchy)

## Launch — the real app, scratch profile, off the user's screen
The user's own Net holds the single-instance lock on `~/.config/net-browser`;
a scratch `XDG_CONFIG_HOME` gives a separate profile and lock.
```bash
P=$PWD; X=$(mktemp -d); mkdir -p $X/net-browser
cp ~/.config/net-browser/adblocker-engine.bin $X/net-browser/   # skip the list download
hyprctl eval "hl.exec_cmd(\"env XDG_CONFIG_HOME=$X NET_BROWSER_CLAUDE=/bin/true $P/node_modules/electron/dist/electron $P --remote-debugging-port=9333\", { workspace = \"1 silent\" })"
```
- Hyprland 0.56 is configured in Lua: `hyprctl dispatch '[rules] cmd'` fails; use `hyprctl eval`.
- Exec Electron itself (`env` keeps the pid). The workspace rule only applies to
  the pid Hyprland started, so a `timeout`/`npm start` wrapper lands the window
  on the user's workspace.
- Use a workspace shown on ANOTHER monitor (`hyprctl monitors -j`), not a hidden
  one: hidden windows get no frames — pages don't resize, video doesn't draw.

## Observe
- Window state: `hyprctl clients -j`, class `net-browser`, match the pid →
  `fullscreen` (0 / 2), `size`, `at`.
- Real pixels, native popups included: `grim -g "X,Y WxH" out.png` from `at`/`size`.
  CDP `Page.captureScreenshot` misses native menus.
- Tabs are `webview` targets in `/json`; evaluate there for page state.

## Real keys
CDP `Input.dispatchKeyEvent` reaches page JS but NOT Electron's
`before-input-event` or menu accelerators. For shortcuts send real keys:
```bash
hyprctl eval 'hl.dispatch(hl.dsp.send_key_state({ mods = "SUPER", key = "h", state = "down", window = "pid:PID" }))'
# …then state = "up"
```
This moves keyboard focus to that window: save `hyprctl activewindow -j`'s
`address` first and restore it with `hl.dsp.focus({ window = "address:…" })`.

## Gotchas
- Claude at launch focuses the Claude terminal, and on Linux Ctrl shortcuts go to
  it by design. Focus `#start input` before testing Ctrl+T and friends.
- A page counts as user-activated for a few seconds after a navigation from Net's
  UI; wait for `navigator.userActivation.isActive === false` before testing
  "no gesture" paths.
- YouTube: mute first — on `youtube.com/robots.txt` set localStorage
  `yt-player-volume` to `{"data":"{\"volume\":0,\"muted\":true}",…}`, then load the
  watch page. Narrow windows hide ⛶; double-click the video or press `f`.
- Headless (`--ozone-platform=headless`): `maximize()` shrinks the window to the
  1×1 headless screen and frames stop. Stub `BrowserWindow.prototype.maximize`
  in harnesses — and remember headless has no window manager to observe.
