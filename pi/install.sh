#!/bin/bash
# Installs the VRM app on a Raspberry Pi so it opens full screen at boot.
# Run on the Pi, as your normal user:   bash install.sh
# Safe to run again after copying a newer build.
set -euo pipefail

if [ "$(id -u)" -eq 0 ]; then
  echo "Run this as your normal user, not with sudo." >&2
  exit 1
fi

SRC="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/vrm-app"
PROFILE="$HOME/.config/vrm-app-chromium"
PORT=8080

if [ ! -f "$SRC/app/index.html" ]; then
  echo "Cannot find $SRC/app/index.html. Copy the whole vrm-app-pi folder." >&2
  exit 1
fi

if ! command -v chromium >/dev/null && ! command -v chromium-browser >/dev/null; then
  echo "Chromium is not installed. Run: sudo apt install chromium" >&2
  exit 1
fi

echo "1/5 Copying app files to $DEST"
mkdir -p "$DEST"
rm -rf "$DEST/app"
cp -r "$SRC/app" "$DEST/app"
# Drop the old browser cache so a new build shows up
rm -rf "$PROFILE/Default/Cache" "$PROFILE/Default/Code Cache"

echo "2/5 Starting the local web server"
sudo tee /etc/systemd/system/vrm-app.service >/dev/null <<EOF
[Unit]
Description=VRM app local web server

[Service]
User=$(id -un)
ExecStart=/usr/bin/python3 -m http.server $PORT --bind 127.0.0.1 --directory $DEST/app
Restart=always

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable vrm-app
sudo systemctl restart vrm-app

echo "3/5 Creating the app launcher and icons"
cat > "$DEST/launch.sh" <<EOF
#!/bin/bash
# Wait for the local server, then up to about a minute for internet.
for i in \$(seq 1 30); do
  curl -s -o /dev/null http://localhost:$PORT/ && break
  sleep 1
done
for i in \$(seq 1 20); do
  curl -s -o /dev/null --max-time 2 https://api.waqi.info/ && break
  sleep 1
done

BROWSER="\$(command -v chromium || command -v chromium-browser)"
exec "\$BROWSER" --kiosk \\
  --user-data-dir="$PROFILE" \\
  --no-first-run \\
  --password-store=basic \\
  --disable-session-crashed-bubble \\
  --hide-crash-restore-bubble \\
  --autoplay-policy=no-user-gesture-required \\
  --ignore-gpu-blocklist \\
  --enable-gpu-rasterization \\
  http://localhost:$PORT/
EOF
chmod +x "$DEST/launch.sh"

ENTRY="[Desktop Entry]
Type=Application
Name=VRM Assistant
Comment=VRM voice assistant
Exec=\"$DEST/launch.sh\"
Icon=audio-input-microphone
Terminal=false
Categories=Utility;"

DESKTOP="$HOME/Desktop"
mkdir -p "$HOME/.config/autostart" "$HOME/.local/share/applications" "$DESKTOP"
for target in \
  "$HOME/.config/autostart/vrm-app.desktop" \
  "$HOME/.local/share/applications/vrm-app.desktop" \
  "$DESKTOP/vrm-app.desktop"; do
  printf '%s\n' "$ENTRY" > "$target"
  chmod +x "$target"
done

# An earlier kiosk.desktop would open a second browser window at boot
if [ -f "$HOME/.config/autostart/kiosk.desktop" ]; then
  mv "$HOME/.config/autostart/kiosk.desktop" "$HOME/.config/autostart/kiosk.desktop.off"
  echo "    Turned off the old kiosk.desktop autostart"
fi

echo "4/5 Making the touchscreen rotation permanent"
sudo mkdir -p /etc/X11/xorg.conf.d
sudo tee /etc/X11/xorg.conf.d/99-touch-rotate.conf >/dev/null <<'EOF'
Section "InputClass"
    Identifier "ADS7846 rotation"
    MatchProduct "ADS7846 Touchscreen"
    Option "TransformationMatrix" "0 -1 1 -1 0 1 0 0 1"
EndSection
EOF

echo "5/5 Turning on desktop auto login and turning off screen blanking"
if command -v raspi-config >/dev/null; then
  sudo raspi-config nonint do_boot_behaviour B4 ||
    echo "    Could not set auto login. Set it in: sudo raspi-config"
  sudo raspi-config nonint do_blanking 1 ||
    echo "    Could not turn off blanking. Set it in: sudo raspi-config"
else
  echo "    raspi-config not found. Set auto login yourself."
fi

echo
echo "Done. Restart the Pi with: sudo reboot"
