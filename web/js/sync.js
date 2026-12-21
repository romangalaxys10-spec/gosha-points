(function () {
  // UTF-8 safe Base64 encode / decode (supports Russian Cyrillic & emoji!)
  function toBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function fromBase64Utf8(b64) {
    const clean = (b64 || "").replace(/\s+/g, "");
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function trimSlash(s) {
    return (s || "").trim().replace(/\/+$/, "");
  }

  function normalizeRepo(repo) {
    return (repo || "")
      .trim()
      .replace(/^https?:\/\/[^/]+\//i, "")
      .replace(/\.git$/i, "")
      .replace(/^\/+|\/+$/g, "");
  }

  function normalizePath(p) {
    return (p || "gosha-points-data.json").trim().replace(/^\/+/, "");
  }

  function isConfigured(cfg) {
    return !!(cfg && normalizeRepo(cfg.repo) && (cfg.token || "").trim());
  }

  function isOnline() {
    if (window.GoshaStorage.hasNative() && typeof window.GoshaNative.isOnline === "function") {
      try {
        return !!window.GoshaNative.isOnline();
      } catch {}
    }
    return navigator.onLine !== false;
  }

  async function githubGetFile(cfg) {
    const base = trimSlash(cfg.serverUrl || "https://api.github.com") || "https://api.github.com";
    const repo = normalizeRepo(cfg.repo);
    const path = normalizePath(cfg.filePath).split("/").map(encodeURIComponent).join("/");
    const branch = encodeURIComponent((cfg.branch || "main").trim());
    const url = `${base}/repos/${repo}/contents/${path}?ref=${branch}&_t=${Date.now()}`;

    const res = await fetch(url, {
      method: "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${cfg.token.trim()}`,
        Accept: "application/vnd.github+json"
      }
    });

    if (res.status === 404) {
      // Check if repo itself is reachable
      const repoRes = await fetch(`${base}/repos/${repo}`, {
        headers: {
          Authorization: `Bearer ${cfg.token.trim()}`,
          Accept: "application/vnd.github+json"
        }
      });
      if (!repoRes.ok) {
        throw new Error(`GitHub repo error (${repoRes.status})`);
      }
      return { exists: false, data: null, sha: "" };
    }

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`GitHub GET ${res.status}: ${txt.slice(0, 120)}`);
    }

    const json = await res.json();
    const content = fromBase64Utf8(json.content || "");
    return {
      exists: true,
      data: JSON.parse(content),
      sha: json.sha || ""
    };
  }

  async function githubPutFile(cfg, dataObj, sha, commitMsg) {
    const base = trimSlash(cfg.serverUrl || "https://api.github.com") || "https://api.github.com";
    const repo = normalizeRepo(cfg.repo);
    const path = normalizePath(cfg.filePath).split("/").map(encodeURIComponent).join("/");
    const url = `${base}/repos/${repo}/contents/${path}`;

    const body = {
      message: commitMsg || `Sync Gosha Points (${new Date().toISOString()})`,
      content: toBase64Utf8(JSON.stringify(dataObj, null, 2)),
      branch: (cfg.branch || "main").trim()
    };
    if (sha) body.sha = sha;

    const res = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${cfg.token.trim()}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      const err = new Error(`GitHub PUT ${res.status}: ${txt.slice(0, 140)}`);
      err.status = res.status;
      throw err;
    }

    const json = await res.json();
    return { sha: json.content?.sha || "" };
  }

  async function gitlabGetFile(cfg) {
    const base = trimSlash(cfg.serverUrl || "https://gitlab.com") || "https://gitlab.com";
    const project = encodeURIComponent(normalizeRepo(cfg.repo));
    const path = encodeURIComponent(normalizePath(cfg.filePath));
    const branch = encodeURIComponent((cfg.branch || "main").trim());
    const url = `${base}/api/v4/projects/${project}/repository/files/${path}?ref=${branch}&_t=${Date.now()}`;

    const res = await fetch(url, {
      method: "GET",
      cache: "no-store",
      headers: {
        "PRIVATE-TOKEN": cfg.token.trim()
      }
    });

    if (res.status === 404) {
      const projRes = await fetch(`${base}/api/v4/projects/${project}`, {
        headers: { "PRIVATE-TOKEN": cfg.token.trim() }
      });
      if (!projRes.ok) {
        throw new Error(`GitLab project error (${projRes.status})`);
      }
      return { exists: false, data: null, sha: "" };
    }

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`GitLab GET ${res.status}: ${txt.slice(0, 120)}`);
    }

    const json = await res.json();
    const content = fromBase64Utf8(json.content || "");
    return {
      exists: true,
      data: JSON.parse(content),
      sha: json.last_commit_id || json.blob_id || ""
    };
  }

  async function gitlabPutFile(cfg, dataObj, exists, commitMsg) {
    const base = trimSlash(cfg.serverUrl || "https://gitlab.com") || "https://gitlab.com";
    const project = encodeURIComponent(normalizeRepo(cfg.repo));
    const path = encodeURIComponent(normalizePath(cfg.filePath));
    const url = `${base}/api/v4/projects/${project}/repository/files/${path}`;

    const body = {
      branch: (cfg.branch || "main").trim(),
      content: JSON.stringify(dataObj, null, 2),
      commit_message: commitMsg || `Sync Gosha Points (${new Date().toISOString()})`
    };

    const res = await fetch(url, {
      method: exists ? "PUT" : "POST",
      headers: {
        "PRIVATE-TOKEN": cfg.token.trim(),
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      const err = new Error(`GitLab ${exists ? "PUT" : "POST"} ${res.status}: ${txt.slice(0, 140)}`);
      err.status = res.status;
      throw err;
    }

    const json = await res.json();
    return { sha: json.file_path || String(Date.now()) };
  }

  function createSyncEngine({ getConfig, setConfig, getData, setData, onStatus, onLog }) {
    let status = "local";
    let syncing = false;
    let pushTimer = null;
    let pollTimer = null;
    let logs = [];

    function log(msg) {
      const ts = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      logs.unshift(`[${ts}] ${msg}`);
      if (logs.length > 30) logs.pop();
      if (onLog) onLog(logs);
    }

    function setStatus(s) {
      status = s;
      if (onStatus) onStatus(s);
    }

    async function testConnection(customCfg) {
      const cfg = customCfg || getConfig();
      if (!isConfigured(cfg)) throw new Error("Missing repository or token");
      const res = cfg.provider === "gitlab" ? await gitlabGetFile(cfg) : await githubGetFile(cfg);
      log(res.exists ? "Test OK — remote file found" : "Test OK — repo reachable (file will be created on sync)");
      return res;
    }

    async function syncNow(mode) {
      // mode: "merge" (default) | "pull" | "push"
      const cfg = getConfig();
      if (!isConfigured(cfg)) {
        setStatus("local");
        return { skipped: true };
      }
      if (!isOnline()) {
        setStatus("offline");
        log("Offline — using local file memory");
        return { offline: true };
      }
      if (syncing) return { busy: true };

      syncing = true;
      setStatus("syncing");
      try {
        const remoteRes = cfg.provider === "gitlab" ? await gitlabGetFile(cfg) : await githubGetFile(cfg);
        const localData = getData();

        if (mode === "pull") {
          if (remoteRes.exists && remoteRes.data) {
            setData(remoteRes.data, { skipSync: true });
            cfg.lastSyncedAt = Date.now();
            cfg.lastSha = remoteRes.sha || "";
            setConfig(cfg);
            log("Pulled remote data");
          } else {
            log("Remote file does not exist yet");
          }
          setStatus("synced");
          return { ok: true };
        }

        if (mode === "push") {
          const putRes = cfg.provider === "gitlab"
            ? await gitlabPutFile(cfg, localData, remoteRes.exists, "Force push Gosha Points")
            : await githubPutFile(cfg, localData, remoteRes.sha, "Force push Gosha Points");
          cfg.lastSyncedAt = Date.now();
          cfg.lastSha = putRes.sha || "";
          setConfig(cfg);
          log("Pushed local data");
          setStatus("synced");
          return { ok: true };
        }

        // Smart bidirectional merge
        let merged = localData;
        let needPush = false;

        if (remoteRes.exists && remoteRes.data) {
          const localStr = JSON.stringify(localData);
          const remoteStr = JSON.stringify(remoteRes.data);
          if (localStr !== remoteStr) {
            merged = window.GoshaData.mergeStates(localData, remoteRes.data);
            const mergedStr = JSON.stringify(merged);
            if (mergedStr !== localStr) {
              setData(merged, { skipSync: true });
              log("Merged updates from remote");
            }
            if (mergedStr !== remoteStr) {
              needPush = true;
            }
          }
        } else {
          needPush = true;
        }

        if (needPush) {
          try {
            const putRes = cfg.provider === "gitlab"
              ? await gitlabPutFile(cfg, merged, remoteRes.exists, "Sync Gosha Points")
              : await githubPutFile(cfg, merged, remoteRes.sha, "Sync Gosha Points");
            cfg.lastSha = putRes.sha || "";
            log("Uploaded changes to " + (cfg.provider === "gitlab" ? "GitLab" : "GitHub"));
          } catch (putErr) {
            // One retry on GitHub 409 conflict
            if (putErr.status === 409 && cfg.provider === "github") {
              const retryRemote = await githubGetFile(cfg);
              merged = window.GoshaData.mergeStates(merged, retryRemote.data);
              setData(merged, { skipSync: true });
              const putRes2 = await githubPutFile(cfg, merged, retryRemote.sha, "Sync Gosha Points (merged)");
              cfg.lastSha = putRes2.sha || "";
              log("Resolved conflict & uploaded");
            } else {
              throw putErr;
            }
          }
        }

        cfg.lastSyncedAt = Date.now();
        setConfig(cfg);
        setStatus("synced");
        return { ok: true, pushed: needPush };
      } catch (err) {
        console.warn("Sync error:", err);
        setStatus("error");
        log("Error: " + (err.message || String(err)));
        return { ok: false, error: err.message || String(err) };
      } finally {
        syncing = false;
      }
    }

    function schedulePush() {
      const cfg = getConfig();
      if (!isConfigured(cfg)) {
        setStatus("local");
        return;
      }
      clearTimeout(pushTimer);
      pushTimer = setTimeout(() => {
        syncNow("merge");
      }, 1500);
    }

    function restartPolling() {
      clearInterval(pollTimer);
      pollTimer = null;
      const cfg = getConfig();
      if (!isConfigured(cfg)) {
        setStatus("local");
        return;
      }
      const sec = Number(cfg.intervalSec || 0);
      if (sec > 0) {
        pollTimer = setInterval(() => {
          if (document.visibilityState === "visible") {
            syncNow("merge");
          }
        }, sec * 1000);
      }
    }

    return {
      getStatus: () => status,
      getLogs: () => logs,
      testConnection,
      syncNow,
      schedulePush,
      restartPolling,
      log
    };
  }

  async function createPrivateRepo(cfg, repoName) {
    const name = String(repoName || "").trim().replace(/[^a-zA-Z0-9._-]/g, "-");
    if (!name) throw new Error("Enter a valid repository name");
    const token = (cfg.token || "").trim();
    if (!token) throw new Error("Enter your Personal Access Token first");

    if (cfg.provider === "gitlab") {
      const base = trimSlash(cfg.serverUrl || "https://gitlab.com") || "https://gitlab.com";
      const res = await fetch(`${base}/api/v4/projects`, {
        method: "POST",
        headers: {
          "PRIVATE-TOKEN": token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name,
          visibility: "private",
          initialize_with_readme: true,
          description: "Points & Goals — Family Cloud Storage"
        })
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`GitLab create failed (${res.status}): ${txt.slice(0, 140)}`);
      }
      const json = await res.json();
      return {
        repo: json.path_with_namespace || json.path || name,
        branch: json.default_branch || "main",
        url: json.web_url || ""
      };
    }

    // GitHub private repo creation
    const base = trimSlash(cfg.serverUrl || "https://api.github.com") || "https://api.github.com";
    const res = await fetch(`${base}/user/repos`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        name,
        private: true,
        auto_init: true,
        description: "Points & Goals — Family Cloud Storage"
      })
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`GitHub create failed (${res.status}): ${txt.slice(0, 140)}`);
    }
    const json = await res.json();
    return {
      repo: json.full_name || name,
      branch: json.default_branch || "main",
      url: json.html_url || ""
    };
  }

  async function listFamilyFolders(cfg) {
    const token = (cfg.token || "").trim();
    const repo = normalizeRepo(cfg.repo);
    const folder = normalizePath(cfg.baseFolder || "families");
    const branch = encodeURIComponent((cfg.branch || "main").trim());
    if (!repo || !token) throw new Error("Missing built-in repo or token");

    if (cfg.provider === "gitlab") {
      const base = trimSlash(cfg.serverUrl || "https://gitlab.com") || "https://gitlab.com";
      const project = encodeURIComponent(repo);
      const url = `${base}/api/v4/projects/${project}/repository/tree?path=${encodeURIComponent(folder)}&ref=${branch}`;
      const res = await fetch(url, { headers: { "PRIVATE-TOKEN": token } });
      if (res.status === 404) return [];
      if (!res.ok) throw new Error(`GitLab tree error (${res.status})`);
      const list = await res.json();
      return (list || []).filter((x) => x.type === "tree").map((x) => x.name);
    }

    const base = trimSlash(cfg.serverUrl || "https://api.github.com") || "https://api.github.com";
    const path = folder.split("/").map(encodeURIComponent).join("/");
    const url = `${base}/repos/${repo}/contents/${path}?ref=${branch}&_t=${Date.now()}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json"
      }
    });
    if (res.status === 404) return [];
    if (!res.ok) throw new Error(`GitHub tree error (${res.status})`);
    const list = await res.json();
    return Array.isArray(list) ? list.filter((x) => x.type === "dir").map((x) => x.name) : [];
  }

  function slugifyKid(name) {
    const map = {
      а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ё:"e",ж:"zh",з:"z",и:"i",й:"y",
      к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",
      х:"h",ц:"ts",ч:"ch",ш:"sh",щ:"sch",ъ:"",ы:"y",ь:"",э:"e",ю:"yu",я:"ya"
    };
    const raw = String(name || "kid").trim().toLowerCase()
      .split("")
      .map((ch) => (map[ch] !== undefined ? map[ch] : ch))
      .join("")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return raw || "kid";
  }

  async function saveKidsIndex(cfg, kidsList) {
    const indexCfg = { ...cfg, filePath: "kids/index.json" };
    const existing = cfg.provider === "gitlab" ? await gitlabGetFile(indexCfg) : await githubGetFile(indexCfg);
    const payload = { kids: kidsList, updatedAt: Date.now() };
    if (cfg.provider === "gitlab") {
      await gitlabPutFile(indexCfg, payload, existing.exists, "Update family kids index");
    } else {
      await githubPutFile(indexCfg, payload, existing.sha, "Update family kids index");
    }
  }

  async function readKidsIndex(cfg) {
    const indexCfg = { ...cfg, filePath: "kids/index.json" };
    try {
      const res = cfg.provider === "gitlab" ? await gitlabGetFile(indexCfg) : await githubGetFile(indexCfg);
      if (res.exists && res.data && Array.isArray(res.data.kids)) {
        return res.data.kids;
      }
    } catch {}
    // Fallback: list directories under kids/
    try {
      const dirs = await listFamilyFolders({ ...cfg, baseFolder: "kids" });
      return dirs.map((id) => ({ id, name: id.charAt(0).toUpperCase() + id.slice(1) }));
    } catch {
      return [];
    }
  }

  async function autoSetupFamilyRepo(cfg, repoNameInput, kidNameInput, currentData) {
    const repoName = String(repoNameInput || "family-points-private").trim().replace(/[^a-zA-Z0-9._-]/g, "-");
    const kidSlug = slugifyKid(kidNameInput || "gosha");
    const kidDisplay = String(kidNameInput || "Gosha").trim() || "Gosha";
    let repoPath = normalizeRepo(cfg.repo);
    let branch = (cfg.branch || "main").trim() || "main";

    if (!repoPath) {
      try {
        const created = await createPrivateRepo(cfg, repoName);
        repoPath = created.repo;
        branch = created.branch || "main";
      } catch (createErr) {
        // If repo already exists on GitHub/GitLab, discover it gracefully
        const found = await discoverFamilyRepo(cfg.provider, cfg.serverUrl, cfg.token, repoName);
        if (found && found.repo) {
          repoPath = found.repo;
          branch = found.branch || "main";
        } else {
          throw createErr;
        }
      }
    }

    const nextCfg = {
      ...cfg,
      repo: repoPath,
      branch,
      kidSlug,
      filePath: `kids/${kidSlug}/data.json`,
      intervalSec: Number(cfg.intervalSec || 15)
    };

    // Wait briefly if GitHub/GitLab just initialized the repo
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let remoteFile = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        remoteFile = nextCfg.provider === "gitlab" ? await gitlabGetFile(nextCfg) : await githubGetFile(nextCfg);
        break;
      } catch (e) {
        if (attempt < 2) await wait(900);
        else throw e;
      }
    }

    if (!remoteFile || !remoteFile.exists) {
      const seedData = currentData || window.GoshaData.createInitialState(true);
      if (nextCfg.provider === "gitlab") {
        await gitlabPutFile(nextCfg, seedData, false, `Initialize folder for ${kidDisplay}`);
      } else {
        await githubPutFile(nextCfg, seedData, "", `Initialize folder for ${kidDisplay}`);
      }
    }

    // Update kids/index.json
    const existingKids = await readKidsIndex(nextCfg);
    const mergedKids = [...existingKids.filter((k) => k.id !== kidSlug), { id: kidSlug, name: kidDisplay }];
    await saveKidsIndex(nextCfg, mergedKids);

    return { cfg: nextCfg, kids: mergedKids };
  }

  async function discoverFamilyRepo(provider, serverUrl, token, repoHint) {
    const tk = String(token || "").trim();
    if (!tk) throw new Error("Enter token first");
    const cleanHint = normalizeRepo(repoHint || "");

    // If user already supplied owner/repo or group/project, check it directly
    if (cleanHint && cleanHint.includes("/")) {
      const cfg = { provider, serverUrl, token: tk, repo: cleanHint, branch: "main" };
      const kids = await readKidsIndex(cfg);
      return { repo: cleanHint, branch: "main", kids };
    }

    if (provider === "gitlab") {
      const base = trimSlash(serverUrl || "https://gitlab.com") || "https://gitlab.com";
      const q = encodeURIComponent(cleanHint || "points");
      const res = await fetch(`${base}/api/v4/projects?membership=true&per_page=30&search=${q}`, {
        headers: { "PRIVATE-TOKEN": tk }
      });
      if (!res.ok) throw new Error(`GitLab search error (${res.status})`);
      const list = await res.json();
      const match =
        (list || []).find((p) => cleanHint && (p.path === cleanHint || p.name === cleanHint)) ||
        (list || []).find((p) => p.visibility === "private") ||
        (list || [])[0];
      if (!match) return { repo: "", branch: "main", kids: [] };
      const repo = match.path_with_namespace;
      const branch = match.default_branch || "main";
      const kids = await readKidsIndex({ provider, serverUrl, token: tk, repo, branch });
      return { repo, branch, kids };
    }

    // GitHub: list user's repos and locate family repo containing kids/index.json
    const base = trimSlash(serverUrl || "https://api.github.com") || "https://api.github.com";
    const res = await fetch(`${base}/user/repos?per_page=50&sort=updated&affiliation=owner,collaborator`, {
      headers: {
        Authorization: `Bearer ${tk}`,
        Accept: "application/vnd.github+json"
      }
    });
    if (!res.ok) throw new Error(`GitHub repos error (${res.status})`);
    const list = await res.json();
    const candidates = (Array.isArray(list) ? list : []).sort((a, b) => {
      const aScore = (a.name.includes("points") || a.name.includes("gosha") ? 2 : 0) + (a.private ? 1 : 0);
      const bScore = (b.name.includes("points") || b.name.includes("gosha") ? 2 : 0) + (b.private ? 1 : 0);
      return bScore - aScore;
    });
    for (const r of candidates) {
      if (cleanHint && r.name !== cleanHint && r.full_name !== cleanHint) continue;
      const repo = r.full_name;
      const branch = r.default_branch || "main";
      const kids = await readKidsIndex({ provider, serverUrl, token: tk, repo, branch });
      if (kids.length) return { repo, branch, kids };
    }
    if (candidates.length && cleanHint) {
      const exact = candidates.find((r) => r.name === cleanHint || r.full_name === cleanHint);
      if (exact) return { repo: exact.full_name, branch: exact.default_branch || "main", kids: [] };
    }
    return { repo: "", branch: "main", kids: [] };
  }

  async function uploadKidFile(cfg, fileName, base64Content) {
    const safeName = `${Date.now()}_${String(fileName || "file").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const slug = slugifyKid(cfg.kidSlug || "gosha");
    const relPath = `kids/${slug}/files/${safeName}`;
    if (cfg.provider === "gitlab") {
      const base = trimSlash(cfg.serverUrl || "https://gitlab.com") || "https://gitlab.com";
      const project = encodeURIComponent(normalizeRepo(cfg.repo));
      const path = encodeURIComponent(relPath);
      const res = await fetch(`${base}/api/v4/projects/${project}/repository/files/${path}`, {
        method: "POST",
        headers: {
          "PRIVATE-TOKEN": cfg.token.trim(),
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          branch: (cfg.branch || "main").trim(),
          encoding: "base64",
          content: base64Content,
          commit_message: `Upload file ${safeName}`
        })
      });
      if (!res.ok) throw new Error(`GitLab upload ${res.status}`);
      return { path: relPath, name: safeName };
    }
    const base = trimSlash(cfg.serverUrl || "https://api.github.com") || "https://api.github.com";
    const repo = normalizeRepo(cfg.repo);
    const encPath = relPath.split("/").map(encodeURIComponent).join("/");
    const res = await fetch(`${base}/repos/${repo}/contents/${encPath}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${cfg.token.trim()}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: `Upload file ${safeName}`,
        content: base64Content,
        branch: (cfg.branch || "main").trim()
      })
    });
    if (!res.ok) throw new Error(`GitHub upload ${res.status}`);
    return { path: relPath, name: safeName };
  }

  window.GoshaSync = {
    createSyncEngine,
    createPrivateRepo,
    listFamilyFolders,
    slugifyKid,
    readKidsIndex,
    saveKidsIndex,
    autoSetupFamilyRepo,
    discoverFamilyRepo,
    uploadKidFile,
    isConfigured,
    normalizeRepo
  };
})();
