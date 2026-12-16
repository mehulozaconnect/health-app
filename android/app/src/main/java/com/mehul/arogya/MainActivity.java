package com.mehul.arogya;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.Locale;

/** Arogya: the app is one offline web page in a WebView, plus a bridge for Samsung Health, files, reminders, voice and HTTP. */
public class MainActivity extends Activity {
    private static final int REQ_SAVE = 11, REQ_OPEN = 12, REQ_CHOOSER = 13, REQ_NOTIFY = 14, REQ_HC = 15, REQ_BKP = 16, REQ_TRACK = 17, REQ_CAM = 18, REQ_STEPS = 19;
    private Ppg ppg;
    private static final int BG = 0xFFEEF2EF;
    private WebView web;
    private String pendingSave = null;
    private ValueCallback<Uri[]> chooserCb = null;
    private Uri camUri = null;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private SamsungHealth sh;
    private TextToSpeech tts;
    private boolean ttsReady = false, loaded = false;
    private android.media.MediaPlayer clipMp;
    static volatile MainActivity live;

    /** the guided session finished or was stopped: let the page log it */
    static void sessionEnded() { MainActivity a = live; if (a != null && a.loaded) a.js("window.onSessionEnd && window.onSessionEnd()"); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Window w = getWindow();
        w.setStatusBarColor(BG);
        w.setNavigationBarColor(0xFFFFFFFF);
        w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        sh = new SamsungHealth(this);

        Backup.schedule(this);
        web = new WebView(this);
        web.setBackgroundColor(BG);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("file".equals(u.getScheme())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) { loaded = true; }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooserCb != null) chooserCb.onReceiveValue(null);
                chooserCb = cb;
                camUri = null;
                try {
                    String[] acc = p.getAcceptTypes();
                    boolean imageOnly = acc != null && acc.length > 0 && acc[0].startsWith("image");
                    if (p.isCaptureEnabled() && imageOnly) {
                        startActivityForResult(cameraIntent(), REQ_CHOOSER);
                    } else {
                        Intent pick = p.createIntent();
                        if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                        Intent ch = Intent.createChooser(pick, "Choose");
                        if (imageOnly) ch.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cameraIntent()});
                        startActivityForResult(ch, REQ_CHOOSER);
                    }
                } catch (Exception e) { chooserCb = null; return false; }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        String route = getIntent() != null ? getIntent().getStringExtra("route") : null;
        web.loadUrl("file:///android_asset/www/index.html" + (route != null ? "#" + route : ""));
        tts = new TextToSpeech(this, st -> {
            if (st == TextToSpeech.SUCCESS) { tts.setLanguage(new Locale("en", "IN")); tts.setSpeechRate(0.92f); ttsReady = true; }
        });
        WaterReceiver.schedule(this);
        live = this;
    }

    private Intent cameraIntent() throws Exception {
        File dir = new File(getCacheDir(), "cam");
        dir.mkdirs();
        File f = new File(dir, "shot-" + System.currentTimeMillis() + ".jpg");
        camUri = FileProvider.getUriForFile(this, "com.mehul.arogya.files", f);
        Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
        i.putExtra(MediaStore.EXTRA_OUTPUT, camUri);
        i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return i;
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String route = i.getStringExtra("route");
        if (route != null) js("location.hash='" + route.replace("'", "") + "'");
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (loaded) js("window.onResume && window.onResume()");
        if (PhoneSteps.on(this)) { final Context ctx = getApplicationContext(); PhoneSteps.sample(ctx, () -> js("window.onPhoneSteps && window.onPhoneSteps(" + JSONObject.quote(PhoneSteps.json(ctx)) + ")")); PhoneSteps.schedule(ctx); }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (ppg != null) { ppg.stop(); ppg = null; js("window.onPpgStop && window.onPpgStop()"); }
    }

    private void startPpg() {
        if (ppg != null) ppg.stop();
        ppg = new Ppg(this, new Ppg.Sink() {
            public void batch(String j) { js("window.onPpg && window.onPpg(" + j + ")"); }
            public void fail(String why) { js("window.onPpgFail && window.onPpgFail('" + why + "')"); }
        });
        ppg.start();
    }

    @Override
    protected void onStop() {
        super.onStop();
        final Context ctx = getApplicationContext();
        new Thread(() -> Backup.run(ctx, false)).start();
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        if (clipMp != null) try { clipMp.release(); } catch (Exception ignored) { }
        if (live == this) live = null;
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.arogyaBack ? window.arogyaBack() : 'false')", r -> {
            if (r == null || !r.contains("true")) finish();
        });
    }

    private void startTrack() {
        try {
            Intent i = new Intent(this, TrackService.class).setAction("start");
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
            js("window.onTrackStarted && window.onTrackStarted(true)");
        } catch (Exception e) { js("window.onTrackStarted && window.onTrackStarted(false)"); }
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        super.onRequestPermissionsResult(req, perms, res);
        if (req == REQ_TRACK && TrackService.pending != null) startTrack();
        boolean ok = res.length > 0 && res[0] == android.content.pm.PackageManager.PERMISSION_GRANTED;
        if (req == REQ_CAM) { if (ok) startPpg(); else js("window.onPpgFail && window.onPpgFail('permission')"); }
        if (req == REQ_STEPS) stepsOn(ok);
    }

    private void stepsOn(boolean ok) {
        PhoneSteps.prefs(this).edit().putBoolean("on", ok).apply();
        final Context ctx = getApplicationContext();
        if (ok) PhoneSteps.sample(ctx, () -> { PhoneSteps.schedule(ctx); js("window.onPhoneSteps && window.onPhoneSteps(" + JSONObject.quote(PhoneSteps.json(ctx)) + ")"); });
        else js("window.onPhoneSteps && window.onPhoneSteps(" + JSONObject.quote(PhoneSteps.json(ctx)) + ")");
    }

    private void js(final String code) { ui.post(() -> web.evaluateJavascript(code, null)); }

    private File stateFile() { return new File(getFilesDir(), "arogya-state.json"); }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_HC) { js("window.onHCPerm && window.onHCPerm()"); return; }
        if (req == REQ_BKP) {
            if (res == RESULT_OK && data != null && data.getData() != null) {
                Uri u = data.getData();
                try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (Exception ignored) { }
                String nm = "arogya-backup.json";
                try (android.database.Cursor cu = getContentResolver().query(u, null, null, null, null)) { if (cu != null && cu.moveToFirst()) { int ix = cu.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME); if (ix >= 0) nm = cu.getString(ix); } } catch (Exception ignored) { }
                Backup.prefs(this).edit().putString("uri", u.toString()).putString("name", nm).apply();
                final String fnm = nm;
                new Thread(() -> { String r = Backup.run(this, true); js("window.onBackup && window.onBackup(" + JSONObject.quote(r) + ")"); }).start();
            }
            return;
        }
        if (req == REQ_CHOOSER) {
            Uri[] out = null;
            if (res == RESULT_OK) {
                if (data != null && data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    out = new Uri[n];
                    for (int i = 0; i < n; i++) out[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data != null && data.getData() != null) out = new Uri[]{data.getData()};
                else if (camUri != null) out = new Uri[]{camUri};
            }
            if (chooserCb != null) chooserCb.onReceiveValue(out);
            chooserCb = null;
            return;
        }
        if (res != RESULT_OK || data == null || data.getData() == null) { pendingSave = null; return; }
        Uri uri = data.getData();
        if (req == REQ_SAVE && pendingSave != null) {
            try (OutputStream o = getContentResolver().openOutputStream(uri, "wt")) {
                o.write(pendingSave.getBytes(StandardCharsets.UTF_8));
                Toast.makeText(this, "Backup saved", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Could not save: " + e.getMessage(), Toast.LENGTH_LONG).show();
            }
            pendingSave = null;
        } else if (req == REQ_OPEN) {
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                js("window.onFileOpened(" + JSONObject.quote(readAll(in)) + ")");
            } catch (Exception e) {
                Toast.makeText(this, "Could not open: " + e.getMessage(), Toast.LENGTH_LONG).show();
            }
        }
    }

    private static String readAll(InputStream in) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        return new String(bo.toByteArray(), StandardCharsets.UTF_8);
    }

    private class Bridge {
        @JavascriptInterface
        public String version() { return String.valueOf(BuildConfig.VERSION_CODE); }

        @JavascriptInterface
        public String loadState() {
            File f = stateFile();
            if (!f.exists()) return null;
            try (InputStream in = new java.io.FileInputStream(f)) { return readAll(in); } catch (Exception e) { return null; }
        }

        @JavascriptInterface
        public void saveState(String json) {
            try {
                File tmp = new File(getFilesDir(), "arogya-state.tmp");
                try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(json.getBytes(StandardCharsets.UTF_8)); o.getFD().sync(); }
                if (!tmp.renameTo(stateFile())) { stateFile().delete(); tmp.renameTo(stateFile()); }
            } catch (Exception e) { }
        }

        @JavascriptInterface
        public void saveFile(String name, String mime, String text) {
            ui.post(() -> {
                pendingSave = text;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, REQ_SAVE); } catch (Exception e) { pendingSave = null; }
            });
        }

        @JavascriptInterface
        public void openFile() {
            ui.post(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try { startActivityForResult(i, REQ_OPEN); } catch (Exception e) { }
            });
        }

        /* ---------- without the watch: phone steps, finger check, phone sleep ---------- */
        @JavascriptInterface
        public void phoneStepsOn(boolean on) {
            if (!on) { PhoneSteps.prefs(MainActivity.this).edit().putBoolean("on", false).apply(); PhoneSteps.schedule(MainActivity.this); return; }
            if (Build.VERSION.SDK_INT >= 29 && checkSelfPermission(android.Manifest.permission.ACTIVITY_RECOGNITION) != android.content.pm.PackageManager.PERMISSION_GRANTED)
                ui.post(() -> requestPermissions(new String[]{android.Manifest.permission.ACTIVITY_RECOGNITION}, REQ_STEPS));
            else ui.post(() -> stepsOn(true));
        }
        @JavascriptInterface
        public String phoneSteps() { return PhoneSteps.json(MainActivity.this); }
        @JavascriptInterface
        public void phoneStepsNow() { final Context ctx = getApplicationContext(); PhoneSteps.sample(ctx, () -> js("window.onPhoneSteps && window.onPhoneSteps(" + JSONObject.quote(PhoneSteps.json(ctx)) + ")")); }
        @JavascriptInterface
        public void sitNudge(boolean on) { PhoneSteps.prefs(MainActivity.this).edit().putBoolean("nudge", on).apply(); }
        @JavascriptInterface
        public void ppgStart() {
            ui.post(() -> {
                if (checkSelfPermission(android.Manifest.permission.CAMERA) != android.content.pm.PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{android.Manifest.permission.CAMERA}, REQ_CAM);
                else startPpg();
            });
        }
        @JavascriptInterface
        public void ppgStop() { ui.post(() -> { if (ppg != null) { ppg.stop(); ppg = null; } }); }
        @JavascriptInterface
        public boolean usageAllowed() { return PhoneSleep.allowed(MainActivity.this); }
        @JavascriptInterface
        public void usageAsk() { ui.post(() -> { try { startActivity(new Intent(android.provider.Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:" + getPackageName()))); } catch (Exception e) { try { startActivity(new Intent(android.provider.Settings.ACTION_USAGE_ACCESS_SETTINGS)); } catch (Exception ignored) { } } }); }
        @JavascriptInterface
        public String screenOn(int days) { return PhoneSleep.screenOn(MainActivity.this, Math.max(1, Math.min(10, days))); }

        /* ---------- Samsung Health ---------- */
        @JavascriptInterface
        public void healthConnect() {
            ui.post(() -> sh.connect(ok -> {
                js("window.onHealthPerm && window.onHealthPerm(" + ok + ")");
            }));
        }

        @JavascriptInterface
        public void healthRead(final int days) {
            new Thread(() -> {
                String j = sh.read(Math.max(1, Math.min(31, days)));
                js("window.onHealth(" + JSONObject.quote(j) + ")");
            }).start();
        }

        /** open another app (Samsung Health makes the watch send its latest readings) */
        @JavascriptInterface
        public boolean openApp(String pkg) {
            Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
            if (i == null) return false;
            ui.post(() -> startActivity(i));
            return true;
        }

        @JavascriptInterface
        public void openStore(String pkg) {
            ui.post(() -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pkg))); }
                catch (ActivityNotFoundException e) { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + pkg))); }
            });
        }

        /* ---------- water reminders ---------- */
        @JavascriptInterface
        public void setWater(String json) {
            WaterReceiver.prefs(MainActivity.this).edit().putString("cfg", json).apply();
            WaterReceiver.schedule(MainActivity.this);
        }

        @JavascriptInterface
        public String takeWaterAdds() {
            String a = WaterReceiver.prefs(MainActivity.this).getString("adds", "[]");
            WaterReceiver.prefs(MainActivity.this).edit().putString("adds", "[]").apply();
            return a;
        }

        @JavascriptInterface
        public void setMeds(String json) {
            MedReceiver.prefs(MainActivity.this).edit().putString("cfg", json).apply();
            MedReceiver.schedule(MainActivity.this);
        }

        /** what the pop-up reminder card needs: draw over other apps, full-screen on lock screen, notifications */
        @JavascriptInterface
        public String medPerms() {
            try {
                android.app.NotificationManager nm = getSystemService(android.app.NotificationManager.class);
                return new JSONObject().put("overlay", android.provider.Settings.canDrawOverlays(MainActivity.this))
                        .put("fullscreen", Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent())
                        .put("notify", Build.VERSION.SDK_INT < 33 || checkSelfPermission("android.permission.POST_NOTIFICATIONS") == android.content.pm.PackageManager.PERMISSION_GRANTED).toString();
            } catch (Exception e) { return "{}"; }
        }

        @JavascriptInterface
        public void openOverlaySettings() {
            ui.post(() -> { try { startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) { } });
        }

        @JavascriptInterface
        public void openFullScreenSettings() {
            ui.post(() -> { try { startActivity(new Intent(Build.VERSION.SDK_INT >= 34 ? "android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT" : android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS, Uri.parse("package:" + getPackageName())).putExtra("android.provider.extra.APP_PACKAGE", getPackageName())); } catch (Exception ignored) { } });
        }

        /** status and navigation bar follow the theme */
        @JavascriptInterface
        public void setBars(final String color, final boolean dark) {
            ui.post(() -> {
                try {
                    int c = android.graphics.Color.parseColor(color);
                    getWindow().setStatusBarColor(c); getWindow().setNavigationBarColor(c);
                    android.view.View d = getWindow().getDecorView(); int f = d.getSystemUiVisibility();
                    if (dark) f &= ~(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
                    else f |= android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    d.setSystemUiVisibility(f);
                    web.setBackgroundColor(c);
                } catch (Exception ignored) { }
            });
        }

        /* ---------- Health Connect (Omron and others) ---------- */
        @JavascriptInterface
        public String hcStatus() { try { return HealthConnect.sdk(MainActivity.this); } catch (Throwable e) { return "error"; } }

        @JavascriptInterface
        public void hcConnect() {
            ui.post(() -> {
                try {
                    String st = HealthConnect.sdk(MainActivity.this);
                    if ("ok".equals(st)) startActivityForResult(HealthConnect.permissionIntent(MainActivity.this), REQ_HC);
                    else startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.apps.healthdata")));
                } catch (Throwable e) {
                    try { startActivity(new Intent("android.health.connect.action.HEALTH_HOME_SETTINGS")); } catch (Throwable ignored) { }
                }
            });
        }

        @JavascriptInterface
        public void hcRead(final int days) {
            new Thread(() -> { String j = HealthConnect.readAll(MainActivity.this, days); js("window.onHC && window.onHC(" + JSONObject.quote(j) + ")"); }).start();
        }

        @JavascriptInterface
        public void hcOpen() {
            ui.post(() -> { try { startActivity(new Intent("android.health.connect.action.HEALTH_HOME_SETTINGS")); } catch (Throwable e) { try { startActivity(getPackageManager().getLaunchIntentForPackage("com.google.android.apps.healthdata")); } catch (Throwable ignored) { } } });
        }

        /* ---------- automatic backup ---------- */
        @JavascriptInterface
        public void backupPick() {
            ui.post(() -> {
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, "arogya-backup.json");
                i.addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                try { startActivityForResult(i, REQ_BKP); } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface
        public String backupStatus() { return Backup.status(MainActivity.this); }

        @JavascriptInterface
        public void backupNow() { new Thread(() -> { String r = Backup.run(MainActivity.this, true); js("window.onBackup && window.onBackup(" + JSONObject.quote(r) + ")"); }).start(); }

        @JavascriptInterface
        public String backupLocal(String name) { return Backup.readLocal(MainActivity.this, name); }

        /* ---------- reminders: what the phone allows ---------- */
        @JavascriptInterface
        public String remindStatus() {
            try {
                android.os.PowerManager pm = getSystemService(android.os.PowerManager.class);
                android.app.AlarmManager am = getSystemService(android.app.AlarmManager.class);
                android.app.NotificationManager nm = getSystemService(android.app.NotificationManager.class);
                return new JSONObject().put("battery", pm.isIgnoringBatteryOptimizations(getPackageName()))
                        .put("exact", Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms())
                        .put("notify", nm.areNotificationsEnabled()).toString();
            } catch (Exception e) { return "{}"; }
        }

        @JavascriptInterface
        public void askBattery() {
            ui.post(() -> {
                try { startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); }
                catch (Exception e) { try { startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) { } }
            });
        }

        @JavascriptInterface
        public void openNotifySettings() {
            ui.post(() -> { try { startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName())); } catch (Exception ignored) { } });
        }

        @JavascriptInterface
        public void shareText(final String subject, final String text) {
            ui.post(() -> { try { startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, subject).putExtra(Intent.EXTRA_TEXT, text), "Share")); } catch (Exception ignored) { } });
        }

        @JavascriptInterface
        public void openExactSettings() {
            ui.post(() -> { try { startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) { } });
        }

        @JavascriptInterface
        public void testWater() { WaterReceiver.check(MainActivity.this, true); }

        /* ---------- feel: vibration and a short sound ---------- */
        @JavascriptInterface
        public void vibrate(String pattern) {
            try {
                String[] p = pattern.split(","); long[] w = new long[p.length + 1]; w[0] = 0;
                for (int i = 0; i < p.length; i++) w[i + 1] = Long.parseLong(p[i].trim());
                android.os.Vibrator v = (android.os.Vibrator) getSystemService(VIBRATOR_SERVICE);
                if (v != null) v.vibrate(android.os.VibrationEffect.createWaveform(w, -1));
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void testMed() { MedReceiver.notify(MainActivity.this, "test|now", java.time.LocalDate.now().toString()); }

        @JavascriptInterface
        public String takeMedAdds() {
            String a = MedReceiver.prefs(MainActivity.this).getString("adds", "[]");
            MedReceiver.prefs(MainActivity.this).edit().putString("adds", "[]").apply();
            return a;
        }

        @JavascriptInterface
        public void askNotify() {
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED)
                ui.post(() -> requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIFY));
        }

        /* ---------- voice + screen ---------- */
        @JavascriptInterface
        public void speak(String text) {
            if (ttsReady) tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "arogya");
        }

        @JavascriptInterface
        public void stopSpeak() { if (ttsReady) tts.stop(); }

        /* ---------- guided sessions (play on with the screen locked) ---------- */
        @JavascriptInterface
        public boolean sessionStart(String json) {
            try {
                SessionService.pending = json;
                Intent i = new Intent(MainActivity.this, SessionService.class).setAction("start");
                if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
                return true;
            } catch (Exception e) { return false; }
        }

        /* ---------- live tracker: walk, run, cycle, sports (steps, distance, time) ---------- */
        @JavascriptInterface
        public void trackStart(final String json, final boolean gps) {
            ui.post(() -> {
                TrackService.pending = json;
                java.util.ArrayList<String> need = new java.util.ArrayList<>();
                if (checkSelfPermission(android.Manifest.permission.ACTIVITY_RECOGNITION) != android.content.pm.PackageManager.PERMISSION_GRANTED) need.add(android.Manifest.permission.ACTIVITY_RECOGNITION);
                if (gps && checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) != android.content.pm.PackageManager.PERMISSION_GRANTED) { need.add(android.Manifest.permission.ACCESS_FINE_LOCATION); need.add(android.Manifest.permission.ACCESS_COARSE_LOCATION); }
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) need.add("android.permission.POST_NOTIFICATIONS");
                if (need.isEmpty()) startTrack();
                else requestPermissions(need.toArray(new String[0]), REQ_TRACK);
            });
        }

        @JavascriptInterface
        public void trackCtl(final String a) { ui.post(() -> { TrackService t = TrackService.inst; if (t != null) t.control(a); }); }

        @JavascriptInterface
        public String trackState() { return TrackService.state(); }

        @JavascriptInterface
        public String trackTake() { return TrackService.takeResults(MainActivity.this); }

        @JavascriptInterface
        public void sessionCtl(final String a) { ui.post(() -> { SessionService s = SessionService.inst; if (s != null) s.control(a); }); }

        @JavascriptInterface
        public String sessionState() { return SessionService.state(); }

        @JavascriptInterface
        public String sessionTake() { return SessionService.takeResults(MainActivity.this); }

        @JavascriptInterface
        public boolean clipSave(String key, String b64, int rate) { return SessionService.saveClip(MainActivity.this, key, b64, rate > 0 ? rate : 24000); }

        @JavascriptInterface
        public String clipList() { return SessionService.clipList(MainActivity.this); }

        @JavascriptInterface
        public void clipClear() { SessionService.clipClear(MainActivity.this); }

        @JavascriptInterface
        public boolean clipPlay(final String key) {
            final File f = SessionService.clip(MainActivity.this, key);
            if (f == null) return false;
            ui.post(() -> {
                try {
                    if (clipMp != null) { clipMp.release(); clipMp = null; }
                    clipMp = new android.media.MediaPlayer(); clipMp.setDataSource(f.getPath()); clipMp.prepare(); clipMp.start();
                } catch (Exception ignored) { }
            });
            return true;
        }

        /** the phone's own voices for English, best first */
        @JavascriptInterface
        public String ttsVoices() {
            JSONArray a = new JSONArray();
            try {
                if (ttsReady) for (android.speech.tts.Voice v : tts.getVoices()) {
                    Locale l = v.getLocale();
                    if (!"en".equals(l.getLanguage()) || v.getFeatures().contains("notInstalled")) continue;
                    a.put(new JSONObject().put("name", v.getName()).put("loc", l.getCountry()).put("q", v.getQuality()).put("net", v.isNetworkConnectionRequired()));
                }
            } catch (Exception ignored) { }
            return a.toString();
        }

        @JavascriptInterface
        public String voicePref() { try { return new JSONObject().put("voice", SessionService.prefs(MainActivity.this).getString("voice", "")).put("rate", (double) SessionService.prefs(MainActivity.this).getFloat("rate", 0.9f)).toString(); } catch (Exception e) { return "{}"; } }

        /** choose a phone voice (empty = default) and hear it */
        @JavascriptInterface
        public void ttsUse(String name, float rate, String sample) {
            SessionService.prefs(MainActivity.this).edit().putString("voice", name == null ? "" : name).putFloat("rate", rate > 0 ? rate : 0.9f).apply();
            if (!ttsReady) return;
            try {
                tts.setSpeechRate(rate > 0 ? rate : 0.9f);
                boolean set = false;
                if (name != null && !name.isEmpty()) for (android.speech.tts.Voice v : tts.getVoices()) if (v.getName().equals(name)) { tts.setVoice(v); set = true; break; }
                if (!set) tts.setLanguage(new Locale("en", "IN"));
                if (sample != null && !sample.isEmpty()) tts.speak(sample, TextToSpeech.QUEUE_FLUSH, null, "preview");
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void keepAwake(final boolean on) {
            ui.post(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        /* ---------- HTTP (Gemini) ---------- */
        @JavascriptInterface
        public void http(final String id, final String method, final String url, final String headersJson, final String body) {
            new Thread(() -> {
                int status;
                String text;
                HttpURLConnection c = null;
                try {
                    c = (HttpURLConnection) new URL(url).openConnection();
                    c.setRequestMethod(method);
                    c.setConnectTimeout(20000);
                    c.setReadTimeout(180000);
                    JSONObject h = new JSONObject(headersJson == null || headersJson.isEmpty() ? "{}" : headersJson);
                    Iterator<String> it = h.keys();
                    while (it.hasNext()) { String k = it.next(); c.setRequestProperty(k, h.getString(k)); }
                    if (body != null && !body.isEmpty() && !"GET".equals(method)) {
                        c.setDoOutput(true);
                        try (OutputStream o = c.getOutputStream()) { o.write(body.getBytes(StandardCharsets.UTF_8)); }
                    }
                    status = c.getResponseCode();
                    InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
                    text = in == null ? "" : readAll(in);
                } catch (Exception e) {
                    status = 0;
                    text = e.getClass().getSimpleName() + ": " + e.getMessage();
                } finally {
                    if (c != null) c.disconnect();
                }
                js("window.__httpCb(" + JSONObject.quote(id) + "," + status + "," + JSONObject.quote(text) + ")");
            }).start();
        }
    }
}
