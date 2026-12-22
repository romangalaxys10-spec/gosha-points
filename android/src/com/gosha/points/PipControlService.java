package com.gosha.points;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Pip Control — a kid-safe Accessibility agent embedded in Gosha Points.
 * Ported from the core loop of https://github.com/LarryWg/freedive (MIT):
 * floating Pip, visible steps, Stop, screen-text planner, tap / open / type.
 * No Compose, no OkHttp, no screenshots. Parent blocklist always wins.
 */
public class PipControlService extends AccessibilityService {
    private static final String TAG = "PipControl";
    private static final String PREFS = "gosha_pip_native_v1";
    private static final int MAX_NODES = 90;
    private static final int MAX_CHARS = 6000;

    private static final String[] DEFAULT_BLOCK = {
            "com.google.android.youtube", "com.android.settings", "com.android.systemui",
            "com.whatsapp", "org.telegram.messenger", "com.android.vending",
            "com.google.android.apps.messaging", "com.google.android.wallet",
            "com.instagram.android", "com.snapchat.android", "com.zhiliaoapp.musically",
            "com.spotify.music", "com.paypal.android", "com.sec.android.app.sbrowser"
    };

    private static volatile PipControlService self;
    private static volatile String baseUrl = "https://api.deepseek.com/v1";
    private static volatile String apiKey = "";
    private static volatile String model = "deepseek-chat";
    private static volatile boolean agentOn = false;

    private WindowManager wm;
    private Handler main;
    private ExecutorService io;
    private View handle;
    private View panel;
    private ImageView pipFace;
    private TextView status;
    private TextView log;
    private EditText input;
    private SpeechRecognizer speech;
    private boolean listening;
    private float dragX, dragY;
    private int homeX, homeY;
    private final StringBuilder transcript = new StringBuilder();

