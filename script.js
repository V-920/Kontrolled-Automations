(() => {
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  const countdown = document.getElementById("releaseCountdown");
  if (countdown) {
    const releaseAt = new Date(2027, 0, 1, 0, 0, 0, 0);
    const fields = {
      days: document.getElementById("countdownDays"),
      hours: document.getElementById("countdownHours"),
      minutes: document.getElementById("countdownMinutes"),
      seconds: document.getElementById("countdownSeconds")
    };
    const caption = document.getElementById("countdownCaption");
    const updateCountdown = () => {
      const remaining = releaseAt.getTime() - Date.now();
      if (remaining <= 0) {
        countdown.hidden = true;
        if (caption) caption.textContent = "The planned release date has arrived.";
        return;
      }
      const totalSeconds = Math.floor(remaining / 1000);
      const values = {
        days: Math.floor(totalSeconds / 86400),
        hours: Math.floor((totalSeconds % 86400) / 3600),
        minutes: Math.floor((totalSeconds % 3600) / 60),
        seconds: totalSeconds % 60
      };
      Object.entries(values).forEach(([key, value]) => {
        if (fields[key]) fields[key].textContent = String(value).padStart(2, "0");
      });
    };
    updateCountdown();
    window.setInterval(updateCountdown, 1000);
  }

  const demoExamples = {
    email: {
      prompt: "When I label an email as “Personal Task”, create a Google Task with its subject and a short summary.",
      steps: [
        ["Gmail trigger", "Watch for labelled messages"],
        ["Check label", "Continue only for “Personal Task”"],
        ["Google Tasks", "Create a task from the email"],
        ["Confirmation", "Notify when the task is created"]
      ]
    },
    form: {
      prompt: "When someone submits my website contact form, add their details to a spreadsheet and send me a notification.",
      steps: [
        ["Form trigger", "Receive a new form submission"],
        ["Validate fields", "Check required contact details"],
        ["Google Sheets", "Add a new spreadsheet row"],
        ["Notification", "Send a submission alert"]
      ]
    },
    calendar: {
      prompt: "When a calendar event is approaching, send me a reminder with the event title and start time.",
      steps: [
        ["Schedule trigger", "Check upcoming calendar events"],
        ["Find events", "Select events nearing their start"],
        ["Prepare reminder", "Include title and start time"],
        ["Send notification", "Deliver the reminder"]
      ]
    }
  };
  const demoButtons = document.querySelectorAll("[data-demo-example]");
  const demoPrompt = document.getElementById("demoPrompt");
  const demoFlow = document.getElementById("demoFlow");
  const demoStepCount = document.getElementById("demoStepCount");
  demoButtons.forEach(button => {
    button.addEventListener("click", () => {
      const example = demoExamples[button.dataset.demoExample];
      if (!example || !demoPrompt || !demoFlow) return;
      demoButtons.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
      demoPrompt.textContent = example.prompt;
      demoFlow.replaceChildren(...example.steps.map((step, index) => {
        const item = document.createElement("li");
        const number = document.createElement("span");
        const content = document.createElement("div");
        const title = document.createElement("b");
        const detail = document.createElement("small");
        number.textContent = String(index + 1).padStart(2, "0");
        title.textContent = step[0];
        detail.textContent = step[1];
        content.append(title, detail);
        item.append(number, content);
        return item;
      }));
      if (demoStepCount) demoStepCount.textContent = example.steps.length + " STEPS";
    });
  });

  const menuButton = document.querySelector(".menu-toggle");
  const nav = document.querySelector("#site-nav");
  if (menuButton && nav) {
    const closeMenu = () => {
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open navigation");
      nav.classList.remove("open");
    };
    menuButton.addEventListener("click", () => {
      const open = menuButton.getAttribute("aria-expanded") === "true";
      menuButton.setAttribute("aria-expanded", String(!open));
      menuButton.setAttribute("aria-label", open ? "Open navigation" : "Close navigation");
      nav.classList.toggle("open", !open);
    });
    nav.querySelectorAll("a").forEach(link => link.addEventListener("click", closeMenu));
    document.addEventListener("click", event => {
      if (!nav.contains(event.target) && !menuButton.contains(event.target)) closeMenu();
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 640) closeMenu();
    }, { passive: true });
  }

  const revealItems = document.querySelectorAll(".reveal");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion || !("IntersectionObserver" in window)) {
    revealItems.forEach(item => item.classList.add("visible"));
  } else {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealItems.forEach(item => observer.observe(item));
  }

  const visual = document.getElementById("hero-visual");
  if (visual && !reducedMotion && window.matchMedia("(pointer: fine)").matches) {
    visual.addEventListener("pointermove", event => {
      const rect = visual.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      visual.style.setProperty("--mx", (y * -8).toFixed(2) + "deg");
      visual.style.setProperty("--my", (x * 9).toFixed(2) + "deg");
    });
    visual.addEventListener("pointerleave", () => {
      visual.style.setProperty("--mx", "0deg");
      visual.style.setProperty("--my", "0deg");
    });
  }

  const canvas = document.getElementById("cosmos");
  if (!canvas) return;
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;
  const pointer = { x: -1000, y: -1000, active: false };
  const gold = "227,184,92";
  let width = 0, height = 0, dpr = 1, particles = [], frame = 0, raf = 0;

  function seedParticles() {
    const count = Math.max(48, Math.min(115, Math.round(width * height / 14500)));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * width, y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.14, vy: (Math.random() - 0.5) * 0.14,
      radius: 0.55 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      opacity: 0.3 + Math.random() * 0.5
    }));
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seedParticles();
    if (reducedMotion) draw();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    const glow = ctx.createRadialGradient(width * 0.53, height * 0.3, 0, width * 0.53, height * 0.3, Math.max(width, height) * 0.72);
    glow.addColorStop(0, "rgba(227,184,92,0.05)");
    glow.addColorStop(1, "rgba(227,184,92,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (!reducedMotion) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < -5) p.x = width + 5;
        if (p.x > width + 5) p.x = -5;
        if (p.y < -5) p.y = height + 5;
        if (p.y > height + 5) p.y = -5;
        if (pointer.active) {
          const dx = pointer.x - p.x, dy = pointer.y - p.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 125 && distance > 0) {
            const force = (125 - distance) * 0.0011;
            p.x -= dx / distance * force;
            p.y -= dy / distance * force;
          }
        }
      }
      const pulse = reducedMotion ? 0.55 : 0.42 + Math.sin(frame * 0.012 + p.phase) * 0.18;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(" + gold + "," + Math.max(0.15, pulse * p.opacity) + ")";
      ctx.shadowBlur = 7;
      ctx.shadowColor = "rgba(" + gold + ",0.42)";
      ctx.fill();
      ctx.shadowBlur = 0;
      for (let j = i + 1; j < particles.length; j++) {
        const q = particles[j];
        const distance = Math.hypot(p.x - q.x, p.y - q.y);
        if (distance < 100) {
          ctx.strokeStyle = "rgba(" + gold + "," + ((1 - distance / 100) * 0.11) + ")";
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
      }
    }
    frame++;
  }

  function animate() {
    draw();
    if (!reducedMotion && !document.hidden) raf = window.requestAnimationFrame(animate);
  }

  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("pointermove", event => {
    pointer.x = event.clientX; pointer.y = event.clientY; pointer.active = true;
  }, { passive: true });
  window.addEventListener("pointerout", event => {
    if (!event.relatedTarget) pointer.active = false;
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && raf) {
      window.cancelAnimationFrame(raf);
      raf = 0;
    } else if (!document.hidden && !reducedMotion && !raf) {
      animate();
    }
  });

  resize();
  animate();
})();