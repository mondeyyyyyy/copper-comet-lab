#!/bin/sh
# bolt installer: ./install.sh [--default] | --uninstall
#   Installs build dependencies (asks for sudo only if they are missing),
#   builds bolt and installs it for your user in ~/.local:
#     ~/.local/bin/bolt                         the browser (ad block list built in)
#     ~/.local/share/applications/bolt.desktop  app-menu entry
#   It also sets up the ad blocker now, so the first launch is instant, and
#   remembers this folder so bolt can update itself (git pull + rebuild, daily).
#   --default    also make bolt your default browser
#   --uninstall  remove all of the above, plus bolt's cache and data
set -eu
cd "$(dirname "$0")"

BIN="$HOME/.local/bin"
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
APPS="$DATA/applications"

if [ "${1:-}" = "--uninstall" ]; then
    rm -f "$BIN/bolt" "$APPS/bolt.desktop"
    rm -rf "$DATA/bolt" "${XDG_CACHE_HOME:-$HOME/.cache}/bolt"
    echo "bolt removed."
    exit 0
fi

# 1. Dependencies: a C compiler, make, pkg-config, GTK 4, WebKitGTK 6.0, libsecret.
if ! command -v cc >/dev/null || ! command -v make >/dev/null ||
   ! pkg-config --exists gtk4 webkitgtk-6.0 libsecret-1 liblzma 2>/dev/null; then
    SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"
    echo "Installing build dependencies (needs sudo)..."
    if   command -v apt-get >/dev/null; then $SUDO apt-get install -y gcc make pkg-config libwebkitgtk-6.0-dev libsecret-1-dev liblzma-dev
    elif command -v dnf     >/dev/null; then $SUDO dnf install -y gcc make pkgconf-pkg-config webkitgtk6.0-devel libsecret-devel xz-devel
    elif command -v pacman  >/dev/null; then $SUDO pacman -S --needed --noconfirm gcc make pkgconf webkitgtk-6.0 libsecret xz
    elif command -v zypper  >/dev/null; then $SUDO zypper install -y gcc make pkg-config webkitgtk-6_0-devel libsecret-devel xz-devel
    else
        echo "Unknown package manager. Install a C compiler, make, pkg-config and the"
        echo "WebKitGTK 6.0 and libsecret development packages, then run this again." >&2
        exit 1
    fi
fi

# 2. Build.
make -s bolt

# 3. Install for this user.
install -Dm755 bolt "$BIN/bolt"
rm -f "$DATA/bolt/blocklist.json"     # left by older versions; now built in
mkdir -p "$DATA/bolt"
if [ -d .git ]; then                   # for auto-update: where to pull and build
    pwd > "$DATA/bolt/source"
    git rev-parse HEAD > "$DATA/bolt/built" 2>/dev/null || true
fi
"$BIN/bolt" --prepare || echo "Note: the ad blocker will be set up on first launch instead."
mkdir -p "$APPS"
cat > "$APPS/bolt.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=bolt
GenericName=Web Browser
Comment=Fast, light browser with ad blocking, split view and spaces
Exec=$BIN/bolt %u
Icon=web-browser
Terminal=false
Categories=Network;WebBrowser;
MimeType=text/html;x-scheme-handler/http;x-scheme-handler/https;
Actions=private;

[Desktop Action private]
Name=New private window
Exec=$BIN/bolt --private
EOF
command -v update-desktop-database >/dev/null && update-desktop-database -q "$APPS" 2>/dev/null || true

if [ "${1:-}" = "--default" ]; then
    xdg-settings set default-web-browser bolt.desktop && echo "bolt is now your default browser."
fi

echo "Installed: $BIN/bolt ($(wc -c < "$BIN/bolt") bytes). Find it in your app menu, or run: bolt"
case ":$PATH:" in *":$BIN:"*) ;; *) echo "Note: $BIN is not on your PATH. Add it, or run $BIN/bolt";; esac
