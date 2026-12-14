#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
LATEST_DEB="$(ls -t "$SCRIPT_DIR"/productivity-suite_*_amd64.deb 2>/dev/null | head -n 1 || true)"
DEB_FILE="${1:-$LATEST_DEB}"
EXT_SRC="$SCRIPT_DIR/browser-extension"
EXT_DEST="$HOME/.local/share/productivity-suite/browser-extension"

if [[ ! -f "$DEB_FILE" ]]; then
  echo "Không tìm thấy file .deb: $DEB_FILE" >&2
  echo "Cách dùng: ./install.sh [đường_dẫn_tới_file.deb]" >&2
  exit 1
fi

OLD_VER="$(dpkg-query -W -f='${Version}' productivity-suite 2>/dev/null || true)"
NEW_VER="$(dpkg-deb -f "$DEB_FILE" Version 2>/dev/null || echo "latest")"

if [[ -n "$OLD_VER" ]]; then
  echo "==> Phát hiện bản cũ v${OLD_VER} -> Đang nâng cấp lên v${NEW_VER}..."
  pkill -f "/usr/bin/productivity-suite" 2>/dev/null || true
  sleep 0.3
else
  echo "==> Cài đặt mới Productivity Suite v${NEW_VER}..."
fi

echo "==> [1/5] Cài đặt gói .deb và các thư viện cần thiết (bao gồm wmctrl)..."
sudo apt update
sudo apt install -y "$DEB_FILE"

echo "==> [2/5] Cài thêm công cụ tùy chọn (video thumbnail & nén PNG)..."
sudo apt install -y ffmpegthumbnailer pngquant || true

echo "==> [3/5] Cập nhật Companion Browser Extension tại thư mục cố định..."
if [[ -d "$EXT_SRC" ]]; then
  mkdir -p "$EXT_DEST"
  rm -rf "${EXT_DEST:?}/"*
  cp -r "$EXT_SRC/"* "$EXT_DEST/"
  echo "    Đã cập nhật extension v${NEW_VER} tại: $EXT_DEST"
fi

USER_EXT_DIR="$HOME/.config/productivity-suite/extensions"
TMPL_DIR="/usr/share/productivity-suite/extensions-templates"
if [[ -d "$TMPL_DIR" ]]; then
  mkdir -p "$USER_EXT_DIR"
  for tmpl in "$TMPL_DIR/"*; do
    [[ -e "$tmpl" ]] || continue
    base="$(basename "$tmpl")"
    if [[ -f "$tmpl" && ! -f "$USER_EXT_DIR/$base" ]]; then
      cp "$tmpl" "$USER_EXT_DIR/$base"
      chmod +x "$USER_EXT_DIR/$base"
      echo "    Đã cài thêm user extension: $USER_EXT_DIR/$base"
    elif [[ -d "$tmpl" && ! -d "$USER_EXT_DIR/$base" ]]; then
      cp -r "$tmpl" "$USER_EXT_DIR/$base"
      find "$USER_EXT_DIR/$base" -type f \( -name "*.py" -o -name "*.sh" -o -name "*.js" \) -exec chmod +x {} + 2>/dev/null || true
      echo "    Đã cài thêm mini-app extension: $USER_EXT_DIR/$base"
    fi
  done
fi

echo "==> [4/5] Kiểm tra phím tắt Alt+Space, Autostart & Blur my Shell..."
if command -v gsettings >/dev/null 2>&1 && [[ "${XDG_CURRENT_DESKTOP:-}" == *GNOME* ]]; then
  gsettings set org.gnome.desktop.wm.keybindings activate-window-menu "[]" || true

  SLOT="/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/productivity-suite/"
  CURRENT="$(gsettings get org.gnome.settings-daemon.plugins.media-keys custom-keybindings)"
  if [[ "$CURRENT" == "@as []" ]]; then
    gsettings set org.gnome.settings-daemon.plugins.media-keys custom-keybindings "['$SLOT']"
  elif [[ "$CURRENT" != *"$SLOT"* ]]; then
    gsettings set org.gnome.settings-daemon.plugins.media-keys custom-keybindings "${CURRENT%]*}, '$SLOT']"
  fi

  gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:"$SLOT" name "Productivity Suite Toggle"
  gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:"$SLOT" command "productivity-suite-toggle"
  gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:"$SLOT" binding "<Alt>space"
  echo "    Đã đảm bảo phím tắt Alt+Space trên GNOME."
else
  echo "    Lưu ý (Cinnamon / KDE / XFCE): Vào System Settings -> Keyboard Shortcuts"
  echo "    và gán phím tắt (vd: Alt+Space) chạy lệnh: productivity-suite-toggle"
fi

mkdir -p "$HOME/.config/autostart"
cp /usr/share/applications/productivity-suite.desktop "$HOME/.config/autostart/productivity-suite.desktop"

# Cảnh báo nếu Blur my Shell đang bật "Opaque focused window" (làm tắt nền mờ khi focus input)
BMS_OPAQUE="$(dconf read /org/gnome/shell/extensions/blur-my-shell/applications/opaque-focused-window 2>/dev/null || true)"
if [[ "$BMS_OPAQUE" == "true" ]]; then
  echo ""
  echo " [LƯU Ý BLUR MY SHELL] Máy này đang bật 'Opaque focused window' trong Blur my Shell."
  echo " Nếu thấy mất nền mờ khi focus vào ô tìm kiếm, hãy tắt bằng lệnh:"
  echo "   dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opaque-focused-window false"
fi

echo "==> [5/5] Khởi chạy lại Productivity Suite v${NEW_VER}..."
pkill -f "/usr/bin/productivity-suite" 2>/dev/null || true
sleep 0.2
if [[ -n "${DISPLAY:-}" || -n "${WAYLAND_DISPLAY:-}" ]]; then
  nohup /usr/bin/productivity-suite >/dev/null 2>&1 &
fi

echo ""
echo "================================================================="
if [[ -n "$OLD_VER" ]]; then
  echo " Đã nâng cấp Productivity Suite: v${OLD_VER} -> v${NEW_VER}!"
else
  echo " Đã cài đặt Productivity Suite v${NEW_VER}! Bấm Alt+Space để mở."
fi
echo "================================================================="
echo "Extension đã được lưu cố định tại:"
echo "  $EXT_DEST"
echo ""
if [[ -n "$OLD_VER" ]]; then
  echo "Nếu trước đó bạn đã load extension từ đường dẫn trên:"
  echo "  -> Chỉ cần vào chrome://extensions (hoặc coccoc://extensions) bấm Reload (↻)."
  echo "  -> Trên Firefox: vào about:debugging#/runtime/this-firefox bấm Reload."
else
  echo "- Chrome / Cốc Cốc / Brave / Edge:"
  echo "    Mở chrome://extensions (hoặc coccoc://extensions)"
  echo "    -> Bật Developer mode -> Load unpacked -> Chọn thư mục trên."
  echo "- Firefox:"
  echo "    Mở about:debugging#/runtime/this-firefox"
  echo "    -> Load Temporary Add-on -> Chọn file manifest.json trong thư mục trên."
fi
echo ""
