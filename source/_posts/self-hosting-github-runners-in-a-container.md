---
title: "Self-Hosting GitHub Actions Runners in a Container (Without Losing Your Mind)"
date: 2026-12-14 23:45:00
tags:
  - github
  - github-actions
  - docker
  - containers
  - ci-cd
  - self-hosting
  - devops
categories:
  - CI/CD
  - devops
---

GitHub's hosted runners are great — until you burn through your monthly free minutes on a Tuesday, wait three minutes for a tiny job to spin up, or need your CI pipeline to talk to something sitting on your local network or a beefy box you already pay for.

That's when **self-hosted GitHub Actions runners** start looking pretty tempting. And putting them inside a **container** means you don't have to pollute your host machine with random build tools, you can spin up three of them in ten seconds, and you can nuke and rebuild the whole environment whenever something gets weird.

Here's how to get a containerized GitHub runner up and running in a few minutes, using plain English and zero ceremony.

---

## 1. Quick Sanity Check: How It Actually Works

Before we touch any YAML, one thing surprises a lot of people: **you do NOT need to open any inbound ports on your router or firewall.**

The runner container works by making **outbound** HTTPS connections to GitHub (long-polling for jobs). When you push code or open a PR:

```text
GitHub Actions  <--- (outbound HTTPS poll) ---  Your Container Runner
```

Your container grabs the job, runs the steps inside itself, streams the logs back to GitHub, and goes back to waiting.

---

## 2. The 5-Minute Way: `docker compose` + a Community Image

If you just want this working right now, the battle-tested `myoung34/github-runner` image handles registration, deregistration, and cleanup automatically.

### Step 1: Grab a GitHub Token

You have two choices here:

- **Option 1 (Quick test):** Go to your repo on GitHub → **Settings → Actions → Runners → New self-hosted runner**. GitHub gives you a short-lived **registration token** (expires in 1 hour). Good for a one-off test, annoying if the container restarts next week.
- **Option 2 (Recommended):** Create a **Personal Access Token (PAT)** so the container can fetch fresh registration tokens on its own whenever it restarts.
  - For a **single repo** (or your personal repos): a Fine-grained PAT with **Administration: Read & Write** on the target repo (or a classic PAT with `repo` scope).
  - For a **GitHub Organization**: add `admin:org` (classic) or Organization **Self-hosted runners: Read & Write** (fine-grained).

### Step 2: Create a `.env` File

Never hardcode tokens in `docker-compose.yml` (especially if you back up your homelab configs to git). Put it in `.env`:

```dotenv
GITHUB_ACCESS_TOKEN=ghp_your_token_here
REPO_URL=https://github.com/your-username/your-repo
```

### Step 3: Write `docker-compose.yml`

```yaml
services:
  github-runner:
    image: myoung34/github-runner:latest
    restart: unless-stopped
    environment:
      REPO_URL: ${REPO_URL}
      ACCESS_TOKEN: ${GITHUB_ACCESS_TOKEN}
      RUNNER_NAME: homelab-runner-1
      RUNNER_WORKDIR: /tmp/runner/work
      LABELS: self-hosted,linux,x64,homelab
    volumes:
      # Optional: only mount this if your workflows need to run `docker build` / `docker compose`
      - /var/run/docker.sock:/var/run/docker.sock
      - runner-work:/tmp/runner/work

volumes:
  runner-work:
```

> **Heads-up on `docker.sock`:** Mounting `/var/run/docker.sock` lets jobs inside the runner build and run Docker containers using the host's Docker daemon. It's super convenient, **but** anything that can control the Docker socket effectively has root access to your host. Skip that volume mount if your workflows don't need Docker.

### Step 4: Fire It Up

```bash
docker compose up -d
docker compose logs -f
```

Within a few seconds, you should see:

```text
√ Connected to GitHub
Current runner version: '2.xxx.x'
Listening for Jobs
```

Check **Settings → Actions → Runners** in your GitHub repo — your container should show up with a green **Idle** dot.

Want 3 runners in parallel? Just drop `RUNNER_NAME` (so each container uses its hostname) and run:

```bash
docker compose up -d --scale github-runner=3
```

---

## 3. The DIY Way: Your Own `Dockerfile`

Don't want to rely on a third-party image? Building your own is surprisingly short.

### `Dockerfile`

GitHub's runner binary refuses to run as `root` by default (which is a good thing), so we create a normal `runner` user:

