#!/bin/bash
set -e

echo "=========================================================="
echo "   BẮT ĐẦU CÀI ĐẶT HỆ THỐNG AI PC SANDBOX TRÊN VPS"
echo "=========================================================="

# 1. Cài đặt Docker và Python trên VPS mẹ
echo "[1/5] Đang cài đặt Docker và các thư viện hệ thống..."
apt-get update -y
apt-get install -y curl python3 python3-pip python3-venv

if ! command -v docker &> /dev/null; then
    curl -fsSL https://docker.com | sh
    systemctl enable --now docker
fi

# 2. Tạo thư mục dự án
PROJECT_DIR="/opt/ai-sandbox"
mkdir -p "$PROJECT_DIR/sandbox_image"
cd "$PROJECT_DIR"

# 3. Tạo code Agent điều khiển bên trong PC giả lập (agent_server.py)
echo "[2/5] Đang tạo mã nguồn điều khiển nội bộ (Agent Server)..."
cat << 'EOF' > "$PROJECT_DIR/sandbox_image/agent_server.py"
import subprocess
import base64
import time
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI(title="Sandbox Internal Agent")

class ActionRequest(BaseModel):
    type: str  # "click", "double_click", "move", "type", "key", "scroll", "bash"
    x: int = 0
    y: int = 0
    text: str = ""
    clicks: int = 3

@app.get("/health")
def health():
    return {"status": "ready"}

@app.get("/screenshot")
def take_screenshot():
    img_path = "/tmp/screen.png"
    subprocess.run(["scrot", "-o", img_path], check=True)
    with open(img_path, "rb") as f:
        encoded = base64.b64encode(f.read()).decode("utf-8")
    return {"image_base64": encoded, "resolution": "1280x720"}

@app.post("/action")
def execute_action(act: ActionRequest):
    try:
        if act.type == "move":
            subprocess.run(["xdotool", "mousemove", str(act.x), str(act.y)], check=True)
        elif act.type == "click":
            subprocess.run(["xdotool", "mousemove", str(act.x), str(act.y), "click", "1"], check=True)
        elif act.type == "double_click":
            subprocess.run(["xdotool", "mousemove", str(act.x), str(act.y), "click", "--repeat", "2", "1"], check=True)
        elif act.type == "type":
            subprocess.run(["xdotool", "type", "--delay", "40", act.text], check=True)
        elif act.type == "key":
            # Ví dụ: Return, BackSpace, ctrl+a, ctrl+l
            subprocess.run(["xdotool", "key", act.text], check=True)
        elif act.type == "scroll":
            # 4 = cuộn lên, 5 = cuộn xuống
            btn = "5" if act.y > 0 else "4"
            subprocess.run(["xdotool", "click", "--repeat", str(abs(act.clicks)), btn], check=True)
        elif act.type == "bash":
            res = subprocess.run(act.text, shell=True, capture_output=True, text=True, timeout=30)
            return {"stdout": res.stdout, "stderr": res.stderr, "returncode": res.returncode}
        else:
            raise HTTPException(status_code=400, detail="Hành động không hợp lệ")
        
        time.sleep(0.3)
        return {"status": "ok", "action": act.type}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
EOF

# 4. Tạo Dockerfile cho môi trường PC + Màn hình ảo + Google Chrome
echo "[3/5] Đang tạo Dockerfile cho môi trường PC ảo..."
cat << 'EOF' > "$PROJECT_DIR/sandbox_image/Dockerfile"
FROM ubuntu:22.04

ENV DEBIAN_FRONTEND=noninteractive
ENV DISPLAY=:99

RUN apt-get update && apt-get install -y \
    xvfb \
    x11vnc \
    novnc \
    websockify \
    openbox \
    xdotool \
    scrot \
    wget \
    gnupg \
    ca-certificates \
    fonts-liberation \
    fonts-noto-cjk \
    fonts-noto-color-emoji \
    python3 \
    python3-pip \
    && rm -rf /var/lib/apt/lists/*

# Cài đặt Google Chrome bản chính thức
RUN wget -q -O - https://google.com | gpg --dearmor -o /usr/share/keyrings/googlechrome-linux-keyring.gpg \
    && echo "deb [arch=amd64 signed-by=/usr/share/keyrings/googlechrome-linux-keyring.gpg] http://google.com stable main" > /etc/apt/sources.list.d/google-chrome.list \
    && apt-get update && apt-get install -y google-chrome-stable \
    && rm -rf /var/lib/apt/lists/*

RUN pip3 install --no-cache-dir fastapi uvicorn pydantic

WORKDIR /app
COPY agent_server.py /app/agent_server.py

# Script khởi động toàn bộ dịch vụ bên trong Sandbox
RUN cat << 'SCRIPT' > /app/start.sh
#!/bin/bash
Xvfb :99 -screen 0 1280x720x24 -ac &
sleep 1
openbox &
x11vnc -display :99 -forever -nopw -shared -quiet &
websockify --web=/usr/share/novnc/ 6080 localhost:5900 &
google-chrome --no-sandbox --disable-dev-shm-usage --disable-gpu --window-size=1280,720 --start-maximized "https://google.com" &
exec uvicorn agent_server:app --host 0.0.0.0 --port 8000
SCRIPT

RUN chmod +x /app/start.sh

EXPOSE 6080 8000
CMD ["/app/start.sh"]
EOF

# Build Docker Image
echo "[4/5] Đang build Docker Image (quá trình này mất khoảng 2-4 phút)..."
docker build -t ai-pc-sandbox:latest "$PROJECT_DIR/sandbox_image"

# 5. Tạo Orchestrator API trên VPS mẹ (orchestrator.py) + Auto-cleanup
echo "[5/5] Đang tạo Orchestrator API quản lý các Sandbox..."
python3 -m venv "$PROJECT_DIR/venv"
"$PROJECT_DIR/venv/bin/pip" install --no-cache-dir fastapi uvicorn docker pydantic

cat << 'EOF' > "$PROJECT_DIR/orchestrator.py"
import time
import threading
import urllib.request
import docker
from fastapi import FastAPI, HTTPException, Header, Depends
from pydantic import BaseModel

app = FastAPI(title="VPS Sandbox Orchestrator")
client = docker.from_env()

# Khóa bảo mật API (Bạn có thể đổi mật khẩu này)
API_SECRET = "my-secret-token-123"
SANDBOX_TTL_SECONDS = 1800  # Tự động xóa sandbox sau 30 phút
active_sandboxes = {}

def verify_token(x_api_key: str = Header(...)):
    if x_api_key != API_SECRET:
        raise HTTPException(status_code=401, detail="Sai API Key")

def get_public_ip():
    try:
        return urllib.request.urlopen("https://ipify.org", timeout=5).read().decode("utf8")
    except Exception:
        return "YOUR_VPS_IP"

VPS_IP = get_public_ip()

class CreateConfig(BaseModel):
    ram_limit: str = "1500m"
    cpu_cores: float = 1.0
    ttl_minutes: int = 30

# Luồng chạy ngầm dọn dẹp các sandbox quá hạn
def cleanup_worker():
    while True:
        now = time.time()
        expired = [cid for cid, exp in list(active_sandboxes.items()) if now > exp]
        for cid in expired:
            try:
                c = client.containers.get(cid)
                c.remove(force=True)
            except Exception:
                pass
            active_sandboxes.pop(cid, None)
        time.sleep(15)

threading.Thread(target=cleanup_worker, daemon=True).start()

@app.post("/sandbox/create", dependencies=[Depends(verify_token)])
def create_sandbox(cfg: CreateConfig = CreateConfig()):
    container = client.containers.run(
        "ai-pc-sandbox:latest",
        detach=True,
        mem_limit=cfg.ram_limit,
        nano_cpus=int(cfg.cpu_cores * 1_000_000_000),
        shm_size="512m", # Quan trọng để Chrome không bị crash
        ports={'6080/tcp': None, '8000/tcp': None}
    )
    container.reload()
    ports = container.attrs['NetworkSettings']['Ports']
    vnc_port = ports['6080/tcp'][0]['HostPort']
    api_port = ports['8000/tcp'][0]['HostPort']

    cid = container.id[:12]
    active_sandboxes[cid] = time.time() + (cfg.ttl_minutes * 60)

    return {
        "sandbox_id": cid,
        "watch_screen_url": f"http://{VPS_IP}:{vnc_port}/vnc.html?autoconnect=true",
        "ai_control_url": f"http://{VPS_IP}:{api_port}",
        "expires_in_minutes": cfg.ttl_minutes
    }

@app.get("/sandbox/list", dependencies=[Depends(verify_token)])
def list_sandboxes():
    return {"active_count": len(active_sandboxes), "sandboxes": list(active_sandboxes.keys())}

@app.delete("/sandbox/{sandbox_id}", dependencies=[Depends(verify_token)])
def delete_sandbox(sandbox_id: str):
    try:
        c = client.containers.get(sandbox_id)
        c.remove(force=True)
        active_sandboxes.pop(sandbox_id, None)
        return {"status": "deleted", "sandbox_id": sandbox_id}
    except Exception as e:
        raise HTTPException(status_code=404, detail=str(e))
EOF

# Tạo Systemd Service để Orchestrator luôn chạy ngầm trên VPS
cat << 'EOF' > /etc/systemd/system/ai-sandbox.service
[Unit]
Description=AI PC Sandbox Orchestrator
After=docker.service
Requires=docker.service

[Service]
Type=simple
WorkingDirectory=/opt/ai-sandbox
ExecStart=/opt/ai-sandbox/venv/bin/uvicorn orchestrator:app --host 0.0.0.0 --port 9000
Restart=always

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now ai-sandbox.service

PUBLIC_IP=$(curl -s https://ipify.org)
echo "=========================================================="
echo "   CÀI ĐẶT HOÀN TẤT 100%!"
echo "=========================================================="
echo "Orchestrator API đang chạy tại: http://${PUBLIC_IP}:9000"
echo "API Key mặc định: my-secret-token-123"
echo ""
echo "Thử tạo 1 PC Sandbox ngay bằng lệnh:"
echo "curl -X POST http://${PUBLIC_IP}:9000/sandbox/create -H 'x-api-key: my-secret-token-123'"
echo "=========================================================="
