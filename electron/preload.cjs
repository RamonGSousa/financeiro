/* Preload em CommonJS: mais compatível com Electron + empacotamento (evita falha silenciosa com .mjs + sandbox). */
const { contextBridge, ipcRenderer } = require("electron");

try {
  // fix: API exposta só via contextBridge (segurança); canais alinhados a ipcMain.handle em main.mjs
  contextBridge.exposeInMainWorld("financeDesktop", {
    loadAppData: () => ipcRenderer.invoke("finance:loadAppData"),
    saveAppData: (data) => ipcRenderer.invoke("finance:saveAppData", data),
    resetAppData: () => ipcRenderer.invoke("finance:resetAppData"),
    getStorageInfo: () => ipcRenderer.invoke("finance:getStorageInfo"),
  });
} catch (e) {
  // Sem contextBridge o renderer não terá API; o processo principal registra em stderr ao iniciar.
  console.error("[preload] falha ao expor financeDesktop:", e);
}
