#!/usr/bin/env bash
# Put Net in the desktop's app list (Omarchy's launcher, GNOME, KDE…),
# running this checkout: the entry starts net.sh here, so a git pull
# updates what the app list opens. No root: it writes two files in your
# home folder only.
#
#   bash arch/add-to-app-list.sh            add, or update after moving the folder
#   bash arch/add-to-app-list.sh --remove   take it out again
#
# The desktop matches Net's window to this entry by its Wayland app ID,
# net-browser (package.json "desktopName"). The system package (PKGBUILD)
# installs an entry under the same name: use one route, not both.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
ENTRY="$DATA/applications/net-browser.desktop"
ICON="$DATA/icons/hicolor/256x256/apps/net-browser.png"

refresh() {
  gtk-update-icon-cache -q "$DATA/icons/hicolor" 2>/dev/null || true
  update-desktop-database -q "$DATA/applications" 2>/dev/null || true
}

if [[ ${1:-} == --remove ]]; then
  rm -f "$ENTRY" "$ICON"
  refresh
  echo "Removed Net from the app list."
  exit 0
fi

mkdir -p "$(dirname "$ENTRY")" "$(dirname "$ICON")"
if command -v magick >/dev/null 2>&1; then
  magick "$ROOT/assets/net-icon-1024.png" -resize 256x256 "$ICON"
else
  cp "$ROOT/assets/net-icon-1024.png" "$ICON" # 1024px; launchers scale it down
fi

# No %U and no MimeType: Net does not open URLs passed to it yet.
cat >"$ENTRY" <<EOF
[Desktop Entry]
Type=Application
Name=Net
GenericName=Web Browser
Comment=Minimalist browser with ad blocking and Claude beside the page
Exec="$ROOT/net.sh"
Icon=net-browser
Terminal=false
Categories=Network;WebBrowser;
Keywords=browser;web;internet;claude;
StartupWMClass=net-browser
StartupNotify=true
EOF

if command -v desktop-file-validate >/dev/null 2>&1; then
  desktop-file-validate "$ENTRY" || echo "(desktop-file-validate complained; the entry may still work)" >&2
fi
refresh
echo "Net is in the app list: $ENTRY"
