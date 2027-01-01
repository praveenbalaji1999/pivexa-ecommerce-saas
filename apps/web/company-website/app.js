/* ==========================================================================
   PIVEXA TECHNOLOGIES — Interactive Experience Engine
   ========================================================================== */

(() => {
  'use strict';

  /* ---------- 1. Theme Persistence & Toggle ---------- */
  const html = document.documentElement;
  const themeToggle = document.getElementById('themeToggle');
  const savedTheme = localStorage.getItem('pivexa-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') {
    html.setAttribute('data-theme', savedTheme);
  }

  themeToggle?.addEventListener('click', () => {
    const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    localStorage.setItem('pivexa-theme', next);
    showToast(`Switched to ${next === 'dark' ? 'Obsidian Dark' : 'Crisp Light'} mode`);
  });

  /* ---------- 2. Sticky Navbar & Mobile Drawer ---------- */
  const navbar = document.getElementById('navbar');
  const onScroll = () => {
    navbar?.classList.toggle('scrolled', window.scrollY > 24);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const closeMobileMenu = document.getElementById('closeMobileMenu');
  const mobileDrawer = document.getElementById('mobileDrawer');

  const setDrawer = (open) => {
    mobileDrawer?.classList.toggle('open', open);
    mobileDrawer?.setAttribute('aria-hidden', String(!open));
    mobileMenuBtn?.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
  };

  mobileMenuBtn?.addEventListener('click', () => setDrawer(true));
  closeMobileMenu?.addEventListener('click', () => setDrawer(false));
  mobileDrawer?.addEventListener('click', (e) => {
    if (e.target === mobileDrawer) setDrawer(false);
  });
  mobileDrawer?.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setDrawer(false));
  });

  /* ---------- 3. Interactive Cursor Spotlight on Cards ---------- */
  document.querySelectorAll('.spotlight-card').forEach((card) => {
    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
      card.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
    });
  });

  /* ---------- 4. Scroll Reveal & Animated KPI Counters ---------- */
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );

  document.querySelectorAll('.reveal').forEach((el) => revealObserver.observe(el));

  const animateCounter = (el) => {
    const target = parseFloat(el.dataset.counter || '0');
    const prefix = el.dataset.prefix || '';
    const suffix = el.dataset.suffix || '';
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    const duration = 1250;
    const start = performance.now();

    const step = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = target * eased;
      el.textContent = `${prefix}${current.toFixed(decimals)}${suffix}`;
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const kpiObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.querySelectorAll('[data-counter]').forEach(animateCounter);
          kpiObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.3 }
  );

  const kpiStrip = document.querySelector('.kpi-strip');
  if (kpiStrip) kpiObserver.observe(kpiStrip);

  /* ---------- 5. Flagship Platform Interactive Switcher ---------- */
  const platformData = {
    master: {
      eyebrow: 'LAYER 01 · SAAS CONTROL PLANE',
      title: 'PIVEXA Master Admin & Tenant Orchestration',
      desc: 'Centralized SaaS operations for onboarding merchants, managing subscription tiers, tracking live MRR/ARR, enforcing RBAC policies, and auditing every privileged action.',
      image: './assets/hero-visual.jpg',
      alt: 'PIVEXA Master Admin Multi-Tenant Architecture',
      statusLeft: 'TENANT ISOLATION · STRICT',
      statusRight: 'MRR TELEMETRY · LIVE',
      checks: [
        'Instant subdomain & custom domain provisioning',
        'Configurable SaaS plans, trials & automated invoicing',
        'Immutable audit trails & scoped support impersonation',
        'Real-time platform analytics & cohort retention'
      ],
      metrics: [
        { label: 'Onboarding Speed', value: '< 60 sec' },
        { label: 'Tenant Isolation', value: 'Row + Context' }
      ]
    },
    ai: {
      eyebrow: 'LAYER 02 · INTELLIGENT COMMERCE',
      title: 'AI-Powered Storefronts & Flutter Mobile Apps',
      desc: 'Deliver bespoke branded storefronts and native mobile shopping apps enhanced by AI clothing visualization, dynamic QR commerce, and intelligent merchandising.',
      image: './assets/ai-commerce.jpg',
      alt: 'PIVEXA AI Commerce and Virtual Try-On Experience',
      statusLeft: 'AI VIRTUAL TRY-ON · READY',
      statusRight: 'WEB + FLUTTER · UNIFIED',
      checks: [
        'AI garment visualization directly inside product pages',
        'Responsive Angular storefront + Flutter iOS/Android app',
        'Smart QR store codes & Instagram campaign planner',
        'Zero-card-storage PCI-compliant checkout experience'
      ],
      metrics: [
        { label: 'Conversion Uplift', value: '+38% Avg' },
        { label: 'Mobile Frame Rate', value: '60 FPS Native' }
      ]
    },
    cloud: {
      eyebrow: 'LAYER 03 · HIGH-THROUGHPUT CORE',
      title: 'Cloud-Native NestJS API & Global Infrastructure',
      desc: 'Modular TypeScript microservices engineered with Prisma ORM, PostgreSQL, Redis caching, and BullMQ queues—built to handle flash-sale traffic spikes effortlessly.',
      image: './assets/cloud-engine.jpg',
      alt: 'PIVEXA Cloud Engine and Distributed API Infrastructure',
      statusLeft: 'OPENAPI / SWAGGER · v1',
      statusRight: 'AUTO-SCALING · K8S',
      checks: [
        'JWT access + refresh-token rotation with RBAC guards',
        'PostgreSQL indexed multi-tenant schema with Prisma',
        'Redis cache & BullMQ async notification/webhook workers',
        'Docker Compose local parity & GitHub Actions CI/CD'
      ],
      metrics: [
        { label: 'P95 Latency', value: '38 ms' },
        { label: 'Availability SLA', value: '99.99%' }
      ]
    }
  };

  const platformStage = document.getElementById('platformStage');
  const renderPlatform = (key) => {
    const item = platformData[key];
    if (!item || !platformStage) return;
    platformStage.innerHTML = `
      <div class="stage-visual">
        <img src="${item.image}" alt="${item.alt}" />
        <div class="stage-badge-bar">
          <span>${item.statusLeft}</span>
          <span>${item.statusRight}</span>
        </div>
      </div>
      <div class="stage-copy">
        <span class="eyebrow">${item.eyebrow}</span>
        <h3>${item.title}</h3>
        <p>${item.desc}</p>
        <ul class="stage-checklist">
          ${item.checks.map((c) => `<li>${c}</li>`).join('')}
        </ul>
        <div class="stage-metrics">
          ${item.metrics.map((m) => `<div class="stage-metric"><span>${m.label}</span><strong>${m.value}</strong></div>`).join('')}
        </div>
      </div>
    `;
  };

  document.querySelectorAll('.platform-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.platform-tab').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      renderPlatform(btn.dataset.platform);
    });
  });
  renderPlatform('master');

  /* ---------- 6. Interactive Tech Stack Explorer ---------- */
  const stackCatalog = {
    frontend: [
      { name: 'Angular 22', tag: 'Enterprise Web', desc: 'Standalone signals architecture for complex admin consoles & multi-tenant storefronts.', spec: 'Strict TypeScript · SSR Ready' },
      { name: 'Flutter & Dart', tag: 'iOS & Android', desc: 'Single-codebase native mobile apps with bespoke animations and offline caching.', spec: '60/120fps Skia / Impeller' },
      { name: 'Next.js & React', tag: 'Marketing & SaaS', desc: 'Edge-rendered digital experiences optimized for Core Web Vitals and SEO.', spec: 'RSC · Edge Streaming' },
      { name: 'Design Systems', tag: 'UI/UX Craft', desc: 'Accessible token-driven UI kits with dark/light modes and Figma parity.', spec: 'WCAG 2.2 AA Compliant' }
    ],
    backend: [
      { name: 'NestJS & Node.js', tag: 'Core API', desc: 'Modular enterprise REST & GraphQL backends with strict DTO validation and OpenAPI.', spec: 'Sub-40ms Median Response' },
      { name: 'PostgreSQL', tag: 'Relational DB', desc: 'ACID-compliant transactional data store tuned for multi-tenant isolation & analytics.', spec: 'Row Security · Indexing' },
      { name: 'Prisma ORM', tag: 'Type-Safe Data', desc: 'Zero-drift schema migrations and end-to-end TypeScript query safety.', spec: 'Automated Migrations' },
      { name: 'Redis & BullMQ', tag: 'Cache & Queues', desc: 'In-memory acceleration, rate limiting, and resilient async background jobs.', spec: '100k+ Ops/Sec Ready' }
    ],
    ai: [
      { name: 'Computer Vision', tag: 'Visual AI', desc: 'AI clothing try-on, automated cataloging, and smart image enhancement pipelines.', spec: 'GPU Accelerated Inference' },
      { name: 'LLM & RAG Agents', tag: 'GenAI Copilots', desc: 'Domain-grounded AI assistants for customer support, analytics, and merchandising.', spec: 'Vector Search + Guardrails' },
      { name: 'Predictive Analytics', tag: 'Data Science', desc: 'Demand forecasting, churn prediction, and dynamic pricing recommendations.', spec: 'Real-Time Event Streams' },
      { name: 'Workflow Automation', tag: 'Smart Ops', desc: 'Event-driven marketing campaigns, QR attribution, and automated fulfilment.', spec: 'Zero Manual Bottlenecks' }
    ],
    cloud: [
      { name: 'Docker & Kubernetes', tag: 'Containers', desc: 'Reproducible environments from local dev to auto-scaling production clusters.', spec: 'Zero-Downtime Rollouts' },
      { name: 'AWS & Google Cloud', tag: 'Multi-Cloud', desc: 'Global CDN edge caching, object storage (S3/MinIO), and managed database clusters.', spec: 'Multi-AZ Resilience' },
      { name: 'GitHub Actions CI/CD', tag: 'Automation', desc: 'Automated linting, unit/E2E testing, container builds, and security gates.', spec: 'Every Commit Verified' },
      { name: 'Zero-Trust Security', tag: 'AppSec', desc: 'JWT refresh rotation, encrypted secrets, webhook verification, and audit logging.', spec: 'OWASP & PCI Aligned' }
    ]
  };

  const stackGrid = document.getElementById('stackGrid');
  const renderStack = (category) => {
    const items = stackCatalog[category] || [];
    if (!stackGrid) return;
    stackGrid.innerHTML = items
      .map(
        (item) => `
      <article class="stack-card">
        <div class="stack-head">
          <h3>${item.name}</h3>
          <span class="stack-badge">${item.tag}</span>
        </div>
        <p>${item.desc}</p>
        <div class="stack-spec">${item.spec}</div>
      </article>
    `
      )
      .join('');
  };

  document.querySelectorAll('[data-stack]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-stack]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderStack(btn.dataset.stack);
    });
  });
  renderStack('frontend');

  /* ---------- 7. Interactive Blueprint & Timeline Estimator ---------- */
  const moduleStacks = {
    saas: ['Angular 22', 'Multi-Tenant Routing', 'RBAC & Audit'],
    api: ['NestJS', 'PostgreSQL', 'Prisma ORM', 'OpenAPI'],
    mobile: ['Flutter iOS/Android', 'Push Notifications'],
    ai: ['AI Vision / LLM', 'Vector Search', 'GPU Worker'],
    payments: ['Stripe / Razorpay', 'Split Settlements'],
    devops: ['Docker / K8s', 'GitHub Actions CI/CD', 'Redis']
  };

  const estTimeline = document.getElementById('estTimeline');
  const estSquad = document.getElementById('estSquad');
  const estBudget = document.getElementById('estBudget');
  const estStackTags = document.getElementById('estStackTags');
  let latestBlueprintSummary = '';

  const updateEstimate = () => {
    const selectedChips = Array.from(document.querySelectorAll('#estModules .est-chip.active'));
    const activeTier = document.querySelector('#estTier .tier-btn.active');
    const multiplier = parseFloat(activeTier?.dataset.multiplier || '1');
    const squad = activeTier?.dataset.squad || '5 Engineers';
    const tierName = activeTier?.dataset.tier || 'Growth Scale';

    if (selectedChips.length === 0) {
      if (estTimeline) estTimeline.textContent = 'Select a module';
      if (estSquad) estSquad.textContent = squad;
      if (estBudget) estBudget.textContent = '—';
      if (estStackTags) estStackTags.innerHTML = '<span>Choose capabilities to generate stack</span>';
      latestBlueprintSummary = '';
      return;
    }

    let baseWeeks = 0;
    let baseCost = 0;
    const tags = new Set();
    const names = [];

    selectedChips.forEach((chip) => {
      baseWeeks += parseFloat(chip.dataset.weeks || '3');
      baseCost += parseFloat(chip.dataset.cost || '10');
      names.push(chip.textContent.trim());
      (moduleStacks[chip.dataset.module] || []).forEach((t) => tags.add(t));
    });

    // Parallel engineering efficiency factor for multi-module builds
    const parallelFactor = selectedChips.length > 2 ? 0.78 : 0.92;
    const minWeeks = Math.max(4, Math.round(baseWeeks * parallelFactor * multiplier));
    const maxWeeks = minWeeks + Math.max(2, Math.round(minWeeks * 0.22));
    const minCost = Math.round(baseCost * multiplier);
    const maxCost = Math.round(minCost * 1.25);

    if (estTimeline) estTimeline.textContent = `${minWeeks}–${maxWeeks} Weeks`;
    if (estSquad) estSquad.textContent = squad;
    if (estBudget) estBudget.textContent = `$${minCost}k – $${maxCost}k`;
    if (estStackTags) {
      estStackTags.innerHTML = Array.from(tags)
        .map((tag) => `<span>${tag}</span>`)
        .join('');
    }

    latestBlueprintSummary = `Blueprint (${tierName}): ${names.join(', ')} | Est. ${minWeeks}-${maxWeeks} weeks | Squad: ${squad} | Stack: ${Array.from(tags).join(', ')}`;
  };

  document.querySelectorAll('#estModules .est-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      chip.classList.toggle('active');
      updateEstimate();
    });
  });

  document.querySelectorAll('#estTier .tier-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#estTier .tier-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      updateEstimate();
    });
  });

  document.getElementById('attachBlueprintBtn')?.addEventListener('click', () => {
    const messageInput = document.getElementById('message');
    if (messageInput && latestBlueprintSummary) {
      messageInput.value = `${latestBlueprintSummary}\n\nAdditional goals: `;
      document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => messageInput.focus(), 550);
      showToast('Architecture blueprint attached to your inquiry!');
    } else {
      showToast('Select at least one capability first.');
    }
  });

  updateEstimate();

  /* ---------- 8. Case Studies Filter ---------- */
  document.querySelectorAll('#caseFilters .filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#caseFilters .filter-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const filter = btn.dataset.case;
      document.querySelectorAll('#casesGrid .case-card').forEach((card) => {
        const match = filter === 'all' || card.dataset.category === filter;
        card.classList.toggle('hidden', !match);
      });
    });
  });

  /* ---------- 9. Copy Email, Contact Form & Newsletter ---------- */
  document.getElementById('copyEmailBtn')?.addEventListener('click', async (e) => {
    const value = e.currentTarget.dataset.copy || 'hello@pivexa.tech';
    try {
      await navigator.clipboard.writeText(value);
      showToast(`Copied ${value} to clipboard`);
    } catch {
      showToast(`Email: ${value}`);
    }
  });

  document.getElementById('contactForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    const name = form.querySelector('#name')?.value.trim() || 'there';
    showToast(`Thank you, ${name}! PIVEXA's architecture desk will reply within 24h.`);
    form.reset();
  });

  document.getElementById('newsletterForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    showToast('Subscribed to PIVEXA Engineering Insights!');
    e.currentTarget.reset();
  });

  /* ---------- 10. Toast Utility ---------- */
  function showToast(message) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<span class="dot-emerald"></span><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 3400);
  }

  /* ---------- 11. Subtle Interactive Constellation Canvas ---------- */
  const canvas = document.getElementById('heroCanvas');
  if (canvas && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const ctx = canvas.getContext('2d');
    let width = 0;
    let height = 0;
    const nodes = [];
    const nodeCount = 36;

    const resize = () => {
      const rect = canvas.parentElement.getBoundingClientRect();
      width = canvas.width = rect.width;
      height = canvas.height = rect.height;
    };

    window.addEventListener('resize', resize, { passive: true });
    resize();

    for (let i = 0; i < nodeCount; i++) {
      nodes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        r: Math.random() * 1.8 + 1
      });
    }

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const isLight = html.getAttribute('data-theme') === 'light';
      const dotColor = isLight ? 'rgba(79, 70, 229, 0.35)' : 'rgba(129, 140, 248, 0.55)';
      const lineBase = isLight ? '79, 70, 229' : '99, 102, 241';

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < 0 || n.x > width) n.vx *= -1;
        if (n.y < 0 || n.y > height) n.vy *= -1;

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = dotColor;
        ctx.fill();

        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j];
          const dx = n.x - m.x;
          const dy = n.y - m.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 135) {
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.strokeStyle = `rgba(${lineBase}, ${(1 - dist / 135) * 0.18})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }
})();
