#!/usr/bin/env bash
set -euo pipefail

APP_NAME="md2conf"
VERSION="1.0.0"
ARCH="all"
ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
BUILD_DIR="$ROOT_DIR/build/deb/${APP_NAME}_${VERSION}_${ARCH}"
DIST_DIR="$ROOT_DIR/dist"
DEB_PATH="$DIST_DIR/${APP_NAME}_${VERSION}_${ARCH}.deb"

rm -rf "$BUILD_DIR"
mkdir -p \
  "$BUILD_DIR/DEBIAN" \
  "$BUILD_DIR/opt/$APP_NAME/assets" \
  "$BUILD_DIR/usr/bin" \
  "$BUILD_DIR/usr/share/applications" \
  "$BUILD_DIR/usr/share/icons/hicolor/scalable/apps" \
  "$BUILD_DIR/usr/share/icons/hicolor/scalable/status" \
  "$DIST_DIR"

# Copy application source and icons
install -m 0755 "$ROOT_DIR/md2conf.py" "$BUILD_DIR/opt/$APP_NAME/md2conf.py"
install -m 0755 "$ROOT_DIR/md2conf_gui.py" "$BUILD_DIR/opt/$APP_NAME/md2conf_gui.py"
install -m 0644 "$ROOT_DIR/assets/md2conf.svg" "$BUILD_DIR/opt/$APP_NAME/assets/md2conf.svg"
install -m 0644 "$ROOT_DIR/assets/md2conf-tray.svg" "$BUILD_DIR/opt/$APP_NAME/assets/md2conf-tray.svg"

# Install system icons (GNOME, Cinnamon, KDE Plasma)
install -m 0644 "$ROOT_DIR/assets/md2conf.svg" "$BUILD_DIR/usr/share/icons/hicolor/scalable/apps/md2conf.svg"
install -m 0644 "$ROOT_DIR/assets/md2conf-tray.svg" "$BUILD_DIR/usr/share/icons/hicolor/scalable/apps/md2conf-tray.svg"
install -m 0644 "$ROOT_DIR/assets/md2conf-tray.svg" "$BUILD_DIR/usr/share/icons/hicolor/scalable/status/md2conf-tray.svg"

# CLI & GUI launchers in /usr/bin
cat << 'EOF' > "$BUILD_DIR/usr/bin/md2conf"
#!/usr/bin/env bash
exec python3 /opt/md2conf/md2conf.py "$@"
EOF
chmod 0755 "$BUILD_DIR/usr/bin/md2conf"

cat << 'EOF' > "$BUILD_DIR/usr/bin/md2conf-gui"
#!/usr/bin/env bash
exec python3 /opt/md2conf/md2conf_gui.py "$@"
EOF
chmod 0755 "$BUILD_DIR/usr/bin/md2conf-gui"

# Desktop Entry
cat << 'EOF' > "$BUILD_DIR/usr/share/applications/md2conf.desktop"
[Desktop Entry]
Version=1.0
Type=Application
Name=MD2Confluence
GenericName=Markdown to Confluence Clipboard
Comment=Convert Markdown to Confluence Rich Text Clipboard
Exec=/usr/bin/md2conf-gui
Icon=md2conf
Terminal=false
Categories=Utility;Office;
StartupWMClass=md2conf_gui.py
EOF
chmod 0644 "$BUILD_DIR/usr/share/applications/md2conf.desktop"

# Debian control metadata (Ubuntu, Linux Mint Cinnamon, Kubuntu KDE compatible)
cat << EOF > "$BUILD_DIR/DEBIAN/control"
Package: ${APP_NAME}
Version: ${VERSION}
Section: utils
Priority: optional
Architecture: ${ARCH}
Maintainer: thuongbm <thuongbm@local>
Depends: python3 (>= 3.8), python3-markdown, python3-gi, gir1.2-gtk-3.0, gir1.2-ayatanaappindicator3-0.1 | gir1.2-appindicator3-0.1, gir1.2-notify-0.7, xclip
Description: Markdown to Confluence Rich Text Clipboard Tool (CLI & GUI)
 Compiles Markdown files or clipboard text (including tables, code blocks,
 blockquotes, and LaTeX math) into Confluence-compatible Rich Text HTML
 and injects it into the OS clipboard. Includes a minimalist dark-card GUI
 with system tray support for Ubuntu, Linux Mint (Cinnamon), and Kubuntu.
EOF

# Post-install & post-remove hooks to refresh icon and desktop caches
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
echo "Built Debian package: $DEB_PATH"
