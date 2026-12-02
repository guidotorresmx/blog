(function () {
  const root = document.getElementById("unikernel-demo");
  if (!root) return;

  const MODULES = [
    { id: "core", name: "LibOS Core + App", kb: 420, ms: 5, syscalls: 8, locked: true, on: true },
    { id: "virtio", name: "VirtIO-Net Driver", kb: 260, ms: 3, syscalls: 4, locked: true, on: true },
    { id: "lwip", name: "TCP/IP (lwIP)", kb: 540, ms: 3, syscalls: 6, locked: false, on: true },
    { id: "http", name: "HTTP Micro-server", kb: 310, ms: 2, syscalls: 3, locked: false, on: true },
    { id: "tls", name: "TLS 1.3 (mbedTLS)", kb: 690, ms: 4, syscalls: 5, locked: false, on: false },
    { id: "rofs", name: "9pfs / Read-Only FS", kb: 380, ms: 3, syscalls: 7, locked: false, on: false },
  ];

  root.innerHTML = `
    <div class="uk-lab">
      <div class="uk-lab-header">
        <div>
          <span class="uk-lab-badge"><span class="uk-lab-dot"></span>Demo interactiva</span>
          <h3 class="uk-lab-title">Laboratorio: Unikernel vs. Contenedor vs. VM</h3>
        </div>
        <div class="uk-lab-actions">
          <button type="button" class="uk-btn uk-btn--primary" id="uk-boot-btn">▶ Simular Cold Boot</button>
          <button type="button" class="uk-btn uk-btn--danger" id="uk-sec-btn">🛡 Probar exec /bin/sh</button>
        </div>
      </div>

      <div class="uk-section-label">1. Selecciona las micro-librerías de tu Unikernel</div>
      <div class="uk-modules" id="uk-modules"></div>

      <div class="uk-metrics">
        <div class="uk-stat">
          <div class="uk-stat-label">Imagen Unikernel</div>
          <div class="uk-stat-val uk-stat-val--coral" id="uk-size">—</div>
          <div class="uk-stat-sub">vs. ~95 MB Docker · ~1.2 GB VM</div>
        </div>
        <div class="uk-stat">
          <div class="uk-stat-label">Arranque estimado</div>
          <div class="uk-stat-val uk-stat-val--violet" id="uk-boot-est">—</div>
          <div class="uk-stat-sub">Directo sobre KVM / Firecracker</div>
        </div>
        <div class="uk-stat">
          <div class="uk-stat-label">Superficie de ataque</div>
          <div class="uk-stat-val" id="uk-surface">—</div>
          <div class="uk-stat-sub">Sin /bin/sh · Sin fork() · Inmutable</div>
        </div>
      </div>

      <div class="uk-section-label">2. Carrera de arranque en frío (escala visual)</div>
      <div class="uk-race">
        <div>
          <div class="uk-lane-top">
            <span class="uk-lane-name">Unikernel (tu configuración)</span>
            <span class="uk-lane-time" id="uk-time-uk">Listo</span>
          </div>
          <div class="uk-track"><div class="uk-bar uk-bar--unikernel" id="uk-bar-uk"></div></div>
        </div>
        <div>
          <div class="uk-lane-top">
            <span class="uk-lane-name">Contenedor Linux (Docker + Alpine)</span>
            <span class="uk-lane-time" id="uk-time-ct">Listo</span>
          </div>
          <div class="uk-track"><div class="uk-bar uk-bar--container" id="uk-bar-ct"></div></div>
        </div>
        <div>
          <div class="uk-lane-top">
            <span class="uk-lane-name">Máquina Virtual (Ubuntu Cloud)</span>
            <span class="uk-lane-time" id="uk-time-vm">Listo</span>
          </div>
          <div class="uk-track"><div class="uk-bar uk-bar--vm" id="uk-bar-vm"></div></div>
        </div>
      </div>

      <div class="uk-section-label">3. Consola serial simulada (QEMU / KVM)</div>
      <div class="uk-console" id="uk-console" aria-live="polite"></div>
    </div>
  `;

  const modulesEl = document.getElementById("uk-modules");
  const sizeEl = document.getElementById("uk-size");
  const bootEstEl = document.getElementById("uk-boot-est");
  const surfaceEl = document.getElementById("uk-surface");
  const bootBtn = document.getElementById("uk-boot-btn");
  const secBtn = document.getElementById("uk-sec-btn");
  const consoleEl = document.getElementById("uk-console");

  const barUk = document.getElementById("uk-bar-uk");
  const barCt = document.getElementById("uk-bar-ct");
  const barVm = document.getElementById("uk-bar-vm");
  const timeUk = document.getElementById("uk-time-uk");
  const timeCt = document.getElementById("uk-time-ct");
  const timeVm = document.getElementById("uk-time-vm");

  let animFrame = null;
  let raceTimers = [];

  const getTotals = () => {
    const enabled = MODULES.filter((m) => m.on);
    const kb = enabled.reduce((s, m) => s + m.kb, 0);
    const ms = enabled.reduce((s, m) => s + m.ms, 0);
    const syscalls = enabled.reduce((s, m) => s + m.syscalls, 0);
    return { enabled, kb, ms, syscalls };
  };

  const logLine = (html) => {
    const line = document.createElement("div");
    line.innerHTML = html;
    consoleEl.appendChild(line);
    consoleEl.scrollTop = consoleEl.scrollHeight;
  };

  const resetConsole = () => {
    consoleEl.innerHTML = "";
    const { kb, ms } = getTotals();
    logLine(
      `<span class="uk-log-accent">$</span> kraft build --arch x86_64 --plat kvm  # imagen ${(kb / 1024).toFixed(2)} MB (~${ms} ms cold boot)`
    );
    logLine(
      `Pulsa <strong>Simular Cold Boot</strong> para comparar los tiempos de arranque o <strong>Probar exec /bin/sh</strong> para ver el aislamiento.`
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
          resetConsole();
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

  const runBootRace = () => {
    clearRace();
    const { enabled, kb, ms } = getTotals();
    const ctMs = 420;
    const vmMs = 6800;

    // Visual duration compressed gently so the user can watch the huge contrast in ~3.6s
    const visUk = Math.max(120, ms * 14);
    const visCt = 1050;
    const visVm = 3600;

    barUk.style.width = "0%";
    barCt.style.width = "0%";
    barVm.style.width = "0%";
    timeUk.textContent = "Arrancando...";
    timeCt.textContent = "Arrancando...";
    timeVm.textContent = "Arrancando...";

    consoleEl.innerHTML = "";
    logLine(`<span class="uk-log-accent">[0.000s]</span> Iniciando hipervisor KVM con imagen única (${(kb / 1024).toFixed(2)} MB)...`);
    logLine(`<span class="uk-log-accent">[0.003s]</span> Enlazando micro-librerías: ${enabled.map((m) => m.id).join(", ")}`);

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
        timeUk.textContent = `✓ ${ms} ms (HTTP 200 OK)`;
        logLine(
          `<span class="uk-log-ok">[0.${String(ms).padStart(3, "0")}s] [UNIKERNEL READY]</span> Servidor escuchando en :8080 — primera petición respondida en ${ms} ms.`
        );
      }

      if (pCt >= 1 && !ctDone) {
        ctDone = true;
        timeCt.textContent = `✓ ${ctMs} ms`;
        logLine(
          `<span class="uk-log-warn">[0.${ctMs}s] [CONTAINER READY]</span> containerd + namespace + runtime listos (~${Math.round(ctMs / ms)}× más lento que el unikernel).`
        );
      }

      if (pVm >= 1 && !vmDone) {
        vmDone = true;
        timeVm.textContent = `✓ ${(vmMs / 1000).toFixed(1)} s`;
        logLine(
          `<span class="uk-log-accent">[6.800s] [VM READY]</span> BIOS → GRUB → Kernel Linux → systemd → servicio listo (~${Math.round(vmMs / ms)}× más lento).`
        );
      }

      if (!vmDone) {
        animFrame = requestAnimationFrame(tick);
      }
    };

    animFrame = requestAnimationFrame(tick);
  };

  const runSecurityTest = () => {
    clearRace();
    consoleEl.innerHTML = "";
    logLine(`<span class="uk-log-warn">$</span> Simulación de ataque RCE: intentando ejecutar <code>execve("/bin/sh", ...)</code>`);

    raceTimers.push(
      setTimeout(() => {
        logLine(
          `<span class="uk-log-err">[VM / Contenedor estándar]</span> /bin/sh encontrado → shell interactiva abierta (superficie amplia: ~300+ syscalls, binarios POSIX).`
        );
      }, 280)
    );

    raceTimers.push(
      setTimeout(() => {
        logLine(
          `<span class="uk-log-ok">[Unikernel]</span> BLOQUEADO EN COMPILACIÓN → ENOENT / ENOSYS: no existe /bin/sh, no hay múltiples procesos ni llamada fork()/execve().`
        );
        logLine(
          `<span class="uk-log-accent">[Resultado]</span> Al compilar únicamente la aplicación con sus micro-librerías mínimas, el payload ni siquiera tiene un intérprete que invocar.`
        );
      }, 720)
    );
  };

  bootBtn.addEventListener("click", runBootRace);
  secBtn.addEventListener("click", runSecurityTest);

  renderModules();
  updateMetrics();
  resetConsole();
})();
