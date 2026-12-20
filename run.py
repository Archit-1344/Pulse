"""Create a local virtual environment on first launch and open the dashboard."""

from pathlib import Path
import os
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import venv
import webbrowser

root = Path(__file__).resolve().parent
os.chdir(root)
python = root / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
marker = root / ".venv" / "installed.txt"
spec = (root / "requirements.txt").read_bytes()


def launch(url):
    for _ in range(90):
        try:
            with urllib.request.urlopen(url, timeout=1) as response:
                if response.status == 200:
                    webbrowser.open(url)
                    return
        except OSError:
            time.sleep(0.4)


if __name__ == "__main__":
    if sys.version_info < (3, 11):
        raise SystemExit("Install Python 3.12 and run again.")
    if not python.exists():
        venv.create(root / ".venv", with_pip=True)
    if not marker.exists() or marker.read_bytes() != spec:
        subprocess.run(
            [str(python), "-m", "pip", "install", "-r", "requirements.txt"], check=True
        )
        marker.write_bytes(spec)
    for port in range(8000, 8010):
        with socket.socket() as sock:
            try:
                sock.bind(("127.0.0.1", port))
                break
            except OSError:
                continue
    else:
        raise SystemExit("All local ports from 8000 to 8009 are busy.")
    url = f"http://127.0.0.1:{port}/"
    print(f"Opening {url}   Press Ctrl+C to stop.", flush=True)
    threading.Thread(target=launch, args=(url,), daemon=True).start()
    try:
        subprocess.run(
            [
                str(python),
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(port),
            ],
            check=True,
        )
    except KeyboardInterrupt:
        pass
