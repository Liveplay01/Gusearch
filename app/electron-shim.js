// Electron shim that works both inside electron and in Node.js
// Inside electron: uses the real electron modules
// In Node.js (tests): provides minimal mocks

const isElectron = typeof process !== 'undefined' && !!process.type;

if (isElectron) {
  // Running inside electron - the real modules are available via require('electron')
  // But the castlabs package breaks this, so we need to access them differently
  // Electron registers its modules internally - we can try to get them from the module cache
  try {
    const Module = require('module');
    // Try to find electron's internal module
    for (const [key, mod] of Object.entries(Module._cache || {})) {
      if (mod.exports && mod.exports.app && mod.exports.BrowserWindow) {
        module.exports = mod.exports;
        break;
      }
    }
    // Fallback: try require directly (electron patches require)
    if (!module.exports) {
      module.exports = require('electron');
    }
  } catch (e) {
    console.warn('electron-shim: could not load real electron modules:', e.message);
    module.exports = createMockElectron();
  }
} else {
  // Running in Node.js - provide mocks
  module.exports = createMockElectron();
}

function createMockElectron() {
  const EventEmitter = require('events');
  
  class MockApp extends EventEmitter {
    constructor() {
      super();
      this.isPackaged = false;
      this.isReady = () => true;
      this.getPath = (name) => {
        const paths = {
          userData: require('path').join(require('os').tmpdir(), 'Gusearch'),
          appData: require('path').join(require('os').tmpdir(), 'Gusearch'),
          downloads: require('path').join(require('os').tmpdir(), 'Downloads'),
        };
        return paths[name] || '/tmp';
      };
      this.getVersion = () => '0.1.0';
      this.setPath = () => {};
      this.setAppUserModelId = () => {};
      this.commandLine = { appendSwitch: () => {} };
      this.requestSingleInstanceLock = () => true;
      this.on = () => {};
      this.quit = () => {};
      this.exit = () => {};
      this.relaunch = () => {};
      this.setAsDefaultProtocolClient = () => {};
      this.isDefaultProtocolClient = () => false;
      this.userAgentFallback = '';
    }
  }
  
  class MockBrowserWindow extends EventEmitter {
    constructor() {
      super();
      this.isDestroyed = () => false;
      this.isMinimized = () => false;
      this.isMaximized = () => false;
      this.isFullScreen = () => false;
      this.isVisible = () => true;
      this.isFocused = () => true;
      this.getBounds = () => ({ x: 0, y: 0, width: 800, height: 600 });
      this.getContentBounds = () => ({ x: 0, y: 0, width: 800, height: 600 });
      this.getNormalBounds = () => ({ x: 0, y: 0, width: 800, height: 600 });
      this.setBounds = () => {};
      this.setSize = () => {};
      this.setPosition = () => {};
      this.center = () => {};
      this.show = () => {};
      this.hide = () => {};
      this.close = () => {};
      this.focus = () => {};
      this.minimize = () => {};
      this.maximize = () => {};
      this.unmaximize = () => {};
      this.setFullScreen = () => {};
      this.setTitle = () => {};
      this.setIcon = () => {};
      this.setAlwaysOnTop = () => {};
      this.isAlwaysOnTop = () => false;
      this.setMenu = () => {};
      this.setAutoHideMenuBar = () => {};
      this.loadURL = () => Promise.resolve();
      this.loadFile = () => Promise.resolve();
      this.webContents = {
        send: () => {},
        executeJavaScript: () => Promise.resolve(),
        on: () => {},
        once: () => {},
        isDestroyed: () => false,
        getURL: () => 'about:blank',
        getTitle: () => '',
        session: { cookies: { flushStore: () => Promise.resolve() } },
        mainFrame: { framesInSubtree: [] },
      };
    }
  }
  
  class MockSession extends EventEmitter {
    constructor() {
      super();
      this.setUserAgent = () => {};
      this.registerPreloadScript = () => {};
      this.setPermissionRequestHandler = () => {};
      this.setPermissionCheckHandler = () => {};
      this.setProxy = () => Promise.resolve();
      this.closeAllConnections = () => Promise.resolve();
      this.cookies = { flushStore: () => Promise.resolve() };
      this.clearStorageData = () => Promise.resolve();
      this.clearCache = () => Promise.resolve();
    }
    static fromPartition() { return new MockSession(); }
    static get defaultSession() { return new MockSession(); }
  }
  
  class MockWebContentsView extends EventEmitter {
    constructor() {
      super();
      this.webContents = {
        send: () => {},
        executeJavaScript: () => Promise.resolve(),
        on: () => {},
        once: () => {},
        isDestroyed: () => false,
        getURL: () => 'about:blank',
        session: { cookies: { flushStore: () => Promise.resolve() } },
      };
    }
  }
  
  class MockMenu extends EventEmitter {
    static buildFromTemplate() { return new MockMenu(); }
    static get Menu() { return MockMenu; }
    popup() {}
    closePopup() {}
    append() {}
  }
  
  class MockDialog {
    static showOpenDialog() { return Promise.resolve({ canceled: true, filePaths: [] }); }
    static showSaveDialog() { return Promise.resolve({ canceled: true }); }
    static showMessageBox() { return Promise.resolve({ response: 0 }); }
    static showErrorBox() {}
  }
  
  class MockClipboard {
    writeText() {}
    readText() { return ''; }
    write() {}
  }
  
  class MockShell {
    openExternal() { return Promise.resolve(); }
    showItemInFolder() {}
    openPath() {}
  }
  
  class MockNativeImage {
    static createFromPath() { return new MockNativeImage(); }
    isEmpty() { return true; }
    toPNG() { return Buffer.from([]); }
  }
  
  class MockNativeTheme {
    shouldUseDarkColors = false;
    themeSource = 'system';
    on() {}
  }
  
  class MockScreen {
    getPrimaryDisplay() { return { workAreaSize: { width: 1920, height: 1080 } }; }
    getDisplayMatching() { return { workArea: { x: 0, y: 0, width: 1920, height: 1080 } }; }
    getCursorScreenPoint() { return { x: 0, y: 0 }; }
    getDisplayNearestPoint() { return { workArea: { x: 0, y: 0, width: 1920, height: 1080 } }; }
  }
  
  class MockGlobalShortcut {
    register() { return true; }
    unregister() {}
    unregisterAll() {}
    isRegistered() { return false; }
  }
  
  class MockProtocol {
    registerSchemesAsPrivileged() {}
  }
  
  class MockNet {
    fetch() { return Promise.resolve({ ok: true, json: () => Promise.resolve({}), text: () => Promise.resolve('') }); }
  }
  
  class MockSafeStorage {
    isAsyncEncryptionAvailable() { return Promise.resolve(true); }
    encryptStringAsync() { return Promise.resolve(Buffer.from('')); }
    decryptStringAsync() { return Promise.resolve({ result: '' }); }
  }
  
  class MockPowerMonitor {
    getSystemIdleTime() { return 0; }
    on() {}
  }
  
  class MockDesktopCapturer {
    static getSources() { return Promise.resolve([]); }
  }
  
  return {
    app: new MockApp(),
    BrowserWindow: MockBrowserWindow,
    BaseWindow: MockBrowserWindow,
    session: { fromPartition: () => new MockSession(), defaultSession: new MockSession(), Session: MockSession },
    WebContentsView: MockWebContentsView,
    Menu: MockMenu,
    dialog: MockDialog,
    clipboard: new MockClipboard(),
    shell: new MockShell(),
    nativeImage: MockNativeImage,
    nativeTheme: new MockNativeTheme(),
    screen: new MockScreen(),
    globalShortcut: new MockGlobalShortcut(),
    protocol: new MockProtocol(),
    net: new MockNet(),
    safeStorage: new MockSafeStorage(),
    powerMonitor: new MockPowerMonitor(),
    desktopCapturer: MockDesktopCapturer,
    ipcMain: new EventEmitter(),
    webContents: {
      getAllWebContents: () => [],
      getFocusedWebContents: () => null,
      fromId: () => null,
    },
    webFrameMain: { fromId: () => null },
    contextBridge: { executeInMainWorld: () => {}, exposeInMainWorld: () => {} },
    ipcRenderer: { invoke: () => Promise.resolve(), on: () => {}, send: () => {}, sendSync: () => {} },
    webFrame: { insertCSS: () => {}, executeJavaScript: () => Promise.resolve() },
  };
}