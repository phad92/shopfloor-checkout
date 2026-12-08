const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("posDesktop", {
  isDesktop: true,
  listPrinters: () => ipcRenderer.invoke("pos:list-printers"),
  printReceipt: (input) => ipcRenderer.invoke("pos:print-receipt", input),
  openDrawer: (printerName) => ipcRenderer.invoke("pos:open-drawer", printerName),
});
