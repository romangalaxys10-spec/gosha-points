package com.gosha.points;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.graphics.Insets;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.util.ArrayList;
import java.util.List;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final String DATA_FILE = "gosha_data.json";
    private static final String SYNC_FILE = "gosha_sync.json";
    private static final int FILE_CHOOSER_REQ = 1001;
    private static final int MEDIA_PERM_REQ = 1002;

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private PermissionRequest pendingPermissionRequest;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFFF4F6FB);
        root.setFitsSystemWindows(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets ime = insets.getInsets(WindowInsets.Type.ime());
                int bottom = Math.max(bars.bottom, ime.bottom);
                v.setPadding(bars.left, bars.top, bars.right, bottom);
                return WindowInsets.CONSUMED;
            });
        }
        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));
        setContentView(root);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        settings.setMediaPlaybackRequiresUserGesture(false);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl() == null ? "" : request.getUrl().toString();
                return handleExternalishUrl(view, url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleExternalishUrl(view, url);
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    List<String> needed = new ArrayList<>();
                    for (String res : request.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res) &&
                                checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                            needed.add(Manifest.permission.CAMERA);
                        }
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res) &&
                                checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                            needed.add(Manifest.permission.RECORD_AUDIO);
                        }
                    }
                    if (needed.isEmpty()) {
                        request.grant(request.getResources());
                    } else {
                        pendingPermissionRequest = request;
                        requestPermissions(needed.toArray(new String[0]), MEDIA_PERM_REQ);
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    // Build mime list from the web input's accept= so photos are offered,
                    // while keeping JSON/text for backup import.
                    java.util.Set<String> mimes = new java.util.LinkedHashSet<>();
                    boolean any = false;
                    for (String t : params.getAcceptTypes()) {
                        if (t == null || t.trim().isEmpty()) continue;
                        t = t.trim();
                        if (t.startsWith("image/")) { mimes.add("image/*"); any = true; }
                        else if (t.contains("json") || t.contains("text")) { mimes.add("application/json"); mimes.add("text/plain"); any = true; }
                        else if (t.contains("pdf")) { mimes.add("application/pdf"); any = true; }
                        else if (t.equals("*/*")) { any = false; break; }
                    }
                    if (any && !mimes.isEmpty()) {
                        intent.setType("*/*");
                        intent.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
                        intent.addCategory(Intent.CATEGORY_OPENABLE);
                    }
                    startActivityForResult(intent, FILE_CHOOSER_REQ);
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
                return true;
            }
        });

        webView.addJavascriptInterface(new GoshaBridge(), "GoshaNative");
        webView.loadUrl("file:///android_asset/web/index.html");
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == MEDIA_PERM_REQ && pendingPermissionRequest != null) {
            boolean allGranted = true;
            for (int r : grantResults) {
                if (r != PackageManager.PERMISSION_GRANTED) {
                    allGranted = false;
                    break;
                }
            }
            if (allGranted) {
                pendingPermissionRequest.grant(pendingPermissionRequest.getResources());
            } else {
                pendingPermissionRequest.deny();
            }
            pendingPermissionRequest = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQ && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                Uri uri = data.getData();
                if (uri != null) {
                    results = new Uri[]{uri};
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    private boolean handleExternalishUrl(WebView view, String url) {
        if (url == null || url.isEmpty()) return false;
        if (url.startsWith("file://") || url.startsWith("data:") || url.startsWith("blob:")
                || url.startsWith("javascript:") || url.startsWith("about:")) return false;
        if (url.startsWith("intent://")) {
            String https = null;
            try {
                Intent parsed = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                String fallback = parsed.getStringExtra("browser_fallback_url");
                if (fallback != null && fallback.startsWith("http")) https = fallback;
                android.net.Uri u = parsed.getData();
                if (https == null && u != null && u.toString().contains("meet.jit.si")) {
                    https = "https://" + u.toString().replaceFirst("^/*", "");
                }
            } catch (Exception ignored) {}
            if (https == null && url.contains("meet.jit.si")) {
                https = "https://" + url.substring("intent://".length());
            }
            final String open = https == null ? "https://meet.jit.si" : https;
            runOnUiThread(() -> {
                android.widget.Toast.makeText(MainActivity.this, "Opening call in browser…", android.widget.Toast.LENGTH_SHORT).show();
                openHttp(open);
            });
            return true;
        }
        if (!url.startsWith("http://") && !url.startsWith("https://")) return true;
        return false;
    }

    private void openHttp(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            if (webView != null) webView.loadUrl(url);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null) {
            webView.evaluateJavascript("window.GoshaBackHandler ? window.GoshaBackHandler() : false", value -> {
                if (!"true".equals(value)) {
                    MainActivity.super.onBackPressed();
                }
            });
        } else {
            super.onBackPressed();
        }
    }

    private String readPrivateFile(String filename) {
        File file = new File(getFilesDir(), filename);
        if (!file.exists()) return "";
        StringBuilder sb = new StringBuilder();
        try (FileInputStream fis = new FileInputStream(file);
             BufferedReader br = new BufferedReader(new InputStreamReader(fis, StandardCharsets.UTF_8))) {
            String line;
            while ((line = br.readLine()) != null) {
                sb.append(line).append('\n');
            }
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    private boolean writePrivateFile(String filename, String content) {
        File tmp = new File(getFilesDir(), filename + ".tmp");
        File dst = new File(getFilesDir(), filename);
        try (FileOutputStream fos = new FileOutputStream(tmp)) {
            fos.write((content == null ? "" : content).getBytes(StandardCharsets.UTF_8));
            fos.flush();
            return tmp.renameTo(dst);
        } catch (Exception e) {
            return false;
        }
    }

    private class GoshaBridge {
        @JavascriptInterface
        public String readData() {
            return readPrivateFile(DATA_FILE);
        }

        @JavascriptInterface
        public boolean writeData(String json) {
            return writePrivateFile(DATA_FILE, json);
        }

        @JavascriptInterface
        public String readSyncConfig() {
            return readPrivateFile(SYNC_FILE);
        }

        @JavascriptInterface
        public boolean writeSyncConfig(String json) {
            return writePrivateFile(SYNC_FILE, json);
        }

        @JavascriptInterface
        public boolean exportFile(String filename, String json) {
            try {
                File dir = getExternalFilesDir(null);
                if (dir == null) dir = getFilesDir();
                File out = new File(dir, filename);
                try (FileOutputStream fos = new FileOutputStream(out)) {
                    fos.write(json.getBytes(StandardCharsets.UTF_8));
                    fos.flush();
                }
                Intent share = new Intent(Intent.ACTION_SEND);
                share.setType("application/json");
                share.putExtra(Intent.EXTRA_SUBJECT, filename);
                share.putExtra(Intent.EXTRA_TEXT, json);
                runOnUiThread(() -> startActivity(Intent.createChooser(share, "Save / Share Backup")));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openExternalUrl(String url) {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                runOnUiThread(() -> startActivity(intent));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean isOnline() {
            try {
                ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
                if (cm == null) return true;
                Network net = cm.getActiveNetwork();
                if (net == null) return false;
                NetworkCapabilities caps = cm.getNetworkCapabilities(net);
                return caps != null && (
                        caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
                        caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ||
                        caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
                );
            } catch (Exception e) {
                return true;
            }
        }

        @JavascriptInterface
        public boolean isAppInstalled(String packageName) {
            try {
                String pkg = packageName == null ? "" : packageName;
                getPackageManager().getPackageInfo(pkg, 0);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean launchApp(String packageName) {
            try {
                String pkg = packageName == null ? "" : packageName;
                Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
                if (i == null) return false;
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                runOnUiThread(() -> startActivity(i));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void setPipModel(String baseUrl, String apiKey, String model) {
            PipControlService.setModel(baseUrl, apiKey, model);
        }

        @JavascriptInterface
        public void startPip() {
            runOnUiThread(() -> {
                if (!PipControlService.isAccessibilityOn(MainActivity.this)) {
                    try {
                        startActivity(new Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS)
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                    } catch (Exception ignored) {}
                    android.widget.Toast.makeText(MainActivity.this,
                            "Enable Pip Control in Accessibility", android.widget.Toast.LENGTH_LONG).show();
                    return;
                }
                PipControlService.startPip(MainActivity.this);
            });
        }

        @JavascriptInterface
        public boolean pipAccessibilityOn() {
            return PipControlService.isAccessibilityOn(MainActivity.this);
        }

        @JavascriptInterface
        public void setPipBlock(String extra) {
            PipControlService.setBlockExtra(MainActivity.this, extra);
        }

        @JavascriptInterface
        public String readActivity() {
            return PipControlService.readActivityFile(MainActivity.this);
        }
    }
}
