const { app, BrowserWindow, ipcMain } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");

const allowedCommands = new Set([
  "FORWARD",
  "BACKWARD",
  "LEFT",
  "RIGHT",
  "STOP"
]);

let mainWindow;
let pythonProcess;
let stdoutBuffer = "";
let quitRequested = false;
let allowQuit = false;
const pendingEvents = new Map();

function sendToWindow(event) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    pendingEvents.set(event.type, event);
    if (mainWindow.webContents.isLoading()) {
      return;
    }
    mainWindow.webContents.send("controller:event", event);
  }
}

function writeToPython(message) {
  if (!pythonProcess || !pythonProcess.stdin.writable) {
    throw new Error("Python MQTT backend is not running");
  }

  pythonProcess.stdin.write(`${JSON.stringify(message)}\n`);
}

function startPythonBackend() {
  const python = process.env.PYTHON
    || (process.platform === "win32" ? "python" : "python3");
  const scriptPath = path.join(app.getAppPath(), "main.py");

  pythonProcess = spawn(python, [scriptPath, "--mqtt-backend"], {
    cwd: app.getAppPath(),
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true
  });

  pythonProcess.stdout.setEncoding("utf8");
  pythonProcess.stdout.on("data", (chunk) => {
    stdoutBuffer += chunk;
    const lines = stdoutBuffer.split(/\r?\n/);
    stdoutBuffer = lines.pop();

    for (const line of lines) {
      if (!line.trim()) {
        continue;
      }

      try {
        sendToWindow(JSON.parse(line));
      } catch (error) {
        sendToWindow({
          type: "error",
          message: `Invalid response from Python backend: ${error.message}`
        });
      }
    }
  });

  pythonProcess.stderr.setEncoding("utf8");
  pythonProcess.stderr.on("data", (chunk) => {
    console.error(`[Python backend] ${chunk.trimEnd()}`);
  });

  pythonProcess.on("error", (error) => {
    sendToWindow({
      type: "error",
      message: `Could not start Python: ${error.message}`
    });
  });

  pythonProcess.on("close", (code) => {
    pythonProcess = null;
    sendToWindow({
      type: "backend-exit",
      message: `Python MQTT backend stopped${code === 0 ? "" : ` (exit code ${code})`}`
    });

    if (quitRequested) {
      allowQuit = true;
      app.quit();
    }
  });
}

function requestQuit() {
  if (quitRequested) {
    return;
  }

  quitRequested = true;
  if (pythonProcess) {
    try {
      writeToPython({ type: "shutdown" });
    } catch (error) {
      console.error(`Could not stop Python backend cleanly: ${error.message}`);
      pythonProcess.kill();
    }
  } else {
    allowQuit = true;
    app.quit();
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 980,
    minHeight: 680,
    backgroundColor: "#08090b",
    title: "RC // Crawler",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, "..", "ui", "index.html"));
  mainWindow.webContents.once("did-finish-load", () => {
    for (const event of pendingEvents.values()) {
      mainWindow.webContents.send("controller:event", event);
    }
    pendingEvents.clear();
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
  mainWindow.on("close", (event) => {
    if (!allowQuit) {
      event.preventDefault();
      requestQuit();
    }
  });
}

ipcMain.handle("controller:command", (event, command) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) {
    throw new Error("Command sender is not the controller window");
  }
  if (!allowedCommands.has(command)) {
    throw new Error("Unsupported vehicle command");
  }

  writeToPython({ type: "command", command });
  return true;
});

app.on("before-quit", (event) => {
  if (!allowQuit) {
    event.preventDefault();
    requestQuit();
  }
});

app.whenReady().then(() => {
  startPythonBackend();
  createWindow();
});
