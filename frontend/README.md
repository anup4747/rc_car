# RC Crawler Console

The controller uses an Electron desktop interface and keeps MQTT communication
in the Python backend.

## Requirements

- Python 3
- Node.js and npm
- The `paho-mqtt` Python package

Install the JavaScript dependency once from this folder:

```powershell
npm install
```

After installation, run `python .\main.py` to open the desktop interface.
You can also use `npm start` directly.

If Python is not available as `python` on your `PATH`, set `PYTHON` to the
Python executable before starting the desktop app:

```powershell
$env:PYTHON = "C:\path\to\python.exe"
python .\main.py
```

The desktop UI uses the MQTT connection settings in `main.py`. Drive with
WASD or the arrow keys; release a movement key to send STOP. The on-screen
controls also work by holding a direction and releasing it to stop.

The microphone switch is a visual UI control only; it does not request
microphone access or capture audio. The system monitor is a static display
mockup and does not read live computer telemetry.
