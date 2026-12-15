#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu server (4 GB RAM) for Rule Trace.
# Run on the server from the cloned repo, after copying data/, .hydradb/ and .env from your machine:
#   scp -r data .hydradb .env ubuntu@SERVER:rule-trace/
#   ssh ubuntu@SERVER 'cd rule-trace && bash deploy/setup-server.sh'
set -euo pipefail
cd "$(dirname "$0")/.."
APP=$(pwd)
HOST=${HOST:-$(curl -s https://checkip.amazonaws.com).nip.io}

sudo apt-get update -q
sudo apt-get install -yq docker.io caddy make curl
sudo usermod -aG docker "$USER"
command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | sh
command -v node >/dev/null || { curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash -; sudo apt-get install -yq nodejs; }
command -v pnpm >/dev/null || sudo npm install -g pnpm
export PATH="$HOME/.local/bin:$PATH"

make setup
sudo chown 10001 .hydradb/auth-token && sudo chmod 600 .hydradb/auth-token  # only the HydraDB container reads it
sudo chown -R 10001 .hydradb/store  # HydraDB runs as uid 10001 in its container
sudo docker start hydradb 2>/dev/null || sudo make hydradb
sudo docker update --restart unless-stopped hydradb
(cd web && pnpm build)

# API and site as services that restart on failure and on reboot.
sudo tee /etc/systemd/system/ruletrace-api.service >/dev/null <<EOF
[Unit]
After=docker.service
[Service]
User=$USER
WorkingDirectory=$APP
ExecStart=$APP/.venv/bin/uvicorn app.server:app --host 127.0.0.1 --port 8000
Restart=always
[Install]
WantedBy=multi-user.target
EOF
sudo tee /etc/systemd/system/ruletrace-web.service >/dev/null <<EOF
[Unit]
After=ruletrace-api.service
[Service]
User=$USER
WorkingDirectory=$APP/web
ExecStart=$(command -v pnpm) start --port 3000 --hostname 127.0.0.1
Restart=always
[Install]
WantedBy=multi-user.target
EOF

# HTTPS in front of the site. The API stays on 127.0.0.1 and is reached only through Next.js,
# which is what the rate limit's forwarded-address check expects.
sudo tee /etc/caddy/Caddyfile >/dev/null <<EOF
$HOST {
  reverse_proxy 127.0.0.1:3000
}
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now ruletrace-api ruletrace-web
sudo systemctl restart caddy
echo "Live at https://$HOST (the API needs about a minute to load the search model)"
