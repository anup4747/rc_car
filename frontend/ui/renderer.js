const brokerHost = "i1fdd95b.ala.asia-southeast1.emqxsl.com";
const brokerPort = 8883;
const commandTopic = "rc-car/command";
const movementCommands = new Set(["FORWARD", "BACKWARD", "LEFT", "RIGHT"]);
const keyCommands = {
  w: "FORWARD",
  arrowup: "FORWARD",
  s: "BACKWARD",
  arrowdown: "BACKWARD",
  a: "LEFT",
  arrowleft: "LEFT",
  d: "RIGHT",
  arrowright: "RIGHT",
  " ": "STOP"
};

const statusDot = document.getElementById("status-dot");
const connectionText = document.getElementById("connection-text");
const connectionMessage = document.getElementById("connection-message");
const activeCommand = document.getElementById("active-command");
const commandFeedback = document.getElementById("command-feedback");
const commandMeter = document.getElementById("command-meter-fill");
const eventLog = document.getElementById("event-log");
const logCount = document.getElementById("log-count");
let connected = false;
let eventCount = 0;
const pressedKeys = new Set();

document.getElementById("broker-host").textContent = brokerHost;
document.getElementById("broker-port").textContent = brokerPort;
document.getElementById("command-topic").textContent = commandTopic;
document.getElementById("topic-short").textContent = commandTopic;

function addLog(message, kind = "") {
  const emptyMessage = eventLog.querySelector(".log-empty");
  if (emptyMessage) {
    emptyMessage.remove();
  }

  const entry = document.createElement("div");
  entry.className = `log-entry ${kind}`.trim();
  const time = document.createElement("time");
  time.textContent = new Date().toLocaleTimeString();
  const text = document.createElement("span");
  text.textContent = message;
  entry.append(time, text);
  eventLog.prepend(entry);

  while (eventLog.children.length > 12) {
    eventLog.lastElementChild.remove();
  }

  eventCount += 1;
  logCount.textContent = `${String(eventCount).padStart(2, "0")} EVENTS`;
}

async function sendCommand(command) {
  if (!window.controller) {
    commandFeedback.textContent = "PREVIEW — COMMAND NOT SENT";
    return;
  }

  try {
    await window.controller.sendCommand(command);
  } catch (error) {
    commandFeedback.textContent = error.message.toUpperCase();
    addLog(error.message, "error");
  }
}

function displayCommand(command, sent, message) {
  activeCommand.textContent = command;
  commandFeedback.textContent = sent ? "COMMAND TRANSMITTED" : "LINK OFFLINE — NOT SENT";
  commandMeter.classList.toggle("active", sent && command !== "STOP");
  updateDriveButtons(command);
  addLog(message, sent ? "sent" : "error");
}

function updateDriveButtons(command) {
  const activeCommands = pressedKeys.size > 0
    ? new Set(Array.from(pressedKeys, (key) => keyCommands[key]))
    : new Set([command]);

  document.querySelectorAll(".drive-button").forEach((button) => {
    button.classList.toggle("is-active", activeCommands.has(button.dataset.command));
  });
}

function updateKeyDisplay(key, isPressed) {
  document.querySelectorAll("[data-key]").forEach((keyElement) => {
    if (keyElement.dataset.key === key) {
      keyElement.classList.toggle("is-pressed", isPressed);
    }
  });
}

function reflectInput(command) {
  activeCommand.textContent = command;
  commandFeedback.textContent = "LOCAL INPUT ACTIVE";
  commandMeter.classList.toggle("active", command !== "STOP");
  updateDriveButtons(command);
}

function handleBackendEvent(event) {
  if (event.type === "connection") {
    connected = event.connected;
    statusDot.classList.toggle("connected", connected);
    connectionText.textContent = connected ? "LINK ESTABLISHED" : "LINK OFFLINE";
    connectionMessage.textContent = event.message;
    document.getElementById("link-state").textContent = connected ? "ONLINE" : "OFFLINE";
    document.getElementById("ring-status").textContent = connected ? "LIVE" : "WAIT";
    document.querySelector(".link-ring").classList.toggle("connected", connected);
    addLog(event.message, connected ? "sent" : "error");
  } else if (event.type === "command") {
    displayCommand(event.command, event.sent, event.message);
  } else if (event.type === "error" || event.type === "backend-exit") {
    connectionMessage.textContent = event.message;
    addLog(event.message, "error");
  }
}

if (window.controller) {
  window.controller.onEvent(handleBackendEvent);
} else {
  connectionMessage.textContent = "Desktop bridge unavailable — preview mode";
}

document.querySelectorAll(".drive-button").forEach((button) => {
  const command = button.dataset.command;
  const isMovement = movementCommands.has(command);

  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    reflectInput(command);
    sendCommand(command);
  });

  if (isMovement) {
    const release = () => {
      reflectInput("STOP");
      sendCommand("STOP");
    };
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
  }
});

document.addEventListener("keydown", (event) => {
  const command = keyCommands[event.key.toLowerCase()];
  if (!command || event.repeat) {
    return;
  }

  event.preventDefault();
  pressedKeys.add(event.key.toLowerCase());
  updateKeyDisplay(event.key.toLowerCase(), true);
  reflectInput(command);
  sendCommand(command);
});

document.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  const wasPressed = pressedKeys.delete(key);
  if (wasPressed) {
    updateKeyDisplay(key, false);
  }
  if (wasPressed && movementCommands.has(keyCommands[key])) {
    event.preventDefault();
    reflectInput("STOP");
    sendCommand("STOP");
  }
});

window.addEventListener("blur", () => {
  if (pressedKeys.size > 0) {
    pressedKeys.forEach((key) => updateKeyDisplay(key, false));
    pressedKeys.clear();
    reflectInput("STOP");
    sendCommand("STOP");
  }
});

function updateClock() {
  const now = new Date();
  document.getElementById("clock").textContent = now.toLocaleTimeString(
    undefined, { hour12: false }
  );
  document.getElementById("system-clock").textContent = now.toLocaleTimeString(
    undefined, { hour12: false }
  );
  document.getElementById("system-date").textContent = now.toLocaleDateString(
    undefined, { month: "short", day: "2-digit" }
  ).toUpperCase();
}

const micToggle = document.getElementById("mic-toggle");
micToggle.addEventListener("click", () => {
  const isOn = micToggle.getAttribute("aria-pressed") !== "true";
  micToggle.setAttribute("aria-pressed", String(isOn));
  document.getElementById("mic-toggle-state").textContent = isOn ? "ON" : "OFF";
  micToggle.setAttribute(
    "aria-label",
    `Turn microphone UI ${isOn ? "off" : "on"}`
  );
});

updateClock();
window.setInterval(updateClock, 1000);
addLog("Operator console initialized", "sent");
