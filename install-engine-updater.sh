#!/bin/sh
set -eu
ROOT="/srv/dev-disk-by-uuid-2d63569d-15a7-41a3-8009-e9b487095e11/dockercompose/dockerfiles/pkgsender"
STATE="$ROOT/src/.engine-update"
[ "$(id -u)" = "0" ] || { echo 'Run as root.'; exit 1; }
command -v systemctl >/dev/null
command -v docker >/dev/null
command -v python3 >/dev/null
command -v openssl >/dev/null
mkdir -p "$STATE"
chmod 700 "$STATE"
if [ ! -s "$STATE/token" ]; then
  openssl rand -hex 32 > "$STATE/token"
  chmod 600 "$STATE/token"
fi
cp "$ROOT/pkgsender-engine-updater.py" /usr/local/sbin/pkgsender-engine-updater.py
chmod 700 /usr/local/sbin/pkgsender-engine-updater.py
cat > /etc/systemd/system/pkgsender-engine-update.service <<'EOF'
[Unit]
Description=Apply requested PKGsender PS5Upload engine update
After=docker.service
Requires=docker.service
[Service]
Type=oneshot
User=root
ExecStart=/usr/bin/python3 /usr/local/sbin/pkgsender-engine-updater.py
TimeoutStartSec=3900
EOF
cat > /etc/systemd/system/pkgsender-engine-update.path <<EOF
[Unit]
Description=Watch for authorized PKGsender engine update requests
[Path]
PathExists=$STATE/request.json
Unit=pkgsender-engine-update.service
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now pkgsender-engine-update.path
printf '\nEngine update token retained securely on the server (not displayed to the browser).\n'
printf 'Status: systemctl status pkgsender-engine-update.path\n'
