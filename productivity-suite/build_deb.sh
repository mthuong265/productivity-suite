#!/usr/bin/env bash
set -euo pipefail

APP_NAME="productivity-suite"
ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
VERSION="$(grep -m1 '^version' "$ROOT_DIR/app/src-tauri/Cargo.toml" | sed -E 's/.*"([^"]+)".*/\1/')"
ARCH="$(dpkg --print-architecture)"
BIN_PATH="$ROOT_DIR/target/release/productivity-suite-app"
ICONS_DIR="$ROOT_DIR/app/src-tauri/icons"
BUILD_DIR="$ROOT_DIR/build/deb/${APP_NAME}_${VERSION}_${ARCH}"
DIST_DIR="$ROOT_DIR/dist"
DEB_PATH="$DIST_DIR/${APP_NAME}_${VERSION}_${ARCH}.deb"

if [[ ! -f "$BIN_PATH" ]]; then
  echo "Release binary not found at $BIN_PATH. Building now..."
  cargo build --offline --release --manifest-path "$ROOT_DIR/Cargo.toml" -p productivity-suite-app
fi

rm -rf "$BUILD_DIR"
mkdir -p \
  "$BUILD_DIR/DEBIAN" \
  "$BUILD_DIR/usr/bin" \
  "$BUILD_DIR/usr/share/applications" \
  "$BUILD_DIR/usr/share/productivity-suite/extensions-templates" \
  "$BUILD_DIR/usr/share/icons/hicolor/256x256/apps" \
  "$BUILD_DIR/usr/share/icons/hicolor/128x128/apps" \
  "$BUILD_DIR/usr/share/icons/hicolor/32x32/apps" \
  "$DIST_DIR"

# Install native Rust + Tauri binary
install -m 0755 "$BIN_PATH" "$BUILD_DIR/usr/bin/${APP_NAME}"

# Install bundled extension templates (files and folder mini-apps)
if [[ -d "$ROOT_DIR/extensions-templates" ]]; then
  for tmpl in "$ROOT_DIR/extensions-templates/"*; do
    base="$(basename "$tmpl")"
    [[ "$base" == "__pycache__" ]] && continue
    if [[ -f "$tmpl" ]]; then
      install -m 0755 "$tmpl" "$BUILD_DIR/usr/share/productivity-suite/extensions-templates/"
    elif [[ -d "$tmpl" ]]; then
      cp -r "$tmpl" "$BUILD_DIR/usr/share/productivity-suite/extensions-templates/"
      find "$BUILD_DIR/usr/share/productivity-suite/extensions-templates/$base" -name "__pycache__" -exec rm -rf {} + 2>/dev/null || true
    fi
  done
fi

# Install fast toggle commands for GNOME / Cinnamon / KDE custom shortcuts
cat << 'EOF' > "$BUILD_DIR/usr/bin/productivity-suite-toggle"
#!/usr/bin/env bash
exec /usr/bin/productivity-suite --toggle
EOF
chmod 0755 "$BUILD_DIR/usr/bin/productivity-suite-toggle"

cat << 'EOF' > "$BUILD_DIR/usr/bin/productivity-suite-clipboard"
#!/usr/bin/env bash
exec /usr/bin/productivity-suite --history
EOF
chmod 0755 "$BUILD_DIR/usr/bin/productivity-suite-clipboard"

cat << 'EOF' > "$BUILD_DIR/usr/bin/productivity-suite-sticky"
#!/usr/bin/env bash
exec /usr/bin/productivity-suite --sticky
EOF
chmod 0755 "$BUILD_DIR/usr/bin/productivity-suite-sticky"

cat << 'EOF' > "$BUILD_DIR/usr/bin/productivity-suite-new-note"
#!/usr/bin/env bash
exec /usr/bin/productivity-suite --new-sticky
EOF
chmod 0755 "$BUILD_DIR/usr/bin/productivity-suite-new-note"

cat << 'EOF' > "$BUILD_DIR/usr/bin/productivity-suite-ask"
#!/usr/bin/env bash
exec /usr/bin/productivity-suite --ask-selection
EOF
chmod 0755 "$BUILD_DIR/usr/bin/productivity-suite-ask"

cat << 'EOF' > "$BUILD_DIR/usr/bin/productivity-suite-shelf"
#!/usr/bin/env bash
exec /usr/bin/productivity-suite --shelf
EOF
chmod 0755 "$BUILD_DIR/usr/bin/productivity-suite-shelf"

# Install rounded transparent app icons
install -m 0644 "$ICONS_DIR/icon.png" "$BUILD_DIR/usr/share/icons/hicolor/256x256/apps/${APP_NAME}.png"
install -m 0644 "$ICONS_DIR/128x128.png" "$BUILD_DIR/usr/share/icons/hicolor/128x128/apps/${APP_NAME}.png"
install -m 0644 "$ICONS_DIR/32x32.png" "$BUILD_DIR/usr/share/icons/hicolor/32x32/apps/${APP_NAME}.png"

# Install Desktop Entry
cat << 'EOF' > "$BUILD_DIR/usr/share/applications/productivity-suite.desktop"
[Desktop Entry]
Version=1.0
Type=Application
Name=Productivity Suite
GenericName=Raycast-style Command Palette & Markdown to Confluence
Comment=Command palette with App Launcher, Spotlight File Search, Clipboard History, Markdown to Confluence, and PDF/PNG Compression
Exec=/usr/bin/productivity-suite
Icon=productivity-suite
Terminal=false
Categories=Utility;Office;
StartupWMClass=productivity-suite
EOF
chmod 0644 "$BUILD_DIR/usr/share/applications/productivity-suite.desktop"

# Debian control metadata (Ubuntu GNOME, Linux Mint Cinnamon, Kubuntu KDE compatible)
cat << EOF > "$BUILD_DIR/DEBIAN/control"
Package: ${APP_NAME}
Version: ${VERSION}
Section: utils
Priority: optional
Architecture: ${ARCH}
Maintainer: thuongbm <thuongbm@local>
Depends: libwebkit2gtk-4.1-0, libgtk-3-0, libayatana-appindicator3-1 | libappindicator3-1, libsqlite3-0, xclip, wmctrl, xdotool, libnotify-bin, curl, poppler-utils, zenity | kdialog, pipewire | pulseaudio-utils
Recommends: ffmpegthumbnailer, libcanberra-gtk3-module
Description: Raycast-style Productivity Suite for Linux (Rust + Tauri v2)
 Fast native command palette with System Tray, Frecency App Launcher,
 Spotlight-style local file search with media thumbnails, Clipboard History
 (text, HTML, images), Markdown to Confluence Rich Text converter,
 inline Quick Calculator, and PDF/PNG compression.
EOF

cat << 'EOF' > "$BUILD_DIR/DEBIAN/postinst"
#!/usr/bin/env bash
set -e
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t /usr/share/icons/hicolor >/dev/null 2>&1 || true
fi
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
fi
EOF
chmod 0755 "$BUILD_DIR/DEBIAN/postinst"

cat << 'EOF' > "$BUILD_DIR/DEBIAN/postrm"
#!/usr/bin/env bash
set -e
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t /usr/share/icons/hicolor >/dev/null 2>&1 || true
fi
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
fi
EOF
chmod 0755 "$BUILD_DIR/DEBIAN/postrm"

find "$BUILD_DIR" -type d -exec chmod 0755 {} +
chmod 0644 "$BUILD_DIR/DEBIAN/control"
chmod 0755 "$BUILD_DIR/DEBIAN/postinst" "$BUILD_DIR/DEBIAN/postrm"

dpkg-deb --build --root-owner-group "$BUILD_DIR" "$DEB_PATH"
ls -lh "$DEB_PATH"
