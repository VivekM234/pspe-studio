export interface RecentFileEntry {
  path: string;
  name: string;
  lastOpened: number;
  sizeBytes: number;
}

export interface SnapshotEntry {
  id: string;
  docName: string;
  timestamp: number;
  psdPath: string;
  sizeBytes: number;
}

export interface AssetEntry {
  id: string;
  name: string;
  ext: string;
  category: 'brush' | 'pattern' | 'gradient' | 'font' | 'vector' | 'lut';
  path: string;
  sizeBytes: number;
}

export interface FileFilter {
  name: string;
  extensions: string[];
}

export interface DesktopAPI {
  minimize: () => Promise<void>;
  maximize: () => Promise<boolean>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (cb: (maximized: boolean) => void) => () => void;

  openFiles: (filters?: FileFilter[]) => Promise<string[]>;
  saveFile: (defaultName: string, filters?: FileFilter[]) => Promise<string | null>;
  selectFolder: () => Promise<string | null>;

  readBuffer: (filePath: string) => Promise<ArrayBuffer>;
  writeBuffer: (filePath: string, data: ArrayBuffer) => Promise<boolean>;
  listFolderImages: (folderPath: string) => Promise<string[]>;

  getRecentFiles: () => Promise<RecentFileEntry[]>;
  addRecentFile: (filePath: string) => Promise<RecentFileEntry[]>;

  saveSnapshot: (docName: string, psdBuffer: ArrayBuffer) => Promise<SnapshotEntry[]>;
  listSnapshots: () => Promise<SnapshotEntry[]>;
  deleteSnapshot: (id: string) => Promise<SnapshotEntry[]>;

  listAssets: () => Promise<AssetEntry[]>;
  importAsset: (sourcePath: string) => Promise<string>;
}

declare global {
  interface Window {
    desktopAPI?: DesktopAPI;
  }
}
