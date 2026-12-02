---
title: "Unikernels: What They Are, How They Work, and an Interactive Demo"
date: 2026-12-02 08:00:00
tags:
  - unikernel
  - cloud
  - linux
  - virtualization
  - security
categories:
  - cloud
  - systems
---

When we deploy a microservice to the cloud, we almost always ship far more than our application actually needs: a general-purpose kernel with hundreds of drivers, userland utilities, interactive shells, background daemons, and abstraction layers built for multi-user computers.

**Unikernels** take a radically leaner approach: you compile your application together with **only the operating-system micro-libraries it actually uses**, producing a single immutable, single-address-space image that boots directly on a hypervisor (such as KVM, Xen, or Firecracker).

## How Do Unikernels Differ from VMs and Containers?

In a traditional virtual machine, every instance runs a full guest operating system. Containers (Docker/OCI) remove the duplicated guest OS, yet every container on a host still shares the same monolithic Linux kernel.

A **unikernel** combines the best properties of both:

- **Hardware-level isolation:** each instance runs directly on the hypervisor as an independent micro-VM.
- **Tiny footprint:** instead of hundreds of megabytes or gigabytes, an image typically weighs **1–15 MB**.
- **Millisecond cold boots:** with no `systemd`, init scripts, or idle background services, the app starts answering traffic in **5–30 ms** (ideal for *scale-to-zero* and *edge computing*).
- **Minimal attack surface:** with no `/bin/sh`, no `ssh`, no `fork()`, and no unused syscalls, classic remote code execution (RCE) payloads have nothing to invoke.

| Characteristic | Traditional VM | Container (Docker) | Unikernel |
| :--- | :--- | :--- | :--- |
| **Typical image size** | 500 MB – 4 GB | 20 MB – 300 MB | 1 MB – 15 MB |
| **Cold boot time** | Seconds (5–30 s) | Hundreds of ms (200–800 ms) | Milliseconds (5–30 ms) |
| **Isolation boundary** | Hardware (Hypervisor) | Namespaces / cgroups (shared kernel) | Hardware (Hypervisor) |
| **Shell / SSH** | Yes | Optional (very common) | No (immutable image) |
| **Best fit** | General / legacy workloads | Standard microservices | Edge, IoT, serverless, security-critical networking |

## Interactive Demo & Shell

Experiment below with how toggling micro-libraries affects image size, cold-boot speed, and syscall surface. You can launch the **Cold Boot Race**, trigger an **`exec /bin/sh` intrusion test**, or type directly into the **interactive hypervisor console** (try `help`, `kraft build`, `kraft run`, `curl /`, `ps`, `ls /`, `syscalls`, `enable tls`, or `exec /bin/sh`):

{% raw %}
<link rel="stylesheet" href="/blog/demos/unikernel-demo.css">
<div id="unikernel-demo"></div>
<script src="/blog/demos/unikernel-demo.js" defer></script>
{% endraw %}

## The Unikernel Ecosystem

Several mature projects exist today depending on your language and how much POSIX compatibility you want:

1. **Unikraft:** one of the most active projects (CNCF / Linux Foundation). It works like a modular "unikernel compiler" that assembles micro-libraries for C, C++, Rust, Go, Python, or Node.js workloads.
2. **MirageOS:** written in OCaml, focused on ultra-secure, strongly typed network services.
3. **Nanos (with `ops`):** designed to run existing Linux ELF binaries (Go, Node, Python, Rust) as unikernels without rewriting application code.
4. **OSv:** engineered for enterprise cloud workloads (especially JVM and Linux binaries) with minimal virtualization overhead.
5. **Unikernel Linux (UKL):** a research initiative that compiles the Linux kernel itself together with `glibc` and your application into a single address-space binary.

## Hands-On Example with Unikraft (`kraft`)

To run a minimal HTTP service as a unikernel locally on KVM/QEMU, define a `Kraftfile` specifying the runtime and entrypoint:

```yaml
spec: v0.6

name: hello-unikernel

runtime: base:latest

rootfs: ./Dockerfile

cmd: ["/server"]
```

Then build and boot the micro-image with two commands:

```bash
# Compile the single-address-space image for KVM (x86_64)
kraft build --plat qemu --arch x86_64

# Boot the unikernel and forward port 8080
kraft run -p 8080:8080 --plat qemu --arch x86_64
```

Within milliseconds, the server responds at `http://localhost:8080` without ever booting a traditional operating system underneath.

## When Should You Use Them?

Unikernels do require a stricter operational workflow than containers — you cannot run `docker exec -it` to poke around inside a live instance, so you rely on structured telemetry, logs, and automated testing before shipping. Still, for **scale-to-zero serverless workloads, memory-constrained edge/IoT devices, high-speed network proxies, and security-sensitive services**, their minimal, immutable model is tough to beat.