    public static boolean connected() { return self != null; }
    public static void setModel(String url, String key, String m) {
        if (url != null && url.trim().length() > 0) baseUrl = url.trim();
        if (key != null) apiKey = key.trim();
        if (m != null && m.trim().length() > 0) model = m.trim();
        agentOn = apiKey != null && !apiKey.isEmpty();
    }
    public static boolean isAccessibilityOn(android.content.Context c) {
        String s = android.provider.Settings.Secure.getString(
                c.getContentResolver(), android.provider.Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        return s != null && s.contains("com.gosha.points/.PipControlService");
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        self = this;
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        main = new Handler(Looper.getMainLooper());
        io = Executors.newSingleThreadExecutor();
        agentOn = true;
        showHandle();
    }

    private String lastPkg = "";
    private long lastPkgAt = 0;

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {
        if (e == null) return;
        int type = e.getEventType();
        if (type != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && type != AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) return;
        CharSequence pkgCs = e.getPackageName();
        String pkg = pkgCs == null ? currentPackage() : pkgCs.toString();
        if (pkg == null || pkg.isEmpty()) pkg = currentPackage();
        if (pkg == null || pkg.isEmpty()) return;
        long now = System.currentTimeMillis();
        if (pkg.equals(lastPkg) && now - lastPkgAt < 4000) return;
        if (pkg.contains("com.gosha.points") || pkg.contains("launcher") ||
            pkg.contains("inputmethod") || pkg.contains("systemui") ||
            pkg.contains("com.google.android.inputmethod")) return;
        lastPkg = pkg;
        lastPkgAt = now;
        String label = e.getText() != null && !e.getText().isEmpty() ? e.getText().get(0).toString() : "";
        logActivity("app", pkg, label, "");
    }

    @Override
    public void onInterrupt() { hidePanel(); }

    public static void logActivity(String kind, String pkg, String title, String detail) {
        PipControlService s = self;
        if (s == null) return;
        s.writeActivity(kind, pkg, title, detail);
    }

    private void writeActivity(String kind, String pkg, String title, String detail) {
        try {
            org.json.JSONArray arr;
            try {
                String raw = readPrivateFile("gosha_activity.json");
                arr = raw == null || raw.isEmpty() ? new org.json.JSONArray() : new org.json.JSONArray(raw);
            } catch (Exception e) {
                arr = new org.json.JSONArray();
            }
            org.json.JSONObject item = new org.json.JSONObject();
            item.put("id", "act_" + System.currentTimeMillis() + "_" + (int) (Math.random() * 999));
            item.put("kind", kind);
            item.put("pkg", pkg == null ? "" : pkg);
            item.put("title", title == null ? "" : title);
            item.put("detail", detail == null ? "" : detail);
            item.put("createdAt", System.currentTimeMillis());
            item.put("updatedAt", System.currentTimeMillis());
            arr.put(item);
            while (arr.length() > 200) {
                org.json.JSONArray next = new org.json.JSONArray();
                for (int i = arr.length() - 80; i < arr.length(); i++) next.put(arr.get(i));
                arr = next;
            }
            writePrivateFile("gosha_activity.json", arr.toString());
        } catch (Exception ignored) {}
    }

    public static String readActivityFile(android.content.Context c) {
        try {
            File f = new File(c.getFilesDir(), "gosha_activity.json");
            if (!f.exists()) return "[]";
            java.io.BufferedReader br = new java.io.BufferedReader(new java.io.InputStreamReader(new java.io.FileInputStream(f), StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            br.close();
            return sb.toString();
        } catch (Exception e) {
            return "[]";
        }
    }

    private String readPrivateFile(String name) {
        try {
            java.io.File f = new java.io.File(getFilesDir(), name);
            if (!f.exists()) return "[]";
            java.io.BufferedReader br = new java.io.BufferedReader(new java.io.InputStreamReader(new java.io.FileInputStream(f), StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            br.close();
            return sb.toString();
        } catch (Exception e) {
            return "[]";
        }
    }

    private boolean writePrivateFile(String name, String content) {
        try {
            java.io.File tmp = new java.io.File(getFilesDir(), name + ".tmp");
            java.io.File dst = new java.io.File(getFilesDir(), name);
            try (java.io.FileOutputStream fos = new java.io.FileOutputStream(tmp)) {
                fos.write((content == null ? "" : content).getBytes(StandardCharsets.UTF_8));
            }
            return tmp.renameTo(dst);
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    public boolean onUnbind(Intent intent) {
        self = null;
        hideAll();
        return super.onUnbind(intent);
    }

    public static void startPip(android.content.Context c) {
        PipControlService s = self;
        if (s == null) {
            c.startService(new Intent(c, PipControlService.class));
            android.widget.Toast.makeText(c, "Enable Pip in Accessibility", android.widget.Toast.LENGTH_LONG).show();
            try {
                c.startActivity(new Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception ignored) {}
            return;
        }
        s.main.post(() -> s.showHandle());
    }

    // ---------- overlay ----------
    private Drawable pipDrawable(String name) {
        try {
            InputStream is = getAssets().open("web/img/pip/" + name);
            Bitmap b = BitmapFactory.decodeStream(is);
            is.close();
            if (b != null) return new BitmapDrawable(getResources(), b);
        } catch (Exception ignored) {}
        return getResources().getDrawable(android.R.drawable.ic_menu_compass, getTheme());
    }

    private android.graphics.drawable.GradientDrawable panelBg() {
        android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable();
        g.setColor(0xF0161E31);
        g.setCornerRadii(new float[]{dp(22), dp(22), dp(22), dp(22), 0, 0, 0, 0});
        return g;
    }

    private android.graphics.drawable.GradientDrawable inputBg() {
        android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable();
        g.setColor(0xFFFFFFFF);
        g.setCornerRadius(dp(12));
        return g;
    }

    private android.graphics.drawable.GradientDrawable btnBg(int color) {
        android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(12));
        return g;
    }

    private android.graphics.drawable.GradientDrawable stopBg() {
        android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable();
        g.setColor(0xFFDC2626);
        g.setCornerRadius(dp(14));
        return g;
    }

    private android.graphics.drawable.GradientDrawable handleBg() {
        android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable();
        g.setColor(0xFF3B5BDB);
        g.setCornerRadius(dp(28));
        return g;
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private void showHandle() {
        if (handle != null) return;
        int size = dp(56);
        ImageView iv = new ImageView(this);
        iv.setImageDrawable(pipDrawable("pip_blink.webp"));
        iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
        iv.setContentDescription("Pip");
        iv.setBackground(handleBg());
        iv.setPadding(dp(6), dp(6), dp(6), dp(6));
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(
                size, size,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
                PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.START;
        p.x = dp(12);
        p.y = dp(180);
        iv.setOnTouchListener((v, ev) -> {
            switch (ev.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    dragX = ev.getRawX() - p.x;
                    dragY = ev.getRawY() - p.y;
                    return true;
                case MotionEvent.ACTION_MOVE: {
                    int nx = Math.max(0, Math.min((int) (ev.getRawX() - dragX), getResources().getDisplayMetrics().widthPixels - size));
                    int ny = Math.max(0, Math.min((int) (ev.getRawY() - dragY), getResources().getDisplayMetrics().heightPixels - size));
                    p.x = nx; p.y = ny;
                    homeX = nx; homeY = ny;
                    try { wm.updateViewLayout(iv, p); } catch (Exception ignored) {}
                    return true;
                }
                case MotionEvent.ACTION_UP:
                    if (Math.abs(ev.getRawX() - dragX - p.x) < dp(8) && Math.abs(ev.getRawY() - dragY - p.y) < dp(8)) {
                        // tap
                    }
                    return true;
            }
            return false;
        });
        iv.setOnClickListener(v -> togglePanel());
        try {
            wm.addView(iv, p);
            handle = iv;
            setFace("pip_listening.webp");
        } catch (Exception e) {
            handle = null;
        }
    }

    private void togglePanel() {
        if (panel != null) hidePanel();
        else showPanel();
    }

    private void setFace(String name) {
        if (pipFace != null) {
            pipFace.setImageDrawable(pipDrawable(name));
        } else if (handle instanceof ImageView) {
            ((ImageView) handle).setImageDrawable(pipDrawable(name));
        }
    }

    private void showPanel() {
        if (panel != null) return;
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(14), dp(10), dp(14), dp(14));
        root.setBackground(panelBg());

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        pipFace = new ImageView(this);
        pipFace.setImageDrawable(pipDrawable("pip_thinking.webp"));
        pipFace.setLayoutParams(new LinearLayout.LayoutParams(dp(40), dp(40)));
        head.addView(pipFace);
        TextView title = new TextView(this);
        title.setText("Pip  ·  kid-safe agent");
        title.setTextColor(0xFFFFFFFF);
        title.setTextSize(14);
        title.setPadding(dp(10), 0, 0, 0);
        head.addView(title);
        View stop = new View(this);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(dp(28), dp(28));
        sp.leftMargin = dp(8);
        stop.setBackground(stopBg());
        stop.setOnClickListener(v -> { setStatus("Stopped"); hidePanel(); });
        head.addView(stop);
        root.addView(head);

        status = new TextView(this);
        status.setTextColor(0xFFB3C0DA);
        status.setTextSize(12);
        status.setPadding(0, dp(6), 0, dp(4));
        status.setText("Ask, or tap Send to read this screen. Stop always works.");
        root.addView(status);

        ScrollView sc = new ScrollView(this);
        LinearLayout.LayoutParams scLP = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(150));
        sc.setLayoutParams(scLP);
        log = new TextView(this);
        log.setTextColor(0xFFFFFFFF);
        log.setTextSize(13);
        log.setPadding(0, dp(4), 0, dp(4));
        sc.addView(log);
        root.addView(sc);

        input = new EditText(this);
        input.setHint("Ask Pip… homework, tap, open");
        input.setTextSize(14);
        input.setTextColor(0xFF161E31);
        input.setHintTextColor(0xFF7E8BA3);
        input.setBackground(inputBg());
        input.setPadding(dp(10), dp(8), dp(10), dp(8));
        input.setMaxLines(2);
        root.addView(input);

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        TextView send = btn("Send", 0xFF3B5BDB);
        TextView mic = btn("🎤", 0xFF0F9D68);
        TextView hide = btn("Hide", 0xFF52607A);
        row.addView(send);
        row.addView(mic);
        row.addView(hide);
        root.addView(row);

        send.setOnClickListener(v -> submit());
        input.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            public void onTextChanged(CharSequence s, int a, int b, int c) {}
            public void afterTextChanged(Editable s) {
                if (s.length() > 0) setFace("pip_listening.webp");
            }
        });
        mic.setOnClickListener(v -> startVoice());
        hide.setOnClickListener(v -> hidePanel());

        WindowManager.LayoutParams p = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.BOTTOM;
        try {
            wm.addView(root, p);
            panel = root;
            setFace("pip_thinking.webp");
            appendLog("Pip is on this screen. I will not open blocked apps.");
        } catch (Exception e) {
            panel = null;
        }
    }

    private TextView btn(String label, int color) {
        TextView b = new TextView(this);
        b.setText(label);
        b.setTextColor(0xFFFFFFFF);
        b.setTextSize(13);
        b.setGravity(Gravity.CENTER);
        b.setBackground(btnBg(color));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, dp(40), 1f);
        p.setMargins(dp(4), dp(8), dp(4), 0);
        b.setLayoutParams(p);
        return b;
    }

    private void appendLog(String s) {
        if (log == null) return;
        main.post(() -> {
            if (log == null) return;
            transcript.append(s).append('\n');
            if (transcript.length() > 4000) transcript.delete(0, transcript.length() - 2000);
            log.setText(transcript.toString());
        });
    }

    private void setStatus(String s) {
        if (status == null) return;
        main.post(() -> { if (status != null) status.setText(s); });
    }

    private void hidePanel() {
        if (panel != null) {
            try { wm.removeView(panel); } catch (Exception ignored) {}
            panel = null;
        }
        pipFace = null; status = null; log = null; input = null;
        if (listening && speech != null) { speech.stopListening(); }
        setFace("pip_paused.webp");
    }

    private void hideAll() {
        hidePanel();
        if (handle != null) {
            try { wm.removeView(handle); } catch (Exception ignored) {}
            handle = null;
        }
    }

    // ---------- voice ----------
    private void startVoice() {
        if (listening) return;
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            setStatus("No speech service on this phone. Type instead.");
            return;
        }
        listening = true;
        setFace("pip_listening.webp");
        setStatus("Listening…");
        speech = SpeechRecognizer.createSpeechRecognizer(this);
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag());
        speech.setRecognitionListener(new RecognitionListener() {
            public void onReadyForSpeech(Bundle p) {}
            public void onBeginningOfSpeech() { setFace("pip_listening.webp"); }
            public void onRmsChanged(float r) {}
            public void onBufferReceived(byte[] b) {}
            public void onEndOfSpeech() { setFace("pip_thinking.webp"); }
            public void onError(int e) { listening = false; setStatus("Mic error — type instead."); setFace("pip_error.webp"); }
            public void onResults(Bundle res) {
                listening = false;
                ArrayList<String> list = res.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (list != null && !list.isEmpty() && input != null) {
                    input.setText(list.get(0));
                    submit();
                } else setStatus("Didn't catch that. Type instead.");
            }
            public void onPartialResults(Bundle p) {}
            public void onEvent(int t, Bundle p) {}
        });
        speech.startListening(i);
    }

    private void submit() {
        if (input == null) return;
        String goal = input.getText().toString().trim();
        if (goal.isEmpty()) return;
        setFace("pip_working.webp");
        setStatus("Reading screen…");
        appendLog("You: " + goal);
        io.execute(() -> {
            try {
                String screen = readScreen();
                String reply = plan(goal, screen);
                applyReply(reply, goal);
            } catch (Exception e) {
                main.post(() -> { setStatus("Pip error: " + e.getMessage()); setFace("pip_error.webp"); });
                appendLog("Pip: ⚠️ " + e.getMessage());
            }
        });
    }

    // ---------- screen ----------
    private String currentPackage() {
        AccessibilityNodeInfo n = getRootInActiveWindow();
        return n == null || n.getPackageName() == null ? "" : n.getPackageName().toString();
    }

    private String readScreen() {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return "(no window)";
        StringBuilder sb = new StringBuilder();
        Set<AccessibilityNodeInfo> seen = Collections.newSetFromMap(new java.util.IdentityHashMap<>());
        walk(root, sb, seen, 0);
        if (sb.length() > MAX_CHARS) sb.setLength(MAX_CHARS);
        String pkg = currentPackage();
        return "APP: " + pkg + "\n" + sb;
    }

    private void walk(AccessibilityNodeInfo n, StringBuilder sb, Set<AccessibilityNodeInfo> seen, int depth) {
        if (n == null || seen.size() >= MAX_NODES || depth > 18) return;
        seen.add(n);
        CharSequence text = n.getText();
        CharSequence desc = n.getContentDescription();
        String cls = n.getClassName() == null ? "" : n.getClassName().toString();
        String label = text != null ? text.toString().trim() : "";
        if (label.isEmpty() && desc != null) label = desc.toString().trim();
        Rect r = new Rect();
        n.getBoundsInScreen(r);
        boolean click = n.isClickable();
        boolean edit = n.isEditable();
        if (!label.isEmpty() || click || edit) {
            sb.append(seen.size()).append(". [")
              .append(click ? "button" : edit ? "input" : "text")
              .append("] ").append(label.replace('\n', ' '));
            if (click) sb.append(" (tap)");
            if (edit) sb.append(" (input)");
            sb.append(" @").append(r.centerX()).append(",").append(r.centerY());
            sb.append('\n');
        }
        for (int i = 0; i < n.getChildCount() && seen.size() < MAX_NODES; i++) {
            walk(n.getChild(i), sb, seen, depth + 1);
        }
    }

    private AccessibilityNodeInfo findNode(String label) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null || label == null || label.isEmpty()) return null;
        String want = label.toLowerCase(Locale.ROOT).trim();
        List<AccessibilityNodeInfo> out = new ArrayList<>();
        collect(root, out, seenSet(), 0);
        AccessibilityNodeInfo fallback = null;
        for (AccessibilityNodeInfo n : out) {
            String t = n.getText() == null ? "" : n.getText().toString().toLowerCase(Locale.ROOT);
            String d = n.getContentDescription() == null ? "" : n.getContentDescription().toString().toLowerCase(Locale.ROOT);
            if (t.equals(want) || d.equals(want)) return n;
            if (fallback == null && (t.contains(want) || d.contains(want)) && n.isClickable()) fallback = n;
        }
        return fallback;
    }