```dockerfile
FROM ubuntu:24.04

ARG RUNNER_VERSION="2.321.0"
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    git \
    jq \
    sudo \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -m -s /bin/bash runner

WORKDIR /home/runner/actions-runner

RUN curl -fsSL -o actions-runner.tar.gz \
    "https://github.com/actions/runner/releases/download/v${RUNNER_VERSION}/actions-runner-linux-x64-${RUNNER_VERSION}.tar.gz" \
    && tar xzf actions-runner.tar.gz \
    && rm actions-runner.tar.gz \
    && ./bin/installdependencies.sh \
    && chown -R runner:runner /home/runner

COPY --chown=runner:runner entrypoint.sh /home/runner/entrypoint.sh
RUN chmod +x /home/runner/entrypoint.sh

USER runner
ENTRYPOINT ["/home/runner/entrypoint.sh"]
```

*(Check [actions/runner releases](https://github.com/actions/runner/releases) for the latest `RUNNER_VERSION`, or swap `x64` for `arm64` if you're on a Raspberry Pi or Apple Silicon.)*

### `entrypoint.sh`

This script registers the runner on startup, starts listening, and cleanly removes the runner from GitHub when you stop the container:

```bash
#!/usr/bin/env bash
set -euo pipefail

: "${REPO_URL:?Set REPO_URL, e.g. https://github.com/user/repo}"
: "${RUNNER_TOKEN:?Set RUNNER_TOKEN from GitHub Actions settings}"

RUNNER_NAME="${RUNNER_NAME:-$(hostname)}"
RUNNER_LABELS="${RUNNER_LABELS:-self-hosted,linux,x64}"

cleanup() {
  echo "Removing runner..."
  ./config.sh remove --token "${RUNNER_TOKEN}" || true
}
trap cleanup SIGINT SIGTERM

./config.sh \
  --unattended \
  --replace \
  --url "${REPO_URL}" \
  --token "${RUNNER_TOKEN}" \
  --name "${RUNNER_NAME}" \
  --labels "${RUNNER_LABELS}"

./run.sh &
wait $!
```

Build and run it:

```bash
docker build -t my-gh-runner .
docker run -d --name gh-runner \
  -e REPO_URL="https://github.com/your-username/your-repo" \
  -e RUNNER_TOKEN="YOUR_1_HOUR_REGISTRATION_TOKEN" \
  my-gh-runner
```

*(For long-lived setups with a custom `Dockerfile`, you can exchange a PAT for a fresh registration token via the GitHub API inside `entrypoint.sh` before calling `./config.sh`, just like `myoung34/github-runner` does.)*

---

## 4. Point Your Workflow at Your New Runner

In `.github/workflows/ci.yml`, swap `runs-on: ubuntu-latest` for your runner's labels:

```yaml
jobs:
  build:
    runs-on: [self-hosted, linux, homelab]
    steps:
      - uses: actions/checkout@v4
      - name: Say hi from the container
        run: |
          uname -a
          whoami
```

Push a commit, watch the **Actions** tab, and enjoy zero queue time.

---

## 5. Four Gotchas That Bite Everyone Eventually

1. **Never use self-hosted runners on public repos.**
   If your repo is public, anyone on the internet can open a pull request that edits `.github/workflows/` and runs arbitrary commands inside your container (and on your local network). Keep self-hosted runners strictly for **private** repos or trusted orgs.
2. **Your container is NOT GitHub's `ubuntu-latest`.**
   GitHub's hosted VMs ship with ~80 GB of pre-installed compilers, Node, Python, Go, and databases. Your lean Ubuntu container has almost nothing. Either use `actions/setup-node` / `actions/setup-python` in your workflows, or bake the tools you need right into your `Dockerfile`.
3. **Leftover files between runs.**
   A persistent runner keeps `_work/` directories around across jobs. That makes builds fast, but a dirty workspace can cause weird bugs. If you want a fresh slate every single job, pass `--ephemeral` to `./config.sh` (or set `EPHEMERAL=1` in `myoung34/github-runner`) and let `restart: unless-stopped` spin up a clean runner after each job.
4. **Disk space silently disappears.**
   Build caches, `node_modules`, and Docker images pile up fast. Every once in a while, run `docker system prune -af` on the host (or put it on a weekly cron) before your server hits 100% disk and everything mysteriously breaks.
