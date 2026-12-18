// Deliberately tiny bridge: firmware and recovery commands stay in the trusted
// Electron main process, and the renderer cannot execute arbitrary programs.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("FM1Desktop", {
  openFlasher: () => ipcRenderer.invoke("fm1:open-flasher"),
  usbCheck: () => ipcRenderer.invoke("fm1:usb-check"),
  repairFm1Usb: (opts) => ipcRenderer.invoke("fm1:usb-repair", opts || {}),
  // expected = { sha256, product } catalog pin; main re-validates the bytes against it before writing.
  recoveryStart: (bytes, expected) => ipcRenderer.invoke("fm1:recovery-start", { bytes, expected }),
  recoveryStatus: () => ipcRenderer.invoke("fm1:recovery-status"),
  // Native download-mode recovery is Windows-only; the renderer reads this to not strand a unit in
  // ROM mode on an unsupported platform.
  platform: process.platform,
  fetchFirmware: (url) => ipcRenderer.invoke("fm1:fetch-firmware", url),
  checkUpdates: () => ipcRenderer.invoke("fm1:check-updates"),
  setPowerActive: (on) => ipcRenderer.invoke("fm1:power-active", !!on),
  setInstallActive: (on) => ipcRenderer.invoke("fm1:install-active", !!on),
  // App-wide "do not restart" lock while any firmware write is in progress.
  flashBusy: (on) => ipcRenderer.send("fm1:flash-busy", !!on),
  // One-shot: Tape → Mic → Feed confirm arms mic permission for the next prompt only.
  allowMicOnce: () => ipcRenderer.invoke("fm1:allow-mic-once"),
});
