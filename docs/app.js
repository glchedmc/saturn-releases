// Saturn download page: finds the newest release and fills in the download links.
(function () {
  const OWNER = 'glchedmc', REPO = 'saturn-releases';
  const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
  const DL = (tag, name) => `https://github.com/${OWNER}/${REPO}/releases/download/${tag}/${name}`;

  const icons = () => { try { window.lucide && window.lucide.createIcons(); } catch (e) { /* icons optional */ } };
  icons();

  // ---------- OS detection ----------
  function detectOS() {
    const ua = navigator.userAgent || '';
    const plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    if (/Android/i.test(ua)) return 'android';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
    if (/Mac/i.test(plat) || /Macintosh/i.test(ua)) {
      // Safari and Chrome on Apple silicon still say "Intel Mac OS X"; WebGL renderer tells them apart.
      let intel = false;
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl');
        const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
        const r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
        if (/Intel|AMD|Radeon|NVIDIA/i.test(r) && !/Apple/i.test(r)) intel = true;
      } catch (e) { /* assume Apple silicon */ }
      return intel ? 'mac-intel' : 'mac-arm';
    }
    if (/Linux|X11|CrOS/i.test(plat) || /Linux/i.test(ua)) return 'linux';
    if (/Win/i.test(plat) || /Windows/i.test(ua)) return 'windows';
    return 'other';
  }

  const cmp = (a, b) => {
    const pa = String(a).replace(/^v/, '').split('.').map(Number), pb = String(b).replace(/^v/, '').split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
    return 0;
  };
  const mb = (n) => (n ? `${(n / 1e6).toFixed(1)} MB` : '');

  async function getJSON(url) {
    const r = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error(`${url} -> ${r.status}`);
    return r.json();
  }

  // Newest release: the GitHub releases list (newest non-draft by version), falling back to latest.json on main.
  async function newest() {
    try {
      const list = (await getJSON(`${API}/releases?per_page=30`)).filter((r) => !r.draft && !r.prerelease);
      if (list.length) {
        list.sort((a, b) => cmp(b.tag_name, a.tag_name));
        const r = list[0];
        const map = (x) => ({ version: x.tag_name.replace(/^v/, ''), tag: x.tag_name, date: x.published_at, assets: x.assets.map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url })) });
        return { ...map(r), older: list.slice(1).map(map) };
      }
    } catch (e) { /* fall through */ }
    const j = await getJSON(`${API}/contents/latest.json?ref=main`).then(async () => {
      const r = await fetch(`https://raw.githubusercontent.com/${OWNER}/${REPO}/main/latest.json`, { cache: 'no-cache' });
      return r.json();
    });
    const tag = j.tag || `v${j.version}`;
    return { version: j.version, tag, date: j.publishedAt, assets: [] };
  }

  function files(rel) {
    const v = rel.version.replace(/\./g, '\\.');
    const find = (re) => rel.assets.find((a) => re.test(a.name)) || null;
    const guess = (name) => ({ name, size: 0, url: DL(rel.tag, name) });
    // If the newest release doesn't have a file yet (e.g. Linux builds still being added), use the newest older release that does.
    const older = (kind) => {
      for (const o of rel.older || []) {
        const ov = o.version.replace(/\./g, '\\.');
        const a = o.assets.find((x) => kind(ov).test(x.name));
        if (a) return { ...a, version: o.version };
      }
      return null;
    };
    const pick = (kind, fallback) => find(kind(v)) || older(kind) || (rel.assets.length ? null : guess(fallback));
    return {
      macArm: pick((v) => new RegExp(`^Saturn-${v}-arm64\\.zip$`), `Saturn-${rel.version}-arm64.zip`),
      macArmTar: pick((v) => new RegExp(`^Saturn-${v}-arm64\\.tar\\.xz$`), `Saturn-${rel.version}-arm64.tar.xz`),
      macIntel: pick((v) => new RegExp(`^Saturn-${v}-mac-x64\\.tar\\.xz$`), `Saturn-${rel.version}-mac-x64.tar.xz`),
      linuxApp: pick((v) => new RegExp(`^Saturn-${v}-x86_64\\.AppImage$`), `Saturn-${rel.version}-x86_64.AppImage`),
      linuxTar: pick((v) => new RegExp(`^Saturn-${v}-x64\\.tar\\.xz$`), `Saturn-${rel.version}-x64.tar.xz`),
      liteApp: pick((v) => new RegExp(`^Saturn-Lite-${v}-x86_64\\.AppImage$`), `Saturn-Lite-${rel.version}-x86_64.AppImage`),
      liteDeb: pick((v) => new RegExp(`^Saturn-Lite-${v}-amd64\\.deb$`), `Saturn-Lite-${rel.version}-amd64.deb`),
    };
  }

  const PKG_LABELS = [
    [/^(Saturn(?:-Lite)?)-.*-amd64\.deb$/, 'Debian / Ubuntu (.deb)'],
    [/^(Saturn(?:-Lite)?)-.*-x86_64\.rpm$/, 'Fedora / openSUSE (.rpm)'],
    [/^(Saturn(?:-Lite)?)-.*-x86_64\.pacman$/, 'Arch / Manjaro (.pacman)'],
    [/^(Saturn(?:-Lite)?)-[\d.]+-x64\.tar\.xz$/, 'Tarball (.tar.xz)'],
  ];

  function renderPackages(newestRel) {
    const grid = document.getElementById('pkgGrid');
    grid.innerHTML = '';
    // Linux packages may lag the newest (Mac-first) release; fall back to the newest release that has them.
    const isLinuxPkg = (x) => /\.(deb|rpm|pacman)$/.test(x.name) || /^Saturn(-Lite)?-[\d.]+-x64\.tar\.xz$/.test(x.name);
    const rel = [newestRel, ...(newestRel.older || [])].find((r) => r.assets.some(isLinuxPkg)) || newestRel;
    for (const lite of [false, true]) {
      const col = document.createElement('div');
      const h = document.createElement('h4');
      h.textContent = lite ? 'Saturn Lite' : 'Saturn';
      col.appendChild(h);
      for (const [re, label] of PKG_LABELS) {
        const a = rel.assets.find((x) => re.test(x.name) && /^Saturn-Lite-/.test(x.name) === lite);
        if (!a) continue;
        const row = document.createElement('div');
        row.className = 'pkg';
        const pv = rel.version !== newestRel.version ? ` · ${rel.version}` : '';
        row.innerHTML = `<span>${label}<span class="size">${mb(a.size)}${pv}</span></span><a href="${a.url}"><i data-lucide="download"></i>Download</a>`;
        col.appendChild(row);
      }
      grid.appendChild(col);
    }
    if (!grid.children.length || !rel.assets.length) grid.innerHTML = `<p class="note">See <a href="https://github.com/${OWNER}/${REPO}/releases">all releases</a>.</p>`;
  }

  function apply(rel) {
    const f = files(rel);
    document.querySelectorAll('[data-file]').forEach((el) => {
      const a = f[el.dataset.file];
      if (a) { el.href = a.url; el.removeAttribute('aria-disabled'); if (a.size && el.classList.contains('btn')) el.title = `${a.name} · ${mb(a.size)}`; el.dataset.assetVersion = a.version || rel.version; }
      else { el.href = `https://github.com/${OWNER}/${REPO}/releases`; }
    });
    const date = rel.date ? new Date(rel.date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';
    document.getElementById('verText').textContent = `Version ${rel.version}${date ? ` · released ${date}` : ''}`;

    const os = detectOS();
    const btn = document.getElementById('primaryBtn');
    const label = document.getElementById('primaryLabel');
    const sub = document.getElementById('primarySub');
    const setPrimary = (asset, text, subHtml) => {
      if (asset) btn.href = asset.url;
      label.textContent = text;
      sub.innerHTML = subHtml || '';
    };
    if (os === 'mac-arm') setPrimary(f.macArm, `Download for Mac`, `Apple silicon${f.macArm && f.macArm.size ? ` · ${mb(f.macArm.size)}` : ''} · <a href="#downloads">Intel Mac?</a>`);
    else if (os === 'mac-intel') setPrimary(f.macIntel, 'Download for Intel Mac', `${f.macIntel && f.macIntel.size ? `${mb(f.macIntel.size)} · ` : ''}<a href="#downloads">Apple silicon?</a>`);
    else if (os === 'linux') setPrimary(f.linuxApp, 'Download for Linux', `AppImage${f.linuxApp && f.linuxApp.size ? ` · ${mb(f.linuxApp.size)}` : ''} · <a href="#downloads">Linux Lite or packages</a>`);
    else { label.textContent = 'See downloads'; btn.href = '#downloads'; sub.textContent = os === 'windows' || os === 'android' || os === 'ios' ? 'Saturn runs on Mac and Linux.' : ''; }
    document.querySelectorAll(`[data-os="${os}"]`).forEach((el) => el.classList.add('mine'));
    if (os.startsWith('mac')) document.querySelector('.steps[data-os="mac"]').classList.add('mine');
    // Mark buttons whose file comes from an older release (e.g. Linux while its new build is still being added).
    document.querySelectorAll('.card [data-file]').forEach((el) => {
      const card = el.closest('.card');
      let note = card.querySelector('.older-note');
      const av = el.dataset.assetVersion;
      if (av && av !== rel.version) {
        if (!note) { note = document.createElement('p'); note.className = 'note older-note'; card.appendChild(note); }
        note.textContent = `${rel.version} for this platform is being added shortly. This downloads ${av}.`;
      } else if (note && el.classList.contains('btn')) note.remove();
    });
    renderPackages(rel);
    document.querySelectorAll('#log .entry').forEach((e) => {
      const tag = e.querySelector('.latest');
      if (tag) tag.hidden = e.dataset.version !== rel.version;
    });
    icons();
  }

  async function changelog() {
    try {
      const list = await (await fetch('changelog.json', { cache: 'no-cache' })).json();
      const log = document.getElementById('log');
      log.innerHTML = '';
      for (const e of list) {
        const d = document.createElement('article');
        d.className = 'entry glass';
        d.dataset.version = e.version;
        const items = (e.items || []).map((t) => `<li>${String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</li>`).join('');
        d.innerHTML = `<header><h3>${e.version}</h3><span class="latest" hidden>Latest</span></header><ul>${items}</ul>`;
        log.appendChild(d);
      }
    } catch (e) { /* ignore */ }
  }

  document.querySelectorAll('.copy').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); b.style.color = 'var(--accent)'; setTimeout(() => { b.style.color = ''; }, 1200); } catch (e) { /* ignore */ }
  }));

  (async () => {
    await changelog();
    try { apply(await newest()); }
    catch (e) {
      document.getElementById('verText').textContent = 'Could not load the latest version.';
      document.getElementById('primaryBtn').href = `https://github.com/${OWNER}/${REPO}/releases/latest`;
      document.getElementById('primaryLabel').textContent = 'Open the latest release';
    }
  })();
})();