    private void collect(AccessibilityNodeInfo n, List<AccessibilityNodeInfo> out, Set<AccessibilityNodeInfo> seen, int depth) {
        if (n == null || seen.size() >= MAX_NODES * 2 || depth > 18) return;
        seen.add(n);
        out.add(n);
        for (int i = 0; i < n.getChildCount(); i++) collect(n.getChild(i), out, seen, depth + 1);
    }

    private Set<AccessibilityNodeInfo> seenSet() {
        return Collections.newSetFromMap(new java.util.IdentityHashMap<>());
    }

    private boolean tapCenter(AccessibilityNodeInfo n) {
        if (n == null) return false;
        if (n.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return true;
        Rect r = new Rect();
        n.getBoundsInScreen(r);
        if (r.isEmpty()) return false;
        return gestureTap(r.centerX(), r.centerY());
    }

    private boolean gestureTap(int x, int y) {
        try {
            android.accessibilityservice.GestureDescription.Builder b = new android.accessibilityservice.GestureDescription.Builder();
            android.graphics.Path path = new android.graphics.Path();
            path.moveTo(x, y);
            b.addStroke(new android.accessibilityservice.GestureDescription.StrokeDescription(path, 0, 80));
            return dispatchGesture(b.build(), null, null);
        } catch (Exception e) {
            return false;
        }
    }

    private boolean blocked(String pkg) {
        if (pkg == null) return false;
        pkg = pkg.toLowerCase(Locale.ROOT);
        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        String extra = sp.getString("block", "");
        for (String b : DEFAULT_BLOCK) if (pkg.contains(b)) return true;
        for (String b : extra.split("[,\\s]+")) {
            if (b.length() > 3 && pkg.contains(b)) return true;
        }
        return false;
    }

    private boolean openApp(String name) {
        PackageManager pm = getPackageManager();
        name = name.toLowerCase(Locale.ROOT).trim();
        Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> list = pm.queryIntentActivities(main, 0);
        for (ResolveInfo ri : list) {
            String label = ri.loadLabel(pm).toString().toLowerCase(Locale.ROOT);
            String pkg = ri.activityInfo.packageName;
            if (blocked(pkg)) continue;
            if (label.contains(name) || name.contains(label) || pkg.contains(name.replace(' ', '.'))) {
                Intent i = pm.getLaunchIntentForPackage(pkg);
                if (i != null) {
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                    return true;
                }
            }
        }
        return false;
    }

    private boolean typeInto(String text) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return false;
        List<AccessibilityNodeInfo> out = new ArrayList<>();
        collect(root, out, seenSet(), 0);
        for (AccessibilityNodeInfo n : out) {
            if (n.isEditable() && n.isFocusable()) {
                Bundle args = new Bundle();
                args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text);
                if (n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) return true;
            }
        }
        return false;
    }

    // ---------- planner ----------
    private String plan(String goal, String screen) throws Exception {
        if (apiKey.isEmpty()) {
            return "{\"action\":\"answer\",\"text\":\"No model key. Ask a parent to add one in Learn with AI.\"}";
        }
        String sys = "You are Pip, a kid-safe phone agent for an 11-year-old (ADHD). "
                + "Return ONLY compact JSON, no markdown:\n"
                + "{\"action\":\"tap\"|\"open\"|\"type\"|\"answer\"|\"back\"|\"home\"|\"stop\","
                + "\"label\":\"visible text to tap\",\"app\":\"app name\",\"text\":\"spoken answer or text to type\"}\n"
                + "Prefer \"answer\" if unsure. Never open blocked apps (youtube, settings, messages, store, wallet, camera, social). "
                + "One small step. Encourage, never shame. Language: match the kid.";
        String body = new JSONObject()
                .put("model", model)
                .put("stream", false)
                .put("messages", new JSONArray()
                        .put(new JSONObject().put("role", "system").put("content", sys))
                        .put(new JSONObject().put("role", "user")
                                .put("content", "GOAL: " + goal + "\n\nSCREEN:\n" + screen)))
                .toString();
        String url = baseUrl.replaceAll("/+$", "") + "/chat/completions";
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(8000);
        c.setReadTimeout(25000);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Authorization", "Bearer " + apiKey);
        c.setDoOutput(true);
        try (OutputStream os = c.getOutputStream()) {
            os.write(body.getBytes(StandardCharsets.UTF_8));
        }
        int code = c.getResponseCode();
        InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
        StringBuilder sb = new StringBuilder();
        try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
        }
        if (code >= 400) throw new Exception("HTTP " + code + " " + sb.substring(0, Math.min(160, sb.length())));
        JSONObject j = new JSONObject(sb.toString());
        JSONArray ch = j.optJSONArray("choices");
        String content = ch != null && ch.length() > 0
                ? ch.getJSONObject(0).optJSONObject("message").optString("content", "")
                : "";
        content = content.trim();
        if (content.startsWith("```")) {
            content = content.replaceFirst("^```(json)?", "").replaceFirst("```$", "").trim();
        }
        return content;
    }

    private void applyReply(String raw, String goal) {
        String json = raw;
        Matcher m = Pattern.compile("\\{[\\s\\S]*\\}").matcher(raw);
        if (m.find()) json = m.group();
        String action = "answer", label = "", app = "", text = raw;
        try {
            JSONObject j = new JSONObject(json);
            action = j.optString("action", "answer");
            label = j.optString("label", "");
            app = j.optString("app", "");
            text = j.optString("text", raw);
        } catch (Exception ignored) {}
        final String fAction = action;
        final String fLabel = label;
        final String fApp = app;
        final String fText = text;
        String pkg = currentPackage();
        appendLog("Pip: " + fAction + " " + (fText.isEmpty() ? fLabel : fText));
        writeActivity("pip", pkg, fAction, (fText.isEmpty() ? fLabel : fText));
        switch (fAction) {
            case "tap":
                main.post(() -> {
                    AccessibilityNodeInfo n = findNode(fLabel);
                    boolean ok = tapCenter(n);
                    setStatus(ok ? "Tapped " + fLabel : "Couldn't find " + fLabel);
                    setFace(ok ? "pip_done.webp" : "pip_error.webp");
                });
                break;
            case "open":
                main.post(() -> {
                    if (blocked(fApp) || blocked(pkg)) {
                        setStatus("Blocked: " + fApp);
                        setFace("pip_error.webp");
                        appendLog("Pip: blocked " + fApp);
                        return;
                    }
                    boolean ok = openApp(fApp);
                    setStatus(ok ? "Opened " + fApp : "App not found: " + fApp);
                    setFace(ok ? "pip_done.webp" : "pip_error.webp");
                });
                break;
            case "type":
                main.post(() -> {
                    boolean ok = typeInto(fText);
                    setStatus(ok ? "Typed" : "No input field");
                    setFace(ok ? "pip_done.webp" : "pip_error.webp");
                });
                break;
            case "back":
                main.post(() -> { performGlobalAction(GLOBAL_ACTION_BACK); setStatus("Back"); });
                break;
            case "home":
                main.post(() -> { performGlobalAction(GLOBAL_ACTION_HOME); setStatus("Home"); });
                break;
            case "stop":
                main.post(this::hidePanel);
                break;
            case "answer":
            default:
                main.post(() -> { setStatus("Pip"); setFace("pip_done.webp"); });
        }
    }

    public static void setBlockExtra(android.content.Context c, String extra) {
        c.getSharedPreferences(PREFS, android.content.Context.MODE_PRIVATE)
                .edit().putString("block", extra == null ? "" : extra).apply();
    }
}
