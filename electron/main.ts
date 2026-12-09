import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as path from 'node:path';

interface RecentFileEntry {
  path: string;
  name: string;
  lastOpened: number;
  sizeBytes: number;
}

interface SnapshotEntry {
  id: string;
  docName: string;
  timestamp: number;
  psdPath: string;
  sizeBytes: number;
}

interface AssetEntry {
  id: string;
  name: string;
  ext: string;
  category: 'brush' | 'pattern' | 'gradient' | 'font' | 'vector' | 'lut';
  path: string;
  sizeBytes: number;
}

let mainWindow: BrowserWindow | null = null;
let staticServer: http.Server | null = null;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function startDistServer(distDir: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const relPath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      let filePath = path.join(distDir, relPath);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      staticServer = server;
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        resolve(`http://127.0.0.1:${addr.port}`);
      } else {
        reject(new Error('Failed to bind local dist server'));
      }
    });
  });
}

function getDataDir(sub?: string): string {
  const base = app.getPath('userData');
  const target = sub ? path.join(base, sub) : base;
  if (!fs.existsSync(target)) {
    fs.mkdirSync(target, { recursive: true });
  }
  return target;
}

function getRecentFilesPath(): string {
  return path.join(getDataDir(), 'recent-files.json');
}

function readRecentFiles(): RecentFileEntry[] {
  const filePath = getRecentFilesPath();
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRecentFiles(entries: RecentFileEntry[]): void {
  fs.writeFileSync(getRecentFilesPath(), JSON.stringify(entries.slice(0, 24), null, 2), 'utf-8');
}

function classifyAssetCategory(ext: string): AssetEntry['category'] {
  switch (ext.toLowerCase()) {
    case '.abr':
      return 'brush';
    case '.pat':
      return 'pattern';
    case '.grd':
      return 'gradient';
    case '.ttf':
    case '.otf':
    case '.woff':
    case '.woff2':
      return 'font';
    case '.cube':
    case '.3dl':
      return 'lut';
    default:
      return 'vector';
  }
}

async function createWindow(): Promise<void> {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    frame: false,
    show: true,
    backgroundColor: '#1e1e1e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });

  const devArg = process.argv.find((a) => a.startsWith('--dev-url='));
  const devUrl = process.env.VITE_DEV_SERVER_URL || (devArg ? devArg.slice('--dev-url='.length) : '');
  if (!app.isPackaged && devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    const distUrl = await startDistServer(path.join(__dirname, '../dist'));
    await mainWindow.loadURL(distUrl);
  }
  mainWindow.show();
  mainWindow.focus();

  mainWindow.on('maximize', () => mainWindow?.webContents.send('window:maximized', true));
  mainWindow.on('unmaximize', () => mainWindow?.webContents.send('window:maximized', false));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });
  ipcMain.handle('window:close', () => mainWindow?.close());
  ipcMain.handle('window:isMaximized', () => mainWindow?.isMaximized() ?? false);

  ipcMain.handle('dialog:openFiles', async (_evt, filters?: Electron.FileFilter[]) => {
    if (!mainWindow) return [];
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile', 'multiSelections'],
      filters: filters ?? [
        {
          name: 'Images & Documents',
          extensions: ['psd', 'psb', 'png', 'jpg', 'jpeg', 'webp', 'svg', 'tiff', 'tif', 'gif', 'xcf', 'raw', 'dng'],
        },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    return res.canceled ? [] : res.filePaths;
  });

  ipcMain.handle('dialog:saveFile', async (_evt, defaultName: string, filters?: Electron.FileFilter[]) => {
    if (!mainWindow) return null;
    const res = await dialog.showSaveDialog(mainWindow, {
      defaultPath: defaultName,
      filters: filters ?? [
        { name: 'Photoshop Document', extensions: ['psd'] },
        { name: 'PNG Image', extensions: ['png'] },
        { name: 'JPEG Image', extensions: ['jpg', 'jpeg'] },
        { name: 'WebP Image', extensions: ['webp'] },
      ],
    });
    return res.canceled ? null : res.filePath ?? null;
  });

  ipcMain.handle('dialog:selectFolder', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory'],
    });
    return res.canceled ? null : res.filePaths[0] ?? null;
  });

  ipcMain.handle('fs:readBuffer', async (_evt, filePath: string) => {
    const buf = await fs.promises.readFile(filePath);
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  });

  ipcMain.handle('fs:writeBuffer', async (_evt, filePath: string, data: ArrayBuffer) => {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      await fs.promises.mkdir(dir, { recursive: true });
    }
    await fs.promises.writeFile(filePath, Buffer.from(data));
    return true;
  });

  ipcMain.handle('fs:listFolderImages', async (_evt, folderPath: string) => {
    const supported = new Set(['.psd', '.png', '.jpg', '.jpeg', '.webp', '.tif', '.tiff', '.svg']);
    const entries = await fs.promises.readdir(folderPath, { withFileTypes: true });
    return entries
      .filter((e) => e.isFile() && supported.has(path.extname(e.name).toLowerCase()))
      .map((e) => path.join(folderPath, e.name));
  });

  ipcMain.handle('fs:getRecentFiles', () => readRecentFiles());

  ipcMain.handle('fs:addRecentFile', async (_evt, filePath: string) => {
    const stat = fs.existsSync(filePath) ? await fs.promises.stat(filePath) : null;
    const entry: RecentFileEntry = {
      path: filePath,
      name: path.basename(filePath),
      lastOpened: Date.now(),
      sizeBytes: stat?.size ?? 0,
    };
    const filtered = readRecentFiles().filter((r) => r.path !== filePath);
    const updated = [entry, ...filtered];
    writeRecentFiles(updated);
    return updated;
  });

  ipcMain.handle('fs:saveSnapshot', async (_evt, docName: string, psdBuffer: ArrayBuffer) => {
    const snapshotsDir = getDataDir('snapshots');
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const safeName = docName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const psdPath = path.join(snapshotsDir, `${id}-${safeName}.psd`);
    await fs.promises.writeFile(psdPath, Buffer.from(psdBuffer));

    const metaPath = path.join(snapshotsDir, 'index.json');
    const existing: SnapshotEntry[] = fs.existsSync(metaPath)
      ? JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
      : [];
    const entry: SnapshotEntry = {
      id,
      docName,
      timestamp: Date.now(),
      psdPath,
      sizeBytes: psdBuffer.byteLength,
    };
    const next = [entry, ...existing].slice(0, 50);
    await fs.promises.writeFile(metaPath, JSON.stringify(next, null, 2), 'utf-8');
    return next;
  });

  ipcMain.handle('fs:listSnapshots', async () => {
    const metaPath = path.join(getDataDir('snapshots'), 'index.json');
    if (!fs.existsSync(metaPath)) return [];
    return JSON.parse(await fs.promises.readFile(metaPath, 'utf-8'));
  });

  ipcMain.handle('fs:deleteSnapshot', async (_evt, id: string) => {
    const snapshotsDir = getDataDir('snapshots');
    const metaPath = path.join(snapshotsDir, 'index.json');
    if (!fs.existsSync(metaPath)) return [];
    const existing: SnapshotEntry[] = JSON.parse(await fs.promises.readFile(metaPath, 'utf-8'));
    const target = existing.find((s) => s.id === id);
    if (target && fs.existsSync(target.psdPath)) {
      await fs.promises.unlink(target.psdPath);
    }
    const next = existing.filter((s) => s.id !== id);
    await fs.promises.writeFile(metaPath, JSON.stringify(next, null, 2), 'utf-8');
    return next;
  });

  ipcMain.handle('fs:listAssets', async () => {
    const assetsDir = getDataDir('assets');
    const entries = await fs.promises.readdir(assetsDir, { withFileTypes: true });
    const list: AssetEntry[] = [];
    for (const e of entries) {
      if (!e.isFile()) continue;
      const fullPath = path.join(assetsDir, e.name);
      const stat = await fs.promises.stat(fullPath);
      const ext = path.extname(e.name).toLowerCase();
      list.push({
        id: e.name,
        name: e.name,
        ext,
        category: classifyAssetCategory(ext),
        path: fullPath,
        sizeBytes: stat.size,
      });
    }
    return list;
  });

  ipcMain.handle('fs:importAsset', async (_evt, sourcePath: string) => {
    const assetsDir = getDataDir('assets');
    const destPath = path.join(assetsDir, path.basename(sourcePath));
    await fs.promises.copyFile(sourcePath, destPath);
    return destPath;
  });
}

app.whenReady().then(async () => {
  registerIpcHandlers();
  await createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on('window-all-closed', () => {
  staticServer?.close();
  if (process.platform !== 'darwin') app.quit();
});
