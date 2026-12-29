package com.theday.calendar;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "MirrorUpdater")
public class MirrorUpdaterPlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        JSArray urlsArray = call.getArray("urls");
        JSArray labelsArray = call.getArray("labels");
        String version = call.getString("version", "latest");
        String expectedSha256 = call.getString("sha256", "");

        if (urlsArray == null || urlsArray.length() == 0) {
            call.reject("没有可用的镜像下载地址");
            return;
        }

        List<String> urls = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        for (int i = 0; i < urlsArray.length(); i++) {
            try {
                String u = urlsArray.getString(i);
                if (u != null && !u.trim().isEmpty()) {
                    urls.add(u.trim());
                    String lbl = (labelsArray != null && i < labelsArray.length())
                        ? labelsArray.optString(i, "镜像 " + (i + 1))
                        : ("镜像 " + (i + 1));
                    labels.add(lbl);
                }
            } catch (Exception ignored) {}
        }

        if (urls.isEmpty()) {
            call.reject("下载地址为空");
            return;
        }

        executor.execute(() -> {
            Context context = getContext();
            File dir = new File(context.getCacheDir(), "updates");
            if (!dir.exists()) {
                dir.mkdirs();
            }
            String safeVer = version.replaceAll("[^0-9A-Za-z._-]", "_");
            File targetFile = new File(dir, "Theday-v" + safeVer + ".apk");
            File tempFile = new File(dir, "Theday-v" + safeVer + ".apk.part");

            String lastErr = "连接超时";
            for (int i = 0; i < urls.size(); i++) {
                String urlStr = urls.get(i);
                String label = labels.get(i);
                try {
                    emitProgress(0, 0, 0, label + " 连接中…");
                    downloadWithRedirects(urlStr, tempFile, label, expectedSha256);
                    if (targetFile.exists()) {
                        targetFile.delete();
                    }
                    if (!tempFile.renameTo(targetFile)) {
                        throw new Exception("保存安装包失败");
                    }
                    emitProgress(100, targetFile.length(), targetFile.length(), label + " 下载完成");
                    launchApkInstaller(context, targetFile);
                    JSObject ret = new JSObject();
                    ret.put("ok", true);
                    ret.put("mirror", label);
                    ret.put("path", targetFile.getAbsolutePath());
                    call.resolve(ret);
                    return;
                } catch (Exception e) {
                    lastErr = label + ": " + (e.getMessage() != null ? e.getMessage() : e.toString());
                    if (tempFile.exists()) {
                        tempFile.delete();
                    }
                }
            }
            call.reject("所有镜像均下载失败（" + lastErr + "）");
        });
    }

    private void downloadWithRedirects(String startUrl, File outFile, String label, String expectedSha256) throws Exception {
        String currentUrl = startUrl;
        HttpURLConnection conn = null;
        for (int hop = 0; hop < 6; hop++) {
            URL url = new URL(currentUrl);
            conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(12000);
            conn.setReadTimeout(25000);
            conn.setRequestProperty("User-Agent", "Theday-Android-Updater/1.0");
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                || code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == HttpURLConnection.HTTP_SEE_OTHER
                || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) {
                    throw new Exception("重定向地址为空");
                }
                currentUrl = new URL(url, loc).toString();
                continue;
            }
            if (code != HttpURLConnection.HTTP_OK) {
                conn.disconnect();
                throw new Exception("HTTP " + code);
            }
            break;
        }

        if (conn == null) {
            throw new Exception("无法建立连接");
        }

        long total = conn.getContentLengthLong();
        MessageDigest digest = (expectedSha256 != null && expectedSha256.trim().length() == 64)
            ? MessageDigest.getInstance("SHA-256")
            : null;

        try (InputStream in = new BufferedInputStream(conn.getInputStream());
             FileOutputStream fos = new FileOutputStream(outFile)) {
            byte[] buf = new byte[16384];
            long downloaded = 0;
            int read;
            long lastEmitTime = 0;
            while ((read = in.read(buf)) != -1) {
                fos.write(buf, 0, read);
                if (digest != null) {
                    digest.update(buf, 0, read);
                }
                downloaded += read;
                long now = System.currentTimeMillis();
                if (now - lastEmitTime >= 120) {
                    lastEmitTime = now;
                    int pct = total > 0 ? (int) Math.min(99, (downloaded * 100L) / total) : 50;
                    emitProgress(pct, downloaded, total, label);
                }
            }
            fos.flush();
            if (downloaded < 100 * 1024) {
                throw new Exception("下载文件异常过小");
            }
        } finally {
            conn.disconnect();
        }

        if (digest != null) {
            byte[] hash = digest.digest();
            StringBuilder sb = new StringBuilder();
            for (byte b : hash) {
                sb.append(String.format("%02x", b));
            }
            if (!sb.toString().equalsIgnoreCase(expectedSha256.trim())) {
                throw new Exception("安装包完整性校验不一致");
            }
        }
    }

    private void emitProgress(int percent, long downloaded, long total, String mirror) {
        JSObject data = new JSObject();
        data.put("percent", percent);
        data.put("downloaded", downloaded);
        data.put("total", total);
        data.put("mirror", mirror);
        notifyListeners("downloadProgress", data);
    }

    private void launchApkInstaller(Context context, File apkFile) {
        Uri apkUri = FileProvider.getUriForFile(
            context,
            context.getPackageName() + ".fileprovider",
            apkFile
        );
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(intent);
    }
}
