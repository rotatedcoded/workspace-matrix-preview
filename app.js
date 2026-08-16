// Dynamic Hyprland Workspace Matrix Overlay
document.addEventListener('DOMContentLoaded', () => {
  if (window.lucide) {
    window.lucide.createIcons();
  }

  let execCmd = null;
  let fs = null;
  let os = null;

  try {
    const cp = require('child_process');
    fs = require('fs');
    os = require('os');
    execCmd = cp.exec;
  } catch(e) {
    console.log('Running outside Node/Electron environment');
  }

  let activeWorkspace = 1;
  let overviewWorkspaceId = 1;
  let focusedKbdIndex = 0;
  let realClients = [];
  let filterSearchText = '';
  let lastSchemeMtime = 0;

  const workspaceGridEl = document.getElementById('workspace-grid');
  const activeWsInfoEl = document.getElementById('active-ws-info');
  const searchInput = document.getElementById('search-input');

  // Convert Hex color string to RGB format for CSS rgba
  function hexToRgb(hex) {
    hex = (hex || '').replace('#', '').trim();
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    const num = parseInt(hex, 16);
    if (isNaN(num)) return '30, 30, 40';
    return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
  }

  // Apply scheme color palette to all CSS custom properties
  function applySchemeColours(c) {
    if (!c) return;
    const ensureHash = h => (h || '').startsWith('#') ? h : `#${h}`;
    const cleanHex = h => (h || '').replace('#', '');

    const bgRgb = hexToRgb(cleanHex(c.background || c.surface || '130c0c'));
    const cardRgb = hexToRgb(cleanHex(c.surfaceContainer || '211717'));
    const hoverRgb = hexToRgb(cleanHex(c.surfaceContainerHigh || '281d1c'));
    const winRgb = hexToRgb(cleanHex(c.surfaceContainerHighest || '302222'));
    const tagRgb = hexToRgb(cleanHex(c.surfaceContainerLow || '1a1111'));
    const outlineRgb = hexToRgb(cleanHex(c.outline || '847170'));

    const primaryHex = ensureHash(c.primary || 'f8b6b4');
    const secondaryHex = ensureHash(c.secondary || 'e6bdbb');
    const containerHex = ensureHash(c.primaryContainer || '764544');
    const onContainerHex = ensureHash(c.onPrimaryContainer || 'ffdbd9');
    const textHex = ensureHash(c.onSurface || 'f8e0df');
    const mutedHex = ensureHash(c.onSurfaceVariant || 'bca6a5');

    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--color-panel-bg', `rgba(${bgRgb}, 0.78)`);
    rootStyle.setProperty('--color-card-bg', `rgba(${cardRgb}, 0.65)`);
    rootStyle.setProperty('--color-card-hover', `rgba(${hoverRgb}, 0.85)`);
    rootStyle.setProperty('--color-window-bg', `rgba(${winRgb}, 0.85)`);
    rootStyle.setProperty('--color-tag-bg', `rgba(${tagRgb}, 0.7)`);
    rootStyle.setProperty('--color-border', `rgba(${outlineRgb}, 0.35)`);
    rootStyle.setProperty('--color-border-glow', primaryHex);
    rootStyle.setProperty('--accent-primary', primaryHex);
    rootStyle.setProperty('--accent-secondary', secondaryHex);
    rootStyle.setProperty('--accent-container', containerHex);
    rootStyle.setProperty('--on-accent-container', onContainerHex);
    rootStyle.setProperty('--text-main', textHex);
    rootStyle.setProperty('--text-muted', mutedHex);
  }

  // Auto-adapt palette from Caelestia pywal scheme.json asynchronously
  function loadCaelestiaScheme() {
    if (!fs || !os) return;
    const schemePath = `${os.homedir()}/.local/state/caelestia/scheme.json`;
    fs.readFile(schemePath, 'utf8', (err, raw) => {
      if (!err && raw) {
        try {
          const data = JSON.parse(raw);
          if (data && data.colours) {
            applySchemeColours(data.colours);
          }
        } catch(e) {}
      }
    });
  }

  // Watch directory asynchronously without blocking main thread polling
  function setupSchemeWatcher() {
    if (!fs || !os) return;
    const stateDir = `${os.homedir()}/.local/state/caelestia`;

    loadCaelestiaScheme();

    try {
      if (fs.existsSync(stateDir)) {
        fs.watch(stateDir, (eventType, filename) => {
          if (!filename || filename.includes('scheme')) {
            setTimeout(loadCaelestiaScheme, 50);
          }
        });
      }
    } catch(e) {}
  }

  let isFetchingState = false;

  // Fetch real Hyprland state & detect EXACT workspace where the Overview overlay window is located!
  function fetchHyprlandState() {
    if (!execCmd) {
      renderGrid();
      return;
    }

    if (isFetchingState) return;
    isFetchingState = true;

    loadCaelestiaScheme();

    // 1. Active Workspace
    execCmd('hyprctl activeworkspace -j', (err, stdout) => {
      if (!err && stdout) {
        try {
          const wsData = JSON.parse(stdout);
          if (wsData && wsData.id) {
            activeWorkspace = Number(wsData.id);
            overviewWorkspaceId = activeWorkspace;
          }
        } catch(e) {}
      }

      // 2. Open Windows / Clients -> Find Overview App's EXACT workspace location!
      execCmd('hyprctl clients -j', (errClients, stdoutClients) => {
        isFetchingState = false;
        if (!errClients && stdoutClients) {
          try {
            realClients = JSON.parse(stdoutClients);
            const overviewClient = realClients.find(c => 
              (c.class && c.class.includes('workspace-matrix')) ||
              (c.title && c.title.includes('HyprSpace Matrix')) || 
              (c.class && c.class.includes('electron'))
            );
            if (overviewClient && overviewClient.workspace && overviewClient.workspace.id) {
              overviewWorkspaceId = Number(overviewClient.workspace.id);
            }
          } catch(e) {}
        }
        renderGrid();
      });
    });
  }

  // Switch workspace on desktop via Caelestia Hyprland Lua dispatch (integer workspace ID) & close overlay
  function switchWorkspace(wsId) {
    const wsNum = Number(wsId);
    activeWorkspace = wsNum;
    overviewWorkspaceId = wsNum;
    focusedKbdIndex = wsNum - 1;
    renderGrid();

    if (execCmd) {
      execCmd(`hyprctl dispatch 'hl.dsp.focus({ workspace = ${wsNum} })'`, () => {
        closeOverlay();
      });
    } else {
      renderGrid();
    }
  }

  // Focus specific window application & close overlay
  function focusWindow(address) {
    if (execCmd) {
      execCmd(`hyprctl dispatch 'hl.dsp.focus({ window = "address:${address}" })'`, () => {
        closeOverlay();
      });
    }
  }

  // Move window to workspace:
  // - If moving normal app (Firefox, Terminal, etc.): Move SILENTLY (follow = false), stay on current workspace.
  // - If moving WORKSPACE OVERVIEW ITSELF: Move and AUTOMATICALLY FOLLOW user to target workspace!
  function moveWindowToWorkspace(address, toWsId) {
    const wsNum = Number(toWsId);

    const overviewClient = realClients.find(c => 
      (c.title && c.title.includes('HyprSpace Matrix')) || 
      (c.class && c.class.includes('workspace-matrix')) ||
      (c.class && c.class.includes('electron'))
    );

    const isOverviewWindow = (overviewClient && overviewClient.address === address);

    if (execCmd) {
      if (isOverviewWindow) {
        // Exclusively disable workspace swipe animation during overview move to eliminate flicker swap, then restore
        execCmd(`hyprctl eval 'hl.animation({ leaf = "workspaces", enabled = false, speed = 5, bezier = "standard" })'`, () => {
          execCmd(`hyprctl dispatch 'hl.dsp.window.move({ workspace = ${wsNum}, window = "address:${address}", follow = true })'`, () => {
            execCmd(`hyprctl eval 'hl.animation({ leaf = "workspaces", enabled = true, speed = 5, bezier = "standard" })'`, () => {
              activeWorkspace = wsNum;
              overviewWorkspaceId = wsNum;
              fetchHyprlandState();
            });
          });
        });
      } else {
        // Move normal app silently (follow = false), stay on current workspace!
        execCmd(`hyprctl dispatch 'hl.dsp.window.move({ workspace = ${wsNum}, window = "address:${address}", follow = false })'`, () => {
          fetchHyprlandState();
        });
      }
    }
  }

  // Close overlay process
  function closeOverlay() {
    if (execCmd) {
      execCmd('pkill -f "electron.*workspace-matrix-preview"');
    }
  }

  // Get real desktop application icon path from system icon theme (Papirus)
  function getAppIconSrc(winClass, winInitialClass, winTitle) {
    const cls = ((winClass || '') + ' ' + (winInitialClass || '')).toLowerCase().trim();
    const title = (winTitle || '').toLowerCase().trim();

    const iconMap = {
      'firefox': '/usr/share/icons/Papirus/48x48/apps/firefox.svg',
      'zen-browser': '/usr/share/icons/Papirus/48x48/apps/zen-browser.svg',
      'chrome': '/usr/share/icons/Papirus/48x48/apps/google-chrome.svg',
      'google-chrome': '/usr/share/icons/Papirus/48x48/apps/google-chrome.svg',
      'brave': '/usr/share/icons/Papirus/48x48/apps/brave.svg',
      'foot': '/usr/share/icons/Papirus/48x48/apps/foot.svg',
      'kitty': '/usr/share/icons/Papirus/48x48/apps/kitty.svg',
      'alacritty': '/usr/share/icons/Papirus/48x48/apps/alacritty.svg',
      'wezterm': '/usr/share/icons/Papirus/48x48/apps/wezterm.svg',
      'terminal': '/usr/share/icons/Papirus/48x48/apps/utilities-terminal.svg',
      'code': '/usr/share/icons/Papirus/48x48/apps/visual-studio-code.svg',
      'vscode': '/usr/share/icons/Papirus/48x48/apps/visual-studio-code.svg',
      'spotify': '/usr/share/icons/Papirus/48x48/apps/spotify.svg',
      'discord': '/usr/share/icons/Papirus/48x48/apps/discord.svg',
      'vesktop': '/usr/share/icons/Papirus/48x48/apps/vesktop.svg',
      'telegram': '/usr/share/icons/Papirus/48x48/apps/telegram.svg',
      'obsidian': '/usr/share/icons/Papirus/48x48/apps/obsidian.svg',
      'thunar': '/usr/share/icons/Papirus/48x48/apps/thunar.svg',
      'nautilus': '/usr/share/icons/Papirus/48x48/apps/nautilus.svg',
      'steam': '/usr/share/icons/Papirus/48x48/apps/steam.svg',
      'mpv': '/usr/share/icons/Papirus/48x48/apps/mpv.svg',
      'vlc': '/usr/share/icons/Papirus/48x48/apps/vlc.svg',
      'gimp': '/usr/share/icons/Papirus/48x48/apps/gimp.svg',
      'inkscape': '/usr/share/icons/Papirus/48x48/apps/inkscape.svg',
      'workspace-matrix-overlay': '/usr/share/icons/Papirus/48x48/apps/electron.svg'
    };

    for (const [key, iconPath] of Object.entries(iconMap)) {
      if (cls.includes(key) || title.includes(key)) {
        return iconPath;
      }
    }

    return '/usr/share/icons/Papirus/48x48/apps/application-default-icon.svg';
  }

  // Render 3x3 Grid
  function renderGrid() {
    workspaceGridEl.innerHTML = '';
    activeWsInfoEl.textContent = `Workspace ${overviewWorkspaceId} Active`;

    for (let wsId = 1; wsId <= 9; wsId++) {
      const idx = wsId - 1;
      const isActive = (Number(wsId) === Number(overviewWorkspaceId));
      const card = document.createElement('div');
      card.className = `workspace-card ${isActive ? 'active' : ''} ${idx === focusedKbdIndex ? 'focused-kbd' : ''}`;
      card.dataset.wsId = wsId;

      // Filter real open windows for this workspace
      const windowsInWs = realClients.filter(c => {
        if (!c.workspace || Number(c.workspace.id) !== wsId) return false;
        if (!filterSearchText) return true;
        const titleMatch = (c.title || '').toLowerCase().includes(filterSearchText.toLowerCase());
        const classMatch = (c.class || '').toLowerCase().includes(filterSearchText.toLowerCase());
        return titleMatch || classMatch;
      });

      // Header Tag
      const header = document.createElement('div');
      header.className = 'ws-header';
      header.innerHTML = `<span class="ws-tag">WS ${wsId}</span>`;

      // Numeric Watermark
      const watermark = document.createElement('div');
      watermark.className = 'ws-number-watermark';
      watermark.textContent = wsId;

      // Window List Container
      const winGrid = document.createElement('div');
      winGrid.className = 'window-grid';

      windowsInWs.forEach(win => {
        const winEl = document.createElement('div');
        winEl.className = 'window-item';
        winEl.draggable = true;
        winEl.dataset.address = win.address;

        const iconSrc = getAppIconSrc(win.class, win.initialClass, win.title);

        winEl.innerHTML = `
          <div class="window-titlebar">
            <img src="${iconSrc}" class="app-icon-img" alt="icon" onerror="this.src='/usr/share/icons/Papirus/48x48/apps/application-default-icon.svg'" />
            <span>${win.title || win.class || 'Window'}</span>
          </div>
        `;

        // Click window item -> Focus window app directly & switch
        winEl.addEventListener('click', (e) => {
          e.stopPropagation();
          focusWindow(win.address);
        });

        // Pure Drag & Drop Mechanics
        winEl.addEventListener('dragstart', (e) => {
          e.stopPropagation();
          e.dataTransfer.setData('text/plain', JSON.stringify({ address: win.address, sourceWs: wsId }));
          winEl.style.opacity = '0.4';
        });

        winEl.addEventListener('dragend', (e) => {
          e.stopPropagation();
          winEl.style.opacity = '1';
        });

        winGrid.appendChild(winEl);
      });

      card.appendChild(header);
      card.appendChild(watermark);
      card.appendChild(winGrid);

      // Card Click -> Explicitly Switch workspace & bring user to that workspace!
      card.addEventListener('click', () => {
        switchWorkspace(wsId);
      });

      // Drag & drop handlers for workspace tile
      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        card.style.borderColor = 'var(--accent-primary)';
      });

      card.addEventListener('dragleave', () => {
        card.style.borderColor = isActive ? 'var(--accent-primary)' : 'var(--color-border)';
      });

      card.addEventListener('drop', (e) => {
        e.preventDefault();
        card.style.borderColor = isActive ? 'var(--accent-primary)' : 'var(--color-border)';
        try {
          const raw = e.dataTransfer.getData('text/plain');
          if (raw) {
            const data = JSON.parse(raw);
            if (data && data.address && Number(data.sourceWs) !== wsId) {
              moveWindowToWorkspace(data.address, wsId);
            }
          }
        } catch(err) {
          console.error(err);
        }
      });

      workspaceGridEl.appendChild(card);
    }

    if (window.lucide) window.lucide.createIcons();
  }

  // Search filter
  searchInput.addEventListener('input', (e) => {
    filterSearchText = e.target.value;
    renderGrid();
  });

  // Keyboard Navigation
  window.addEventListener('keydown', (e) => {
    if (document.activeElement === searchInput) {
      if (e.key === 'Escape') searchInput.blur();
      return;
    }

    if (e.key === 'Escape') {
      closeOverlay();
      return;
    }

    // Keys 1..9 -> Explicit Workspace Switch & Bring User to Target WS
    if (e.key >= '1' && e.key <= '9') {
      const targetWs = parseInt(e.key, 10);
      switchWorkspace(targetWs);
      return;
    }

    // Arrow keys
    if (e.key === 'ArrowRight') {
      focusedKbdIndex = (focusedKbdIndex + 1) % 9;
      renderGrid();
    } else if (e.key === 'ArrowLeft') {
      focusedKbdIndex = (focusedKbdIndex - 1 + 9) % 9;
      renderGrid();
    } else if (e.key === 'ArrowDown') {
      focusedKbdIndex = (focusedKbdIndex + 3) % 9;
      renderGrid();
    } else if (e.key === 'ArrowUp') {
      focusedKbdIndex = (focusedKbdIndex - 3 + 9) % 9;
      renderGrid();
    } else if (e.key === 'Enter') {
      switchWorkspace(focusedKbdIndex + 1);
    }
  });

  // Initialize
  setupSchemeWatcher();
  fetchHyprlandState();
});
