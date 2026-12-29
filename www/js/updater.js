// Theday 免跳 GitHub 应用内国内镜像直连更新客户端

const GITHUB_OWNER = 'TDDZ-create';
const GITHUB_REPO = 'theday-calendar';

export function getAppVersion() {
  const meta = document.querySelector('meta[name="app-version"]');
  return (meta && meta.content ? meta.content.trim() : '1.0.0').replace(/^v/i, '');
}

export function compareVersions(a, b) {
  const pa = String(a || '0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function buildManifestUrls(customPrefix) {
  const rawGitHub = `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/main/version.json`;
  const list = [];
  if (customPrefix && customPrefix.trim()) {
    const pref = customPrefix.trim().replace(/\/+$/, '') + '/';
    list.push({ name: '自定义加速源', url: pref + rawGitHub });
  }
  list.push(
    { name: 'jsDelivr 国内节点', url: `https://cdn.jsdelivr.net/gh/${GITHUB_OWNER}/${GITHUB_REPO}@main/version.json` },
    { name: 'Fastly 加速节点', url: `https://fastly.jsdelivr.net/gh/${GITHUB_OWNER}/${GITHUB_REPO}@main/version.json` },
    { name: '国内镜像 A (ghproxy.net)', url: `https://ghproxy.net/${rawGitHub}` },
    { name: '国内镜像 B (gh-proxy)', url: `https://gh-proxy.com/${rawGitHub}` },
    { name: 'GitHub 直连', url: rawGitHub }
  );
  return list;
}

export function buildApkMirrorUrls(apkUrl, customPrefix) {
  if (!apkUrl) return [];
  const urls = [];
  if (customPrefix && customPrefix.trim()) {
    const pref = customPrefix.trim().replace(/\/+$/, '') + '/';
    urls.push({ label: '自定义镜像', url: pref + apkUrl });
  }
  if (apkUrl.startsWith('https://github.com/')) {
    urls.push(
      { label: '国内镜像 A (ghproxy.net)', url: `https://ghproxy.net/${apkUrl}` },
      { label: '国内镜像 B (gh-proxy)', url: `https://gh-proxy.com/${apkUrl}` },
      { label: '国内镜像 C (edgeone)', url: `https://edgeone.gh-proxy.com/${apkUrl}` },
      { label: 'GitHub 源站', url: apkUrl }
    );
  } else {
    urls.push({ label: '直连下载', url: apkUrl });
  }
  return urls;
}

async function fetchJsonWithTimeout(url, timeoutMs = 6500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const sep = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${sep}t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function checkMirrorUpdate(customPrefix = '') {
  const currentVersion = getAppVersion();
  const sources = buildManifestUrls(customPrefix);
  let lastError = null;

  for (const src of sources) {
    try {
      const data = await fetchJsonWithTimeout(src.url);
      if (data && data.version) {
        const latestVersion = String(data.version).replace(/^v/i, '');
        const hasUpdate = compareVersions(latestVersion, currentVersion) > 0;
        const mirrorList = buildApkMirrorUrls(data.apk_url, customPrefix);
        return {
          ok: true,
          sourceName: src.name,
          currentVersion,
          latestVersion,
          hasUpdate,
          notes: data.notes || '包含体验优化与问题修复',
          apkUrl: data.apk_url || '',
          apkSize: data.apk_size || 0,
          sha256: data.sha256 || '',
          mirrorUrls: mirrorList,
        };
      }
    } catch (err) {
      lastError = err;
    }
  }

  return {
    ok: false,
    currentVersion,
    error: lastError ? String(lastError.message || lastError) : '所有镜像节点均连接超时',
  };
}

export function hasNativeMirrorInstaller() {
  const cap = window.Capacitor;
  return Boolean(cap && cap.Plugins && cap.Plugins.MirrorUpdater && typeof cap.Plugins.MirrorUpdater.downloadAndInstall === 'function');
}

export async function startInAppMirrorInstall(updateInfo, onProgress) {
  const cap = window.Capacitor;
  const plugin = cap && cap.Plugins && cap.Plugins.MirrorUpdater;
  if (!plugin || typeof plugin.downloadAndInstall !== 'function') {
    // 非 Android 真机（浏览器预览）：直接用镜像链接触发下载
    const first = updateInfo.mirrorUrls && updateInfo.mirrorUrls[0];
    if (first && first.url) {
      window.open(first.url, '_blank', 'noopener');
      return { ok: true, mode: 'browser' };
    }
    return { ok: false, error: '当前环境无可用安装包链接' };
  }

  let listenerHandle = null;
  try {
    if (typeof plugin.addListener === 'function' && typeof onProgress === 'function') {
      listenerHandle = await plugin.addListener('downloadProgress', (ev) => {
        onProgress(ev);
      });
    }
    const res = await plugin.downloadAndInstall({
      urls: updateInfo.mirrorUrls.map(m => m.url),
      labels: updateInfo.mirrorUrls.map(m => m.label),
      version: updateInfo.latestVersion,
      sha256: updateInfo.sha256 || '',
    });
    return { ok: true, mode: 'native', result: res };
  } catch (err) {
    return { ok: false, error: (err && err.message) ? err.message : String(err) };
  } finally {
    if (listenerHandle && typeof listenerHandle.remove === 'function') {
      try { await listenerHandle.remove(); } catch (_) {}
    }
  }
}
