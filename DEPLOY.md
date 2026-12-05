# Deploying SafeTruckRouting

- **Backend:** one AWS EC2 server running Docker Compose: **Caddy** (HTTPS, automatic Let's Encrypt certificate) → **Django + gunicorn** → **Redis**.
- **Frontend:** **Vercel**, calling the backend over HTTPS.

```
Browser ──► Vercel (React)            https://your-app.vercel.app
   │
   └──────► EC2: Caddy :443 ──► gunicorn/Django :8000 ──► Redis
            https://<ip-with-dashes>.sslip.io/api/
```

No domain is needed: [sslip.io](https://sslip.io) turns the server's IP into a hostname (`3.110.25.7` → `3-110-25-7.sslip.io`) that Let's Encrypt will issue a certificate for. To use your own domain, point an A record at the server and use that name instead.

---

## Part A: Backend on AWS EC2 (~15 min)

### 1. Launch the server
AWS Console → **EC2** → pick a region (e.g. `us-east-1`; the app serves US routes) → **Launch instance**:

| Setting | Value |
|---|---|
| Name | `safehaul-api` |
| AMI | **Ubuntu Server 24.04 LTS** |
| Instance type | **t3.micro** (free-tier eligible) or t3.small |
| Key pair | **Create new key pair** → RSA, `.pem` → download `safehaul.pem` |
| Network → security group | Create one allowing: **SSH (22) from My IP**, **HTTP (80) from Anywhere**, **HTTPS (443) from Anywhere** |
| Storage | 20 GiB gp3 |

Click **Launch instance**.

### 2. Give it a permanent IP
EC2 → **Elastic IPs** → **Allocate Elastic IP address** → select it → **Actions → Associate** → choose `safehaul-api`.

Note the IP, e.g. `3.110.25.7`. Your API hostname is the same IP with dashes: **`3-110-25-7.sslip.io`**.

### 3. Connect
```bash
chmod 400 ~/Downloads/safehaul.pem
ssh -i ~/Downloads/safehaul.pem ubuntu@3.110.25.7
```

### 4. Prepare the server (copy-paste, once)
```bash
# 2 GB swap so a 1 GB instance never runs out of memory while building
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Docker + Compose (official install script)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
exit
```
SSH in again (step 3) so the Docker group takes effect.

### 5. Get the code and configure secrets
```bash
git clone https://github.com/aryanxcreates/truck-routing.git
cd truck-routing/deploy
cp .env.example .env
python3 -c "import secrets; print(secrets.token_urlsafe(50))"   # copy this for DJANGO_SECRET_KEY
nano .env
```
Fill in `.env` (save with Ctrl+O, Enter, Ctrl+X):

| Variable | Value |
|---|---|
| `API_DOMAIN` | `3-110-25-7.sslip.io` |
| `DJANGO_SECRET_KEY` | the random string from above |
| `DJANGO_ALLOWED_HOSTS` | `3-110-25-7.sslip.io` |
| `CORS_ALLOWED_ORIGINS` | your Vercel URL. Not known yet: leave the placeholder and update it in Part C |
| `MAPBOX_ACCESS_TOKEN` | your Mapbox **secret** token (`sk.…`) |

### 6. Start it
```bash
docker compose up -d --build
docker compose logs -f caddy      # wait for "certificate obtained successfully", then Ctrl+C
curl https://3-110-25-7.sslip.io/api/health/      # → {"status":"ok"}
```

---

## Part B: Frontend on Vercel (~5 min)

1. [vercel.com](https://vercel.com) → **Add New… → Project** → import `aryanxcreates/truck-routing`.
2. **Root Directory:** `frontend`. The framework preset (Vite), build command (`npm run build`) and output directory (`dist`) are detected automatically.
3. **Environment Variables:**

   | Name | Value |
   |---|---|
   | `VITE_API_BASE_URL` | `https://3-110-25-7.sslip.io/api` |
   | `VITE_MAPBOX_TOKEN` | your Mapbox **public** token (`pk.…`) |

4. **Deploy.** Note the URL, e.g. `https://truck-routing.vercel.app`.

`VITE_` variables are baked in at build time: after changing one, **redeploy** from the Vercel dashboard.

---

## Part C: Connect them

On the server, allow the Vercel origin:
```bash
cd ~/truck-routing/deploy
nano .env        # CORS_ALLOWED_ORIGINS=https://truck-routing.vercel.app  (no trailing slash)
docker compose up -d --force-recreate api
```
Open the Vercel URL and plan a trip.

**Recommended:** in the Mapbox dashboard, restrict the public `pk.` token to your Vercel URL. It is visible in the browser, so a URL restriction stops others from using it.

---

## Everyday operations

| Task | Command (in `~/truck-routing/deploy`) |
|---|---|
| Deploy new code | `git pull && docker compose up -d --build` |
| Live logs | `docker compose logs -f api` (or `caddy`, `redis`) |
| Status | `docker compose ps` |
| Restart the API | `docker compose restart api` |
| Change secrets | edit `.env`, then `docker compose up -d --force-recreate api` |

Containers restart automatically after crashes and server reboots (`restart: unless-stopped`).

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Caddy can't get a certificate | Ports 80/443 not open in the security group, or `API_DOMAIN` doesn't match the Elastic IP |
| Browser console: "blocked by CORS policy" | `CORS_ALLOWED_ORIGINS` doesn't exactly match the Vercel URL (scheme, no trailing slash), or the `api` container wasn't recreated |
| `400 Bad Request` from the API | `DJANGO_ALLOWED_HOSTS` doesn't include the hostname |
| Map is blank on Vercel | `VITE_MAPBOX_TOKEN` missing, or the token's URL restriction excludes the Vercel URL; redeploy after changing it |
| "Open-Meteo rate limit reached" | The free tier allows 600 location lookups/min; wait a minute (results are cached for 30 min) |

## Production settings in this setup

- `DJANGO_DEBUG=False`: generic errors, no stack traces; a secret key is required.
- `DJANGO_NUM_PROXIES=1`: DRF reads the client IP from Caddy's `X-Forwarded-For`, so the 30 requests/min throttle is per user, not shared by everyone.
- gunicorn: 2 workers × 4 threads, suited to an API that mostly waits on Mapbox and Open-Meteo.
- Redis is a pure cache: no persistence, 128 MB cap, least-recently-used eviction.
- Caddy compresses responses (the heatmap shrinks ~7×) and redirects HTTP to HTTPS.
