(function () {
  const root = document.getElementById("unikernel-demo");
  if (!root) return;

  const MODULES = [
    {
      id: "core",
      name: "LibOS Core + App",
      kb: 420,
      ms: 5,
      syscalls: 8,
      syscallList: ["read", "write", "mmap", "munmap", "brk", "clock_gettime", "futex", "exit_group"],
      locked: true,
      on: true,
    },
    {
      id: "virtio",
      name: "VirtIO-Net Driver",
      kb: 260,
      ms: 3,
      syscalls: 4,
      syscallList: ["ioctl", "poll", "epoll_wait", "epoll_ctl"],
      locked: true,
      on: true,
    },
    {
      id: "lwip",
      name: "TCP/IP (lwIP)",
      kb: 540,
      ms: 3,
      syscalls: 6,
      syscallList: ["socket", "bind", "listen", "accept4", "setsockopt", "getsockname"],
      locked: false,
      on: true,
    },
    {
      id: "http",
      name: "HTTP Micro-server",
      kb: 310,
      ms: 2,
      syscalls: 3,
      syscallList: ["recvfrom", "sendto", "shutdown"],
      locked: false,
      on: true,
    },
    {
      id: "tls",
      name: "TLS 1.3 (mbedTLS)",
      kb: 690,
      ms: 4,
      syscalls: 5,
      syscallList: ["getrandom", "mprotect", "rt_sigaction", "nanosleep", "close"],
      locked: false,
      on: false,
    },
    {
      id: "rofs",
      name: "9pfs / Read-Only FS",
      kb: 380,
      ms: 3,
      syscalls: 7,
      syscallList: ["openat", "fstat", "lseek", "pread64", "getdents64", "readlinkat", "statx"],
      locked: false,
      on: false,
    },
  ];

  const QUICK_COMMANDS = [
    { cmd: "help", danger: false },
    { cmd: "kraft build", danger: false },
    { cmd: "kraft run", danger: false },
    { cmd: "curl /", danger: false },
    { cmd: "ps", danger: false },
    { cmd: "ls /", danger: false },
    { cmd: "syscalls", danger: false },
    { cmd: "enable tls", danger: false },
    { cmd: "exec /bin/sh", danger: true },
    { cmd: "clear", danger: false },
  ];

  const ALL_COMMANDS = [
    "help",
    "kraft build",
    "kraft run",
    "kraft stop",
    "curl /",
    "curl https://localhost:8443",
    "status",
    "modules",
    "enable lwip",
    "enable http",
    "enable tls",
    "enable rofs",
    "disable lwip",
    "disable http",
    "disable tls",
    "disable rofs",
    "ps",
    "ls /",
    "cat /www/index.html",
    "cat Kraftfile",
    "syscalls",
    "uname -a",
    "free -h",
    "whoami",
    "exec /bin/sh",
    "clear",
  ];

  root.innerHTML = `
    <div class="uk-lab">
      <div class="uk-lab-header">
        <div>
          <span class="uk-lab-badge"><span class="uk-lab-dot"></span>Interactive Lab</span>
          <h3 class="uk-lab-title">Unikernel vs. Container vs. VM</h3>
        </div>
        <div class="uk-lab-actions">
          <button type="button" class="uk-btn uk-btn--primary" id="uk-boot-btn">▶ Run Cold Boot</button>
          <button type="button" class="uk-btn uk-btn--danger" id="uk-sec-btn">🛡 Test exec /bin/sh</button>
        </div>
      </div>

      <div class="uk-section-label">1. Select Micro-Libraries to Link into Your Unikernel</div>
      <div class="uk-modules" id="uk-modules"></div>

      <div class="uk-metrics">
        <div class="uk-stat">
          <div class="uk-stat-label">Unikernel Image</div>
          <div class="uk-stat-val uk-stat-val--coral" id="uk-size">—</div>
          <div class="uk-stat-sub">vs. ~95 MB Docker · ~1.2 GB VM</div>
        </div>
        <div class="uk-stat">
          <div class="uk-stat-label">Estimated Cold Boot</div>
          <div class="uk-stat-val uk-stat-val--violet" id="uk-boot-est">—</div>
          <div class="uk-stat-sub">Direct on KVM / Firecracker</div>
        </div>
        <div class="uk-stat">
          <div class="uk-stat-label">Attack Surface</div>
          <div class="uk-stat-val" id="uk-surface">—</div>
          <div class="uk-stat-sub">No /bin/sh · No fork() · Immutable</div>
        </div>
      </div>

      <div class="uk-section-label">2. Cold Boot Race (Visual Scale)</div>
      <div class="uk-race">
        <div>
          <div class="uk-lane-top">
            <span class="uk-lane-name">Unikernel (your configuration)</span>
            <span class="uk-lane-time" id="uk-time-uk">Ready</span>
          </div>
          <div class="uk-track"><div class="uk-bar uk-bar--unikernel" id="uk-bar-uk"></div></div>
        </div>
        <div>
          <div class="uk-lane-top">
            <span class="uk-lane-name">Linux Container (Docker + Alpine)</span>
            <span class="uk-lane-time" id="uk-time-ct">Ready</span>
          </div>
          <div class="uk-track"><div class="uk-bar uk-bar--container" id="uk-bar-ct"></div></div>
        </div>
        <div>
          <div class="uk-lane-top">
            <span class="uk-lane-name">Virtual Machine (Ubuntu Cloud)</span>
            <span class="uk-lane-time" id="uk-time-vm">Ready</span>
          </div>
          <div class="uk-track"><div class="uk-bar uk-bar--vm" id="uk-bar-vm"></div></div>
        </div>
      </div>

      <div class="uk-section-label">3. Interactive Hypervisor Shell &amp; Serial Console</div>
      <div class="uk-terminal" id="uk-terminal">
        <div class="uk-term-bar">
          <div class="uk-term-left">
            <span class="uk-term-dots"><span></span><span></span><span></span></span>
            <span>kraft@kvm — qemu-system-x86_64 serial console</span>
          </div>
          <span class="uk-term-status" id="uk-term-status">STOPPED</span>
        </div>
        <div class="uk-console" id="uk-console" aria-live="polite"></div>
        <form class="uk-prompt-row" id="uk-prompt-form" autocomplete="off">
          <label class="uk-prompt-label" for="uk-shell-input">kraft@kvm:~$</label>
          <input
            type="text"
            class="uk-prompt-input"
            id="uk-shell-input"
            placeholder="Type a command (help, kraft run, curl /, ps, ls /, exec /bin/sh)..."
            spellcheck="false"
            aria-label="Interactive unikernel shell input"
          />
        </form>
      </div>
      <div class="uk-quick-cmds" id="uk-quick-cmds">
        <span class="uk-quick-label">Try:</span>
      </div>
    </div>
  `;

  const modulesEl = document.getElementById("uk-modules");
  const sizeEl = document.getElementById("uk-size");
  const bootEstEl = document.getElementById("uk-boot-est");
  const surfaceEl = document.getElementById("uk-surface");
  const bootBtn = document.getElementById("uk-boot-btn");
  const secBtn = document.getElementById("uk-sec-btn");
  const consoleEl = document.getElementById("uk-console");
  const termStatusEl = document.getElementById("uk-term-status");
  const promptForm = document.getElementById("uk-prompt-form");
  const shellInput = document.getElementById("uk-shell-input");
  const quickCmdsEl = document.getElementById("uk-quick-cmds");

  const barUk = document.getElementById("uk-bar-uk");
  const barCt = document.getElementById("uk-bar-ct");
  const barVm = document.getElementById("uk-bar-vm");
  const timeUk = document.getElementById("uk-time-uk");
  const timeCt = document.getElementById("uk-time-ct");
  const timeVm = document.getElementById("uk-time-vm");

  let animFrame = null;
  let raceTimers = [];
  let isRunning = false;
  const cmdHistory = [];
  let historyIdx = -1;

  const escapeHtml = (str) =>
    String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const getMod = (id) => MODULES.find((m) => m.id === id);

  const getTotals = () => {
    const enabled = MODULES.filter((m) => m.on);
    const kb = enabled.reduce((s, m) => s + m.kb, 0);
    const ms = enabled.reduce((s, m) => s + m.ms, 0);
    const syscalls = enabled.reduce((s, m) => s + m.syscalls, 0);
    const syscallList = enabled.flatMap((m) => m.syscallList);
    return { enabled, kb, ms, syscalls, syscallList };
  };

  const setRunning = (running) => {
    isRunning = running;
    termStatusEl.textContent = running ? "RUNNING (RING 0)" : "STOPPED";
    termStatusEl.classList.toggle("is-running", running);
  };

  const logLine = (html) => {
    const line = document.createElement("div");
    line.innerHTML = html;
    consoleEl.appendChild(line);
    consoleEl.scrollTop = consoleEl.scrollHeight;
  };

  const printBanner = () => {
    const { kb, ms } = getTotals();
    logLine(
      `<span class="uk-log-accent">Unikernel Interactive Console</span> <span class="uk-log-dim">— image ${(kb / 1024).toFixed(2)} MB (~${ms} ms cold boot)</span>`
    );
    logLine(
      `<span class="uk-log-dim">Type</span> <code>help</code> <span class="uk-log-dim">for commands, use ↑/↓ for history, Tab to autocomplete, or click a chip below.</span>`
    );
  };

  const renderModules = () => {
    modulesEl.innerHTML = "";
    MODULES.forEach((mod) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `uk-mod${mod.on ? " is-on" : ""}${mod.locked ? " is-locked" : ""}`;
      btn.innerHTML = `<span>${mod.on ? "✓" : "+"} ${mod.name}</span><small>${mod.kb} KB</small>`;
      if (!mod.locked) {
        btn.addEventListener("click", () => {
          mod.on = !mod.on;
          renderModules();
          updateMetrics();
          const { kb, ms } = getTotals();
          logLine(
            `<span class="uk-log-dim">[config] ${mod.on ? "Linked" : "Removed"} ${mod.name} → image ${(kb / 1024).toFixed(2)} MB (~${ms} ms cold boot)</span>`
          );
        });
      }
      modulesEl.appendChild(btn);
    });
  };

  const updateMetrics = () => {
    const { kb, ms, syscalls } = getTotals();
    sizeEl.textContent = `${(kb / 1024).toFixed(2)} MB`;
    bootEstEl.textContent = `${ms} ms`;
    surfaceEl.textContent = `${syscalls} syscalls`;
  };

  const clearRace = () => {
    if (animFrame) cancelAnimationFrame(animFrame);
    raceTimers.forEach((id) => clearTimeout(id));
    raceTimers = [];
  };

  const runBootRace = (clearFirst = false) => {
    clearRace();
    const { enabled, kb, ms } = getTotals();
    const ctMs = 420;
    const vmMs = 6800;

    // Gentle visual scaling so the contrast plays out clearly over ~3.6 seconds
    const visUk = Math.max(120, ms * 14);
    const visCt = 1050;
    const visVm = 3600;

    barUk.style.width = "0%";
    barCt.style.width = "0%";
    barVm.style.width = "0%";
    timeUk.textContent = "Booting...";
    timeCt.textContent = "Booting...";
    timeVm.textContent = "Booting...";

    if (clearFirst) consoleEl.innerHTML = "";
    logLine(
      `<span class="uk-log-accent">[0.000s]</span> Booting KVM micro-VM with single-address-space image (${(kb / 1024).toFixed(2)} MB)...`
    );
    logLine(
      `<span class="uk-log-accent">[0.003s]</span> Linked micro-libraries: ${enabled.map((m) => m.id).join(", ")}`
    );

    const start = performance.now();
    let ukDone = false;
    let ctDone = false;
    let vmDone = false;

    const tick = (now) => {
      const elapsed = now - start;

      const pUk = Math.min(1, elapsed / visUk);
      const pCt = Math.min(1, elapsed / visCt);
      const pVm = Math.min(1, elapsed / visVm);

      barUk.style.width = `${(pUk * 100).toFixed(1)}%`;
      barCt.style.width = `${(pCt * 100).toFixed(1)}%`;
      barVm.style.width = `${(pVm * 100).toFixed(1)}%`;

      if (pUk >= 1 && !ukDone) {
        ukDone = true;
        setRunning(true);
        const hasHttp = getMod("lwip").on && getMod("http").on;
        const hasTls = hasHttp && getMod("tls").on;
        const portNote = hasTls ? ":8080 & :8443" : hasHttp ? ":8080" : "no HTTP listener";
        timeUk.textContent = `✓ ${ms} ms${hasHttp ? " (HTTP 200 OK)" : ""}`;
        logLine(
          `<span class="uk-log-ok">[0.${String(ms).padStart(3, "0")}s] [UNIKERNEL READY]</span> Running in ring 0 (${portNote}) — cold boot completed in ${ms} ms.`
        );
      }

      if (pCt >= 1 && !ctDone) {
        ctDone = true;
        timeCt.textContent = `✓ ${ctMs} ms`;
        logLine(
          `<span class="uk-log-warn">[0.${ctMs}s] [CONTAINER READY]</span> containerd + namespaces + overlayfs ready (~${Math.round(ctMs / ms)}× slower than unikernel).`
        );
      }

      if (pVm >= 1 && !vmDone) {
        vmDone = true;
        timeVm.textContent = `✓ ${(vmMs / 1000).toFixed(1)} s`;
        logLine(
          `<span class="uk-log-accent">[6.800s] [VM READY]</span> BIOS → GRUB → Linux Kernel → systemd → service ready (~${Math.round(vmMs / ms)}× slower).`
        );
      }

      if (!vmDone) {
        animFrame = requestAnimationFrame(tick);
      }
    };

    animFrame = requestAnimationFrame(tick);
  };

  const runSecurityTest = (attempted = "exec /bin/sh") => {
    clearRace();
    logLine(
      `<span class="uk-log-warn">[security]</span> Simulating RCE payload: <code>${escapeHtml(attempted)}</code>`
    );

    raceTimers.push(
      setTimeout(() => {
        logLine(
          `<span class="uk-log-err">[VM / Standard Container]</span> /bin/sh found → interactive shell spawned (broad surface: ~330+ syscalls &amp; POSIX utilities).`
        );
      }, 240)
    );

    raceTimers.push(
      setTimeout(() => {
        logLine(
          `<span class="uk-log-ok">[Unikernel]</span> BLOCKED BY DESIGN → ENOENT / ENOSYS: no /bin/sh binary, no multi-process table, and fork()/execve() are not linked.`
        );
        logLine(
          `<span class="uk-log-accent">[Result]</span> Because only the app and its minimal micro-libraries were compiled into the image, the exploit has no shell or interpreter to invoke.`
        );
      }, 620)
    );
  };

  const runCommand = (rawInput) => {
    const trimmed = rawInput.trim();
    if (!trimmed) return;

    cmdHistory.push(trimmed);
    historyIdx = cmdHistory.length;

    logLine(
      `<span class="uk-log-accent">kraft@kvm:~$</span> <span class="uk-log-cmd">${escapeHtml(trimmed)}</span>`
    );

    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg1 = (parts[1] || "").toLowerCase();
    const rest = parts.slice(1).join(" ");

    if (cmd === "clear" || cmd === "cls") {
      consoleEl.innerHTML = "";
      return;
    }

    if (cmd === "help" || cmd === "?") {
      logLine(`<span class="uk-log-accent">Available commands:</span>`);
      logLine(`  <code>kraft build</code>          Compile unikernel image with current micro-libraries`);
      logLine(`  <code>kraft run</code>            Boot unikernel &amp; run the Cold Boot Race`);
      logLine(`  <code>kraft stop</code>           Halt the running unikernel micro-VM`);
      logLine(`  <code>curl /</code>               Send an HTTP/HTTPS request to the unikernel`);
      logLine(`  <code>status</code>               Inspect VM state, image size, and listening ports`);
      logLine(`  <code>modules</code>              List available micro-libraries and IDs`);
      logLine(`  <code>enable|disable &lt;id&gt;</code>  Toggle a module (lwip, http, tls, rofs)`);
      logLine(`  <code>ps</code>                   Inspect single-address-space process table`);
      logLine(`  <code>ls /</code> / <code>cat &lt;file&gt;</code>    Explore read-only filesystem (requires 9pfs)`);
      logLine(`  <code>syscalls</code>             Show active compiled syscall whitelist`);
      logLine(`  <code>uname -a</code> / <code>free -h</code>   Show kernel info and memory footprint`);
      logLine(`  <code>exec /bin/sh</code>         Test an RCE shell-spawn payload against the unikernel`);
      logLine(`  <code>clear</code>                Clear console output`);
      return;
    }

    if ((cmd === "kraft" && arg1 === "build") || cmd === "build") {
      const { enabled, kb, ms, syscalls } = getTotals();
      logLine(`<span class="uk-log-dim">[kraft] Resolving Kraftfile (spec v0.6, arch=x86_64, plat=kvm)...</span>`);
      logLine(`[kraft] Linking ${enabled.length} micro-libraries: ${enabled.map((m) => m.id).join(", ")}`);
      logLine(`[kraft] Dead-code elimination stripped unused drivers &amp; POSIX shells.`);
      logLine(
        `<span class="uk-log-ok">[ok] Built hello-unikernel_kvm-x86_64 (${(kb / 1024).toFixed(2)} MB · ${syscalls} syscalls · ~${ms} ms boot)</span>`
      );
      return;
    }

    if ((cmd === "kraft" && arg1 === "run") || cmd === "run" || cmd === "boot") {
      runBootRace(false);
      return;
    }

    if ((cmd === "kraft" && arg1 === "stop") || cmd === "stop") {
      if (!isRunning) {
        logLine(`<span class="uk-log-dim">Unikernel is already stopped.</span>`);
      } else {
        setRunning(false);
        logLine(`<span class="uk-log-warn">[kvm] Micro-VM halted cleanly (0.8 ms teardown).</span>`);
      }
      return;
    }

    if (cmd === "status") {
      const { enabled, kb, ms, syscalls } = getTotals();
      const hasHttp = getMod("lwip").on && getMod("http").on;
      const hasTls = hasHttp && getMod("tls").on;
      const ports = hasTls ? "8080/tcp, 8443/tcp (TLS 1.3)" : hasHttp ? "8080/tcp" : "none";
      logLine(`State:      ${isRunning ? '<span class="uk-log-ok">RUNNING (ring 0)</span>' : '<span class="uk-log-dim">STOPPED</span>'}`);
      logLine(`Image:      ${(kb / 1024).toFixed(2)} MB (${enabled.map((m) => m.id).join(", ")})`);
      logLine(`Cold Boot:  ~${ms} ms · Surface: ${syscalls} syscalls`);
      logLine(`Listeners:  ${ports}`);
      return;
    }

    if (cmd === "modules" || cmd === "libs") {
      MODULES.forEach((m) => {
        const flag = m.on ? '<span class="uk-log-ok">[ON ]</span>' : '<span class="uk-log-dim">[OFF]</span>';
        const lock = m.locked ? ' <span class="uk-log-dim">(required)</span>' : "";
        logLine(`  ${flag} <code>${m.id.padEnd(6, " ")}</code> ${m.name} (${m.kb} KB, +${m.syscalls} syscalls)${lock}`);
      });
      logLine(`<span class="uk-log-dim">Toggle any optional library with: enable &lt;id&gt; or disable &lt;id&gt;</span>`);
      return;
    }

    if (cmd === "enable" || cmd === "disable") {
      const target = getMod(arg1);
      if (!target) {
        logLine(
          `<span class="uk-log-err">Unknown module "${escapeHtml(arg1 || "")}".</span> Valid IDs: <code>lwip</code>, <code>http</code>, <code>tls</code>, <code>rofs</code>.`
        );
        return;
      }
      if (target.locked) {
        logLine(`<span class="uk-log-warn">${target.name} (${target.id}) is required and cannot be disabled.</span>`);
        return;
      }
      const nextOn = cmd === "enable";
      target.on = nextOn;
      renderModules();
      updateMetrics();
      const { kb, ms } = getTotals();
      logLine(
        `<span class="uk-log-ok">${nextOn ? "Enabled" : "Disabled"} ${target.name}</span> → new image ${(kb / 1024).toFixed(2)} MB (~${ms} ms cold boot).`
      );
      return;
    }

    if (cmd === "curl") {
      const targetUrl = rest || "http://localhost:8080/";
      const wantsHttps = targetUrl.startsWith("https://") || targetUrl.includes(":8443");
      const { kb, ms } = getTotals();

      if (!isRunning) {
        setRunning(true);
        barUk.style.width = "100%";
        timeUk.textContent = `✓ ${ms} ms (scale-to-zero)`;
        logLine(
          `<span class="uk-log-accent">[scale-to-zero]</span> Incoming request cold-booted unikernel in ${ms} ms.`
        );
      }

      if (!getMod("lwip").on) {
        logLine(
          `<span class="uk-log-err">curl: (7) Network unreachable — TCP/IP (lwIP) is not linked.</span> Run <code>enable lwip</code>.`
        );
        return;
      }
      if (!getMod("http").on) {
        logLine(
          `<span class="uk-log-err">curl: (7) Failed to connect — HTTP Micro-server is not linked.</span> Run <code>enable http</code>.`
        );
        return;
      }
      if (wantsHttps && !getMod("tls").on) {
        logLine(
          `<span class="uk-log-err">curl: (35) TLS handshake failed — TLS 1.3 (mbedTLS) is not linked.</span> Run <code>enable tls</code>.`
        );
        return;
      }

      const proto = wantsHttps ? "TLSv1.3 (mbedTLS) / HTTP/1.1" : "HTTP/1.1";
      logLine(`<span class="uk-log-ok">&lt; ${proto} 200 OK</span>`);
      logLine(`<span class="uk-log-dim">&lt; Server: unikernel-libos/0.6 · Latency: 0.4 ms</span>`);
      logLine(
        `{"status":"ok","runtime":"unikernel","image_mb":${(kb / 1024).toFixed(2)},"boot_ms":${ms},"tls":${getMod("tls").on}}`
      );
      return;
    }

    if (cmd === "ps") {
      logLine(`PID   MODE    RSS      COMMAND`);
      logLine(
        `1     ring0   4.1 MB   /server <span class="uk-log-dim">[single address space — no init, no sshd, no shell]</span>`
      );
      return;
    }

    if (cmd === "ls") {
      if (!getMod("rofs").on) {
        logLine(
          `<span class="uk-log-warn">ENOSYS: no filesystem compiled into this unikernel image.</span> Run <code>enable rofs</code> to mount a read-only 9pfs.`
        );
        return;
      }
      logLine(`<span class="uk-log-dim">Mounted 9pfs (read-only):</span>`);
      logLine(`  r-xr-xr-x   420 KB   /server`);
      logLine(`  r--r--r--     1 KB   /etc/mime.types`);
      logLine(`  r--r--r--     1 KB   /www/index.html`);
      logLine(`  r--r--r--     1 KB   /Kraftfile`);
      return;
    }

    if (cmd === "cat") {
      if (!getMod("rofs").on) {
        logLine(
          `<span class="uk-log-warn">ENOSYS: no filesystem linked.</span> Run <code>enable rofs</code> first.`
        );
        return;
      }
      if (arg1 === "/www/index.html" || arg1 === "index.html") {
        logLine(`&lt;h1&gt;Hello from a 1.5 MB Unikernel!&lt;/h1&gt;`);
      } else if (arg1 === "kraftfile" || arg1 === "/kraftfile") {
        logLine(`spec: v0.6\nname: hello-unikernel\nruntime: base:latest\ncmd: ["/server"]`);
      } else if (arg1 === "/etc/mime.types") {
        logLine(`text/html html\napplication/json json\ntext/plain txt`);
      } else {
        logLine(
          `<span class="uk-log-err">ENOENT: ${escapeHtml(rest || "(missing path)")}</span> — try <code>cat /www/index.html</code> or <code>cat Kraftfile</code>.`
        );
      }
      return;
    }

    if (cmd === "syscalls") {
      const { syscalls, syscallList } = getTotals();
      logLine(
        `<span class="uk-log-accent">Active syscall whitelist (${syscalls} vs. ~330+ on standard Linux):</span>`
      );
      logLine(`  ${syscallList.join(", ")}`);
      logLine(`<span class="uk-log-ok">Disabled / not linked:</span> fork, vfork, execve, ptrace, mount, chmod, setuid...`);
      return;
    }

    if (cmd === "uname") {
      logLine(`Unikraft 0.17.0 hello-unikernel x86_64 LibOS (single-address-space, no Linux kernel)`);
      return;
    }

    if (cmd === "free" || cmd === "mem") {
      const { kb } = getTotals();
      const ramMb = (kb / 1024 + 2.6).toFixed(1);
      logLine(`Runtime               RAM Used    Image Size`);
      logLine(`<span class="uk-log-ok">Unikernel (active)    ${ramMb.padEnd(10, " ")}  ${(kb / 1024).toFixed(2)} MB</span>`);
      logLine(`Docker (Alpine)       ~96 MB      ~95 MB`);
      logLine(`Ubuntu Cloud VM       ~512 MB     ~1,200 MB`);
      return;
    }

    if (cmd === "whoami") {
      logLine(`ring0 <span class="uk-log-dim">(single-user address space — no UID/GID or /etc/passwd)</span>`);
      return;
    }

    if (
      cmd === "exec" ||
      cmd === "/bin/sh" ||
      cmd === "sh" ||
      cmd === "bash" ||
      cmd === "ssh" ||
      cmd === "sudo" ||
      cmd === "fork" ||
      cmd === "rm"
    ) {
      runSecurityTest(trimmed);
      return;
    }

    logLine(
      `<span class="uk-log-err">command not found: ${escapeHtml(cmd)}</span> <span class="uk-log-dim">— remember, a unikernel has no /bin/sh! Type</span> <code>help</code> <span class="uk-log-dim">to see available console commands.</span>`
    );
  };

  // Render quick-command chips
  QUICK_COMMANDS.forEach(({ cmd, danger }) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = `uk-chip${danger ? " uk-chip--danger" : ""}`;
    chip.textContent = cmd;
    chip.addEventListener("click", () => {
      runCommand(cmd);
      shellInput.focus();
    });
    quickCmdsEl.appendChild(chip);
  });

  promptForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = shellInput.value;
    shellInput.value = "";
    runCommand(val);
  });

  shellInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp") {
      if (cmdHistory.length > 0 && historyIdx > 0) {
        e.preventDefault();
        historyIdx -= 1;
        shellInput.value = cmdHistory[historyIdx];
      }
    } else if (e.key === "ArrowDown") {
      if (cmdHistory.length > 0) {
        e.preventDefault();
        if (historyIdx < cmdHistory.length - 1) {
          historyIdx += 1;
          shellInput.value = cmdHistory[historyIdx];
        } else {
          historyIdx = cmdHistory.length;
          shellInput.value = "";
        }
      }
    } else if (e.key === "Tab") {
      const val = shellInput.value.trim().toLowerCase();
      if (!val) return;
      const matches = ALL_COMMANDS.filter((c) => c.startsWith(val));
      if (matches.length === 1) {
        e.preventDefault();
        shellInput.value = matches[0];
      } else if (matches.length > 1) {
        e.preventDefault();
        logLine(`<span class="uk-log-dim">Suggestions: ${matches.join("  ")}</span>`);
      }
    }
  });

  consoleEl.addEventListener("click", () => {
    const sel = window.getSelection();
    if (!sel || sel.toString().length === 0) {
      shellInput.focus();
    }
  });

  bootBtn.addEventListener("click", () => runBootRace(false));
  secBtn.addEventListener("click", () => runSecurityTest("exec /bin/sh"));

  renderModules();
  updateMetrics();
  printBanner();
})();
