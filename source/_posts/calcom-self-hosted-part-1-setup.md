---
title: "Self-Hosting Cal.com (Part 1): Containers, Postgres, and Getting It Running"
date: 2026-12-15 00:05:00
tags:
  - calcom
  - self-hosting
  - docker
  - postgres
  - devops
categories:
  - self-hosting
  - devops
---

If you've ever needed a "book a 30-minute call with me" link, you probably looked at Calendly, saw the monthly per-seat pricing for basic features like custom domains or multiple event types, and thought: *"Wait, isn't Cal.com open source?"*

Yep — it is. And you can run the whole thing on your own VPS or homelab server in a couple of containers. No per-seat tax, your booking data stays in your own Postgres database, and you can tweak whatever you want.

That said, Cal.com is a full Next.js + Prisma + PostgreSQL app, so there are a few moving parts. Let's break it down into a two-part series without drowning in enterprise docs.

> **Series Index:**
> - **Part 1 (this post):** Containers, Postgres, secrets, and getting Cal.com running
> - [Part 2: Production Deployment, HTTPS, Email, Google Calendar, and Backups](/blog/2026/12/15/calcom-self-hosted-part-2-deployment/)

---

## 1. What You Actually Need

Before touching Docker, here's the shopping list:

- A Linux box (VPS or homelab VM) with **at least 2 GB RAM** (4 GB is much happier during builds/migrations).
- **Docker** and **Docker Compose** (`docker compose version`).
- **OpenSSL** (already on pretty much every Linux/macOS box) to generate random secrets.

Under the hood, a self-hosted Cal.com stack is just two core containers:

```text
[ Cal.com Web App (Next.js + Prisma) ]  --->  [ PostgreSQL ]
```

---

## 2. Grab the Official Docker Setup

Cal.com maintains a dedicated repo for Docker deployments so you don't have to build the monorepo from scratch on a \$5 VPS (trust me, don't build the Next.js monorepo on a 2 GB VPS unless you enjoy watching `OOMKilled`).

```bash
git clone https://github.com/calcom/docker.git calcom
cd calcom
cp .env.example .env
```

---

## 3. Generate Your Secrets (And Don't Lose One of Them)

Open `.env` and look for the secret keys. You want real, random strings here — never leave defaults in place.

Run this twice to generate two distinct 32-byte keys:

```bash
openssl rand -base64 32
openssl rand -base64 32
```

Plug them into `.env`:

```dotenv
NEXTAUTH_SECRET=your_first_random_string_here
CALENDSO_ENCRYPTION_KEY=your_second_random_string_here
```

> **Important:** Back up `CALENDSO_ENCRYPTION_KEY` somewhere safe (like your password manager). Cal.com uses it to encrypt OAuth tokens (like your Google Calendar credentials) inside Postgres. If you lose that key and regenerate a new one later, everyone's connected calendars will break until they reconnect.

---

## 4. Configure Database & URLs in `.env`

In the same `.env` file, set your Postgres password and the URL where you'll access the app. If you're testing locally first, `localhost:3000` is fine (we'll switch this to your real `https://` domain in Part 2):

```dotenv
POSTGRES_USER=calcom
POSTGRES_PASSWORD=pick_a_strong_db_password
POSTGRES_DB=calendso

DATABASE_URL=postgresql://calcom:pick_a_strong_db_password@database:5432/calendso

NEXT_PUBLIC_WEBAPP_URL=http://localhost:3000
NEXTAUTH_URL=http://localhost:3000
```

Notice the hostname `@database:5432` — that matches the `database` service name inside `docker-compose.yml`.

---

## 5. Check `docker-compose.yml` and Boot It Up

The repo's `docker-compose.yml` wires up the `database` (PostgreSQL) and `calcom` containers, mounts a persistent volume for Postgres data, and runs Prisma migrations automatically on startup.

Start everything in the background and tail the logs:

```bash
docker compose up -d
docker compose logs -f calcom
```

Give it a minute or two on the first boot — Prisma needs to create all the tables and run initial migrations. Once you see it listening on port `3000`, open `http://localhost:3000` (or `http://your-server-ip:3000`) in your browser.

---

## 6. Create Your First Account & Event Type

On first visit, Cal.com walks you through creating your admin/first user account. Once you're in:

1. Set your **timezone** and **availability** (e.g., Mon–Fri 9:00–17:00).
2. Create an **Event Type** (say, *30 Min Chat*).
3. Copy your booking link and test booking a slot in an incognito window.

Right now, it's running locally over plain HTTP without email sending or Google Calendar sync. In **[Part 2](/blog/2026/12/15/calcom-self-hosted-part-2-deployment/)**, we'll put it behind HTTPS on a real domain, hook up SMTP for invite emails, connect Google Calendar, and set up painless backups and updates.
