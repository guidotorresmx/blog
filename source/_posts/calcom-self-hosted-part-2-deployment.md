---
title: "Self-Hosting Cal.com (Part 2): Production Deployment, HTTPS, Email, and Backups"
date: 2026-12-15 00:15:00
tags:
  - calcom
  - self-hosting
  - docker
  - caddy
  - nginx
  - devops
categories:
  - self-hosting
  - devops
---

In [Part 1](/blog/2026/12/15/calcom-self-hosted-part-1-setup/), we got Cal.com running in Docker with PostgreSQL. Great for kicking the tires, not yet ready to send to clients — nobody wants to book a meeting on `http://203.0.113.42:3000` with no confirmation emails.

Let's turn that container stack into a real production deployment with HTTPS, working email invites, Google Calendar sync, and zero-drama backups.

> **Series Index:**
> - [Part 1: Containers, Postgres, secrets, and getting Cal.com running](/blog/2026/12/15/calcom-self-hosted-part-1-setup/)
> - **Part 2 (this post):** Production deployment, HTTPS, email, Google Calendar, and backups

---

## 1. Point a Domain and Put It Behind HTTPS

First, create an `A` record in your DNS (Cloudflare, Route53, Porkbun, whatever you use) pointing `cal.yourdomain.com` to your server's public IP.

Next, you want a reverse proxy in front of port `3000` so you get automatic TLS certificates. **Caddy** is the easiest possible option — the entire config (`Caddyfile`) is literally three lines:

```caddyfile
cal.yourdomain.com {
    reverse_proxy localhost:3000
}
```

If you're already running **Nginx**, proxy to `http://127.0.0.1:3000` with WebSocket/header forwarding and run `certbot --nginx -d cal.yourdomain.com`:

```nginx
server {
    server_name cal.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Update `.env` for Your Real URL

Now tell Cal.com its public HTTPS address in `.env`:

```dotenv
NEXT_PUBLIC_WEBAPP_URL=https://cal.yourdomain.com
NEXTAUTH_URL=https://cal.yourdomain.com
```

Restart the container so Next.js picks up the updated environment:

```bash
docker compose up -d --force-recreate calcom
```

---

## 2. Hook Up Transactional Email (SMTP)

Without SMTP, Cal.com can't send booking confirmations, calendar `.ics` invites, or password resets. Any transactional provider works (Resend, Postmark, AWS SES, Mailgun, or even your own SMTP relay).

Add these to `.env`:

```dotenv
EMAIL_FROM=cal@yourdomain.com
EMAIL_SERVER_HOST=smtp.resend.com
EMAIL_SERVER_PORT=587
EMAIL_SERVER_USER=resend
EMAIL_SERVER_PASSWORD=re_your_api_key_here
```

Recreate the `calcom` container (`docker compose up -d --force-recreate calcom`) and do a test booking to confirm the invite lands in your inbox (and not spam — make sure your domain has SPF/DKIM set up with your mail provider!).

---

## 3. Connect Google Calendar (So Double-Booking Never Happens)

To check your availability and drop events onto your Google Calendar automatically, you'll need a Google OAuth app:

1. Go to **Google Cloud Console → APIs & Services → Credentials**.
2. Enable the **Google Calendar API**.
3. Create an **OAuth 2.0 Client ID** (Web application).
4. Under **Authorized redirect URIs**, add:
   ```text
   https://cal.yourdomain.com/api/integrations/googlecalendar/callback
   ```
5. Put the credentials into `.env` (or JSON inside `GOOGLE_API_CREDENTIALS` depending on your `calcom/docker` version):

```dotenv
GOOGLE_API_CREDENTIALS={"web":{"client_id":"YOUR_CLIENT_ID","client_secret":"YOUR_CLIENT_SECRET","redirect_uris":["https://cal.yourdomain.com/api/integrations/googlecalendar/callback"]}}
```

Restart the `calcom` container, then head to **Apps → Google Calendar** inside the Cal.com UI and click **Install**.

*(Remember from Part 1: your `CALENDSO_ENCRYPTION_KEY` is what encrypts this OAuth token in Postgres — keep it backed up!)*

---

## 4. Backups, Updates, and Auto-Deploys

### Automated Postgres Backups

Your entire booking history lives in Postgres. A one-liner cron job using `pg_dump` keeps you safe:

```bash
# Run daily at 3:00 AM via crontab -e
0 3 * * * docker exec calcom-database-1 pg_dump -U calcom calendso | gzip > /backups/calcom-$(date +\%F).sql.gz
```

*(Check your exact container name with `docker ps` — it's usually `<folder>-database-1`.)*

### Updating Cal.com Cleanly

When a new release drops:

```bash
cd calcom
git pull
docker compose pull
docker compose up -d
```

Always take a quick `pg_dump` before upgrading major versions just in case a Prisma migration gets spicy.

### Optional: Auto-Deploy via GitHub Actions

If you keep your `docker-compose.yml` (without `.env`!) in a private GitHub repo, you can pair this with a [self-hosted GitHub Actions runner in a container](/blog/2026/12/14/self-hosting-github-runners-in-a-container/) or SSH deploy action so pushing a config change runs `docker compose up -d` automatically.

That's it — you've got your own Calendly alternative running on your own domain, backed by your own database, with zero monthly per-seat fees.
