# HyprSpace Matrix Overview (Super + Tab)

Overlay visual interaktif 3x3 Workspace Matrix untuk Hyprland (Wayland), dibuat menggunakan Electron dan `hyprctl`.

## 📁 Struktur File Config & Path Lengkap

- **Main Application & Code (Electron):** `~/Projects/workspace-matrix-preview/`
  - `main.js`: Main process Electron (Wayland window flags & IPC listener)
  - `index.html`: Layout 3x3 Workspace Matrix & Search bar
  - `app.js`: Logika interaksi dengan `hyprctl` (get active workspace, switch workspace, focus window)
  - `styles.css`: Visual design system (Glassmorphism & animations)
- **Toggle Script (Super + Tab Execution):** `~/.local/bin/toggle-workspace-overview`
- **Hyprland Keybinding:** `~/.config/hypr/hyprland.conf` (atau `~/.config/hypr/hyprland/keybinds.lua`)
- **Quickshell Alternative (Optional):** `~/.config/quickshell/workspace-overview/shell.qml`

---

## ⚡ Setup & Keybinding Hyprland

### 1. Keybinding di Hyprland

Tambahkan baris berikut ke `~/.config/hypr/hyprland.conf`:

```ini
bindr = SUPER, TAB, exec, ~/.local/bin/toggle-workspace-overview
```

Atau jika menggunakan Lua config Hyprland (`~/.config/hypr/hyprland/keybinds.lua`):

```lua
create_bind("SUPER + TAB", hl.dsp.exec_cmd("~/.local/bin/toggle-workspace-overview"), release)
```

### 2. Toggle Script (`~/.local/bin/toggle-workspace-overview`)

```bash
#!/bin/bash

# Toggle Native Desktop Workspace Overview App
if pgrep -f "electron.*workspace-matrix-preview" > /dev/null; then
    pkill -f "electron.*workspace-matrix-preview"
else
    nohup /usr/bin/electron42 "$HOME/Projects/workspace-matrix-preview" >/dev/null 2>&1 & disown
fi
```

Pastikan script memiliki izin eksekusi:
```bash
chmod +x ~/.local/bin/toggle-workspace-overview
```

---

## 🚀 Cara Menjalankan Manual

```bash
cd ~/Projects/workspace-matrix-preview
npm start
# Atau menggunakan Electron langsung:
electron .
```

---

## ⌨️ Kontrol Navigasi Keyboard

- `Super + Tab`: Membuka / Menutup Workspace Overview
- `Angka 1 - 9`: Pindah langsung ke Workspace 1-9
- `Arrow Keys (Left / Right / Up / Down)`: Navigasi antar sel workspace 3x3
- `Enter`: Fokus ke workspace / window terpilih
- `Escape`: Menutup overlay
