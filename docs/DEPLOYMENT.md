# Deploying DocMind on AWS EC2 (Beginner Guide)

This guide walks you step by step through deploying DocMind on a single AWS EC2 Linux server using Docker Compose (`docker-compose.prod.yml`), PostgreSQL (`pgvector`), Nginx, and Caddy (for automatic HTTPS).

---

## 1. Before You Start: Set an AWS Billing Budget & Alert FIRST

Never launch cloud resources before setting a spending alert:

1. Sign in to the [AWS Console](https://console.aws.amazon.com/).
2. Search for **AWS Budgets** in the top search bar and open **Budgets**.
3. Click **Create a budget** -> **Use a template (simplified)** -> **Monthly cost budget**.
4. Set a budget amount (for example, **$10–$20 USD/month**) and enter your email address for alerts (at 80% and 100%).
5. Click **Create budget**.

> **Important:** Do not assume any instance size, Elastic IP, EBS volume, or data transfer is free. AWS Free Tier rules change by account age, region, and resource type. Always check the current [AWS EC2 Pricing](https://aws.amazon.com/ec2/pricing/) and [AWS Free Tier](https://aws.amazon.com/free/) terms before launching.

---

## 2. Sizing, Region, and Storage

DocMind runs four containers: PostgreSQL (`pgvector`), FastAPI + Gunicorn + FastEmbed (`BAAI/bge-small-en-v1.5`), Angular/Nginx, and Caddy.

- **Minimum instance size:** **`t3.small`** (2 vCPU, **2 GB RAM**) **with a 2 GB swap file** (instructions below).
  - *Why not `t2.micro` / `t3.micro` (1 GB RAM)?* Loading the FastEmbed ONNX model on the first PDF upload alongside PostgreSQL will likely run out of memory (OOM) on 1 GB RAM.
  - **Safer choice:** If the first PDF upload runs out of memory or you want comfortable headroom without relying on swap, use **`t3.medium`** (2 vCPU, **4 GB RAM**).
- **Workers (`WEB_CONCURRENCY`):** Keep **`WEB_CONCURRENCY=1`** (the default). Each Gunicorn worker loads its own copy of the FastEmbed model into RAM, and the in-memory rate limiters are per process. Adding more workers requires more RAM and multiplies the per-process rate limits.
- **Region:** Pick the region closest to you or your users (e.g., `us-east-1`, `eu-west-1`, or `ap-south-1`).
- **Storage:** **20–30 GB `gp3` EBS volume** (for OS, Docker images, embedding model cache, uploaded PDFs, and PostgreSQL data).

---

## 3. Create the EC2 Instance & Security Group

1. Open **EC2** in the AWS Console -> **Instances** -> **Launch instances**.
2. **Name:** `docmind-prod`
3. **AMI (OS):** **Ubuntu Server 24.04 LTS** (64-bit x86).
4. **Instance type:** `t3.small` (minimum, with swap) or `t3.medium` (safer).
5. **Key pair:** Click **Create new key pair**, name it `docmind-key`, choose **RSA** and **.pem** (or **.ppk** for PuTTY on Windows), and download it somewhere safe.
6. **Network settings (Security Group):** Click **Edit** and configure **only** these inbound rules:
   - **SSH (Port 22):** Source = **My IP** (never `0.0.0.0/0`).
   - **HTTP (Port 80):** Source = **Anywhere (`0.0.0.0/0`)** (needed for HTTP access and Let's Encrypt certificate verification).
   - **HTTPS (Port 443):** Source = **Anywhere (`0.0.0.0/0`)**.
   - **NEVER expose ports `5432` (PostgreSQL) or `8000` (FastAPI) or `8080` (Nginx)** in the Security Group.
7. **Configure storage:** Set root volume to **25 GB `gp3`**.
8. Click **Launch instance**.

---

## 4. Allocate an Elastic IP (Static Public IP)

An EC2 instance's public IP changes if you stop and start it unless you attach an Elastic IP:

1. In EC2 left sidebar, go to **Network & Security** -> **Elastic IPs**.
2. Click **Allocate Elastic IP address** -> **Allocate**.
3. Select the new Elastic IP -> **Actions** -> **Associate Elastic IP address**.
4. Choose your `docmind-prod` instance and click **Associate**.
5. Note this IP address (referred to below as `<EC2_PUBLIC_IP>`).

*(Note: AWS charges a small hourly fee for Elastic IPs — check AWS VPC pricing.)*

---

## 5. Connect via SSH & Install Docker

On Windows PowerShell or macOS/Linux terminal:

```bash
# On macOS/Linux, lock down key permissions first:
chmod 400 ~/Downloads/docmind-key.pem

# Connect to the server:
ssh -i ~/Downloads/docmind-key.pem ubuntu@<EC2_PUBLIC_IP>
```

Once logged into Ubuntu:

```bash
# Update packages
sudo apt-get update && sudo apt-get upgrade -y

# Install Docker & Docker Compose plugin (official convenience script)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu

# Apply group membership (or log out and SSH back in)
newgrp docker

# Verify installation
docker --version
docker compose version
```

---

## 6. Add 2 GB Swap Space (Required on `t3.small`)

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Verify memory and swap
free -h
```

---

## 7. Get a Free Hostname & HTTPS (or Test with Plain HTTP)

### Option A: Free Dynamic DNS Domain + Automatic HTTPS (Recommended)
1. Go to [DuckDNS](https://www.duckdns.org/) and sign in.
2. Create a subdomain (e.g., `docmind-demo.duckdns.org`) and point it to `<EC2_PUBLIC_IP>`.
3. Set `DOMAIN=docmind-demo.duckdns.org` and `CORS_ORIGINS=https://docmind-demo.duckdns.org` in `.env.production`.
4. Caddy automatically obtains and renews a free Let's Encrypt TLS certificate and sends HSTS headers.

### Option B: IP-Only First Test (Plain HTTP)
If you do not have a domain yet:
- Set `DOMAIN=:80` and `CORS_ORIGINS=http://<EC2_PUBLIC_IP>` in `.env.production`.
- Access the app at `http://<EC2_PUBLIC_IP>`.
- Caddy automatically skips HSTS headers when `DOMAIN=:80`.

---

## 8. Clone the Repo & Create `.env.production`

```bash
git clone https://github.com/dilnadileep/docmind.git
cd docmind
cp .env.production.example .env.production
```

Generate a strong `JWT_SECRET_KEY` and `POSTGRES_PASSWORD`:

```bash
# Generate a 64-char hex JWT secret:
openssl rand -hex 32

# Generate a strong database password:
openssl rand -base64 24
```

Edit `.env.production` (`nano .env.production`) and set:
- `DOMAIN` (your DuckDNS domain or `:80` for IP-only test)
- `CORS_ORIGINS` (`https://your-domain` or `http://<EC2_PUBLIC_IP>`)
- `POSTGRES_PASSWORD` (the generated strong password)
- `JWT_SECRET_KEY` (the 64-char generated secret)
- `LLM_PROVIDER=gemini` and `LLM_API_KEY=<your-gemini-api-key>` (never commit this file to git!)
- `DAILY_QUESTION_LIMIT_PER_USER=30` (protects your Gemini API quota)
- `REGISTRATION_INVITE_CODE=<optional-secret-code>` (recommended for public demos so only invited people can register)

Lock down `.env.production` permissions:

```bash
chmod 600 .env.production
```

---

## 9. Start the Production Stack & Verify Health

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

Check container status and health:

```bash
docker compose -f docker-compose.prod.yml ps
curl -i http://localhost/health
```

Expected response: `HTTP/1.1 200 OK` with `{"status":"ok"}`.

View logs and watch memory usage:

```bash
# Stream logs
docker compose -f docker-compose.prod.yml logs -f

# Watch RAM / swap and per-container usage
free -h
docker stats
```

---

## 10. Updating, Backing Up, and Stopping

### Update the App

```bash
cd ~/docmind
git pull origin main
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

*(Backend migrations run automatically via `alembic upgrade head` in `docker-entrypoint.sh` before Gunicorn starts.)*

### Back Up & Restore PostgreSQL

```bash
# Backup to a timestamped SQL file
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U docmind -d docmind > "backup_$(date +%Y%m%d_%H%M%S).sql"

# Restore from a backup file
cat backup_YYYYMMDD_HHMMSS.sql | docker compose -f docker-compose.prod.yml exec -T postgres \
  psql -U docmind -d docmind
```

### Stop or Terminate Everything (To Avoid Ongoing Charges)

- **Stop containers on the server:**
  ```bash
  docker compose -f docker-compose.prod.yml down
  ```
- **Stop EC2 instance** in AWS Console (stops EC2 compute billing, but EBS storage and Elastic IP still incur small charges).
- **Terminate EC2 instance + Release Elastic IP** in AWS Console when you are completely done to stop all billing.

---

## 11. Security Checklist

- [ ] SSH uses key-pair authentication only (`PasswordAuthentication no` in `/etc/ssh/sshd_config`).
- [ ] Security Group only opens `22` (My IP), `80`, and `443` (`5432`, `8000`, `8080` are closed).
- [ ] `.env.production` is never committed to git and has `chmod 600`.
- [ ] `JWT_SECRET_KEY` and `POSTGRES_PASSWORD` are randomly generated and `>= 32` bytes / strong.
- [ ] `ENABLE_DOCS=false` in production so `/docs` and `/openapi.json` are disabled.
- [ ] `DAILY_QUESTION_LIMIT_PER_USER` and `REGISTRATION_INVITE_CODE` are configured to protect your Gemini API quota.
- [ ] OS and Docker images are updated regularly (`sudo apt update && sudo apt upgrade -y`, `git pull` + rebuild).

---

## 12. Troubleshooting

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| Containers keep restarting | Missing/default `.env.production` secret (`ENVIRONMENT=production` startup check) | Run `docker compose -f docker-compose.prod.yml logs backend` to read the exact validation error and fix `.env.production`. |
| `502 Bad Gateway` from Nginx/Caddy | Backend is still starting or running migrations | Wait 15–20 seconds and check `docker compose -f docker-compose.prod.yml logs backend`. |
| CORS error in browser | `CORS_ORIGINS` doesn't match the exact URL in the browser bar (`http://` vs `https://`, domain vs IP) | Update `CORS_ORIGINS` in `.env.production` and restart `backend`. |
| First PDF upload stalls or fails | FastEmbed is downloading `BAAI/bge-small-en-v1.5` (~67 MB) on first use | Wait ~30–60 seconds; check `docker compose -f docker-compose.prod.yml logs backend`. The model is cached in the `models_cache` volume for future restarts. |
| Out of Memory (OOM kill / exit code 137) | Instance RAM exhausted during embedding | Check `free -h` and `docker stats`. Ensure 2 GB swap is active, keep `WEB_CONCURRENCY=1`, or upgrade to `t3.medium` (4 GB RAM). |
| HTTPS certificate failure in Caddy | Port 80/443 blocked in AWS Security Group, or DNS not pointing to `<EC2_PUBLIC_IP>` yet | Verify `dig +short your-domain` returns `<EC2_PUBLIC_IP>` and ports 80 & 443 allow `0.0.0.0/0`. Check `docker compose -f docker-compose.prod.yml logs caddy`. |

---

## 13. Cost Items Explained

When running on AWS, your bill consists of:
1. **EC2 Compute (`t3.small` or `t3.medium`):** Charged per hour/second the instance is in the `running` state.
2. **EBS Storage (25 GB `gp3`):** Charged per GB-month as long as the volume exists (even when the instance is stopped; only stops when deleted/terminated).
3. **Elastic IP:** Charged per hour while allocated (especially when unassociated or under current AWS public IPv4 pricing).
4. **Outbound Data Transfer:** Internet egress above any applicable allowance is charged per GB.
5. **Gemini API:** Controlled by Google AI Studio tier/billing; `DAILY_QUESTION_LIMIT_PER_USER` and `REGISTRATION_INVITE_CODE` help cap usage.
