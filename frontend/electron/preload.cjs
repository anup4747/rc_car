const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("controller", {
  sendCommand: (command) => ipcRenderer.invoke("controller:command", command),
  onEvent: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on("controller:event", listener);
    return () => ipcRenderer.removeListener("controller:event", listener);
  }
});
