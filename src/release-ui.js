(() => {
  const byId = id => document.getElementById(id);
  const current = JSON.parse(byId("running-release").textContent);
  const notice = byId("release-update"), dialog = byId("release-dialog"), content = byId("release-content");
  const version = byId("release-version"), status = byId("release-status");
  const valid = r => r && /^\d+\.\d+\.\d+$/.test(r.version) && /^[a-f0-9]{40}$/.test(r.build);
  let latest, dismissed, checking, opener;
  if (valid(current)) version.textContent = "v" + current.version + " · " + current.build.slice(0, 7);
  function add(parent, tag, value) {
    const node = document.createElement(tag);
    node.textContent = value;
    parent.append(node);
    return node;
  }
  function show(release, pending, button) {
    opener = button;
    byId("release-title").textContent = pending ? "What’s new in v" + release.version : "What's New";
    content.replaceChildren();
    const history = Array.isArray(release?.history) ? release.history.slice(0, 50) : [];
    const entries = pending ? history.filter(e => e.version === release.version) : history;
    if (!entries.length) add(content, "p", "No release notes are available for this build.");
    const groups = [["feature","New features"],["improvement","Improvements"],["fix","Fixes"]];
    for (const entry of entries) {
      if (!entry || !/^\d+\.\d+\.\d+$/.test(entry.version) || !Array.isArray(entry.notes)) continue;
      const section = add(content, "section", "");
      add(section, "h3", "v" + entry.version);
      add(section, "p", entry.date || "");
      if (!entry.notes.length) add(section, "p", "Maintenance release.");
      for (const [type,label] of groups) {
        const notes = entry.notes.filter(n => n && n.type === type && typeof n.summary === "string");
        if (!notes.length) continue;
        add(section, "h4", label);
        const list = add(section, "ul", "");
        for (const note of notes) add(list, "li", note.summary);
      }
    }
    if (!pending) {
      const section = add(content, "section", "");
      add(section, "h3", "Coming Soon");
      const roadmap = Array.isArray(release?.roadmap) ? release.roadmap.slice(0,25) : [];
      if (!roadmap.length) add(section, "p", "No public roadmap items announced yet.");
      for (const item of roadmap) {
        if (!item || !["planned","in-development"].includes(item.status)) continue;
        add(section, "h4", item.title);
        add(section, "p", item.status === "planned" ? "Planned" : "In development");
        add(section, "p", item.summary);
      }
    }
    dialog.showModal();
  }
  const history = byId("release-history"), pending = byId("release-pending");
  history.addEventListener("click", () => show(current, false, history));
  pending.addEventListener("click", () => { if (latest) show(latest, true, pending); });
  byId("release-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => opener?.focus());
  byId("release-later").addEventListener("click", () => { dismissed = latest?.build; notice.hidden = true; });
  byId("release-refresh").addEventListener("click", () => {
    if (!navigator.onLine || document.querySelector('form button[type="submit"]').disabled) {
      status.textContent = "Wait for the current checksum and reconnect before updating.";
      return;
    }
    window.location.reload();
  });
  async function check() {
    if (!valid(current) || checking || !navigator.onLine || document.hidden) return;
    checking = true;
    try {
      const response = await fetch("/version.json?check=" + Date.now(), {cache:"no-store",signal:AbortSignal.timeout(8000)});
      if (!response.ok) return;
      const r = await response.json();
      if (!valid(r)) return;
      if (r.build === current.build || r.build === dismissed) { notice.hidden = true; return; }
      if (latest?.build !== r.build) status.textContent = "Refresh when you’re ready.";
      latest = r;
      byId("release-latest").textContent = "v" + r.version;
      notice.hidden = false;
    } catch { /* retry on focus */ } finally { checking = false; }
  }
  void check();
  window.addEventListener("focus", check);
  window.addEventListener("online", check);
  document.addEventListener("visibilitychange", check);
  window.setInterval(check, 60000);
})();
