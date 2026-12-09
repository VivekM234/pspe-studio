import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('desktopAPI', {
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  onMaximizedChange: (cb: (maximized: boolean) => void) => {
    const listener = (_evt: Electron.IpcRendererEvent, maximized: boolean) => cb(maximized);
    ipcRenderer.on('window:maximized', listener);
    return () => ipcRenderer.removeListener('window:maximized', listener);
  },

  openFiles: (filters?: Array<{ name: string; extensions: string[] }>) =>
    ipcRenderer.invoke('dialog:openFiles', filters),
  saveFile: (defaultName: string, filters?: Array<{ name: string; extensions: string[] }>) =>
    ipcRenderer.invoke('dialog:saveFile', defaultName, filters),
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),

  readBuffer: (filePath: string) => ipcRenderer.invoke('fs:readBuffer', filePath),
  writeBuffer: (filePath: string, data: ArrayBuffer) =>
    ipcRenderer.invoke('fs:writeBuffer', filePath, data),
  listFolderImages: (folderPath: string) => ipcRenderer.invoke('fs:listFolderImages', folderPath),

  getRecentFiles: () => ipcRenderer.invoke('fs:getRecentFiles'),
  addRecentFile: (filePath: string) => ipcRenderer.invoke('fs:addRecentFile', filePath),

  saveSnapshot: (docName: string, psdBuffer: ArrayBuffer) =>
    ipcRenderer.invoke('fs:saveSnapshot', docName, psdBuffer),
  listSnapshots: () => ipcRenderer.invoke('fs:listSnapshots'),
  deleteSnapshot: (id: string) => ipcRenderer.invoke('fs:deleteSnapshot', id),

  listAssets: () => ipcRenderer.invoke('fs:listAssets'),
  importAsset: (sourcePath: string) => ipcRenderer.invoke('fs:importAsset', sourcePath),
});
