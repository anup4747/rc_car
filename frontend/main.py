import json
import ssl
import sys
import subprocess
import threading
import uuid
from pathlib import Path

import paho.mqtt.client as mqtt

# EMQX Cloud settings
MQTT_HOST = "i1fdd95b.ala.asia-southeast1.emqxsl.com"
MQTT_PORT = 8883

MQTT_USERNAME = "Anup"
MQTT_PASSWORD = "anup@7777"

COMMAND_TOPIC = "rc-car/command"
COMMANDS = {"FORWARD", "BACKWARD", "LEFT", "RIGHT", "STOP"}

# MQTT setup
client_id = f"PC-RC-Car-{uuid.uuid4().hex[:8]}"
if hasattr(mqtt, "CallbackAPIVersion"):
    client = mqtt.Client(
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        client_id=client_id
    )
else:
    client = mqtt.Client(client_id=client_id)

client.username_pw_set(MQTT_USERNAME, MQTT_PASSWORD)

# TLS enabled; verifies the broker certificate.
client.tls_set(cert_reqs=ssl.CERT_REQUIRED)

connected = False
output_lock = threading.Lock()


def emit(event):
    with output_lock:
        print(json.dumps(event), flush=True)


def on_connect(client, userdata, flags, reason_code, properties=None):
    global connected

    connected = (reason_code == 0)
    emit({
        "type": "connection",
        "connected": connected,
        "message": (
            "MQTT: Connected"
            if connected
            else f"MQTT connection failed: {reason_code}"
        )
    })


def on_disconnect(
    client,
    userdata,
    disconnect_flags=None,
    reason_code=None,
    properties=None
):
    global connected
    connected = False
    emit({
        "type": "connection",
        "connected": False,
        "message": "MQTT: Disconnected"
    })


client.on_connect = on_connect
client.on_disconnect = on_disconnect


def send_command(command):
    if connected:
        client.publish(
            COMMAND_TOPIC,
            command,
            qos=0,
            retain=False
        )
        emit({
            "type": "command",
            "command": command,
            "sent": True,
            "message": f"Command: {command}"
        })
    else:
        emit({
            "type": "command",
            "command": command,
            "sent": False,
            "message": "Command not sent: MQTT disconnected"
        })


def stop_backend():
    if connected:
        send_command("STOP")

    client.disconnect()
    client.loop_stop()


def main():
    client.connect(MQTT_HOST, MQTT_PORT, keepalive=30)
    client.loop_start()

    for line in sys.stdin:
        try:
            request = json.loads(line)
        except json.JSONDecodeError as error:
            emit({"type": "error", "message": f"Invalid UI request: {error}"})
            continue

        if not isinstance(request, dict):
            emit({"type": "error", "message": "UI request must be a JSON object"})
            continue

        if request.get("type") == "shutdown":
            break

        command = request.get("command")
        if request.get("type") == "command" and command in COMMANDS:
            send_command(command)
        else:
            emit({"type": "error", "message": "Unsupported UI request"})

    stop_backend()


def launch_desktop_app():
    project_dir = Path(__file__).resolve().parent
    electron_dir = project_dir / "node_modules" / "electron"
    if not electron_dir.is_dir():
        print(
            "Electron is not installed yet. Open a terminal in the project "
            "folder and run: npm install",
            file=sys.stderr
        )
        return 1

    command = "npm.cmd start" if sys.platform == "win32" else "npm start"
    return subprocess.run(command, cwd=project_dir, shell=True).returncode


if __name__ == "__main__":
    if "--mqtt-backend" in sys.argv[1:]:
        main()
    else:
        raise SystemExit(launch_desktop_app())
