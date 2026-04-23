/**
 * Preload Script — bridge between Electron main process and React renderer.
 *
 * Uses contextBridge to safely expose the backend URL config
 * without giving the renderer full Node.js access.
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getConfig: () => ipcRenderer.invoke('get-config'),
});
