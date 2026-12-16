package com.mehul.arogya;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.DayOfWeek;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;

/** Counts steps with the phone's own step sensor, so steps are known on days without the watch.
 *  The sensor gives a running total since the phone started; every ~15 minutes we read it and add the
 *  difference to the hour it happened in. Also nudges after an hour of sitting (weekday office hours). */
public class PhoneSteps extends BroadcastReceiver {
    static final String RUN = "com.mehul.arogya.STEPS";
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("phonesteps", Context.MODE_PRIVATE); }
    static boolean on(Context c) { return prefs(c).getBoolean("on", false); }

    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 60, new Intent(c, PhoneSteps.class).setAction(RUN), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        if (!on(c)) return;
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 15 * 60000L, pi);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (!on(c)) return;
        final PendingResult pr = goAsync();
        sample(c, () -> { try { nudge(c); schedule(c); } finally { pr.finish(); } });
    }

    /** read the sensor once, store the difference, then run done (on a background thread) */
    static void sample(Context c, Runnable done) {
        SensorManager sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        Sensor s = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        if (s == null) { if (done != null) done.run(); return; }
        HandlerThread ht = new HandlerThread("steps"); ht.start();
        Handler h = new Handler(ht.getLooper());
        final boolean[] got = {false};
        SensorEventListener l = new SensorEventListener() {
            @Override public void onSensorChanged(SensorEvent e) {
                if (got[0]) return; got[0] = true; sm.unregisterListener(this);
                try { record(c, (long) e.values[0], System.currentTimeMillis()); } catch (Exception ignored) { }
                if (done != null) done.run(); ht.quitSafely();
            }
            @Override public void onAccuracyChanged(Sensor x, int a) { }
        };
        sm.registerListener(l, s, SensorManager.SENSOR_DELAY_NORMAL, h);
        h.postDelayed(() -> { if (!got[0]) { got[0] = true; sm.unregisterListener(l); if (done != null) done.run(); ht.quitSafely(); } }, 6000);
    }

    static synchronized void record(Context c, long total, long now) throws Exception {
        SharedPreferences p = prefs(c);
        long last = p.getLong("last", -1), lastT = p.getLong("lastT", 0);
        JSONObject hours = new JSONObject(p.getString("hours", "{}"));
        if (last >= 0 && lastT > 0 && now > lastT) {
            long d = total >= last ? total - last : total; // phone restarted: the counter began again from 0
            if (d > 0 && d < 60000) {
                long gap = now - lastT;
                if (gap > 8 * 3600000L) add(hours, now, d); // long gap: put it all in the current hour
                else { // spread over the hours the gap covers
                    long t = lastT; double per = (double) d / gap;
                    while (t < now) { long hEnd = Math.min(now, (t / 3600000L + 1) * 3600000L); add(hours, t, Math.round((hEnd - t) * per)); t = hEnd; }
                }
            }
        }
        // keep 70 days
        LocalDate cut = LocalDate.now().minusDays(70);
        List<String> old = new ArrayList<>(); Iterator<String> it = hours.keys();
        while (it.hasNext()) { String k = it.next(); if (k.compareTo(cut.toString()) < 0) old.add(k); }
        for (String k : old) hours.remove(k);
        // recent samples for the sitting nudge (last 3 hours)
        JSONArray rec = new JSONArray(p.getString("recent", "[]")), keep = new JSONArray();
        for (int i = 0; i < rec.length(); i++) if (now - rec.getJSONArray(i).getLong(0) < 3 * 3600000L) keep.put(rec.getJSONArray(i));
        keep.put(new JSONArray().put(now).put(total));
        p.edit().putLong("last", total).putLong("lastT", now).putString("hours", hours.toString()).putString("recent", keep.toString()).apply();
    }

    private static void add(JSONObject hours, long t, long n) throws Exception {
        if (n <= 0) return;
        LocalDateTime d = LocalDateTime.ofInstant(Instant.ofEpochMilli(t), ZoneId.systemDefault());
        String k = d.toLocalDate().toString();
        JSONArray a = hours.optJSONArray(k);
        if (a == null) { a = new JSONArray(); for (int i = 0; i < 24; i++) a.put(0); hours.put(k, a); }
        a.put(d.getHour(), a.getLong(d.getHour()) + n);
    }

    static String json(Context c) {
        SharedPreferences p = prefs(c);
        try { return new JSONObject().put("on", on(c)).put("hours", new JSONObject(p.getString("hours", "{}"))).put("lastT", p.getLong("lastT", 0)).put("sensor", hasSensor(c)).put("nudge", p.getBoolean("nudge", true)).toString(); }
        catch (Exception e) { return "{}"; }
    }
    static boolean hasSensor(Context c) { SensorManager sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE); return sm != null && sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null; }

    /** weekday 10 am – 7 pm: under 120 steps in the last hour → one gentle nudge, at most every 90 minutes */
    static void nudge(Context c) {
        try {
            SharedPreferences p = prefs(c);
            if (!p.getBoolean("nudge", true)) return;
            LocalDateTime n = LocalDateTime.now();
            if (n.getDayOfWeek() == DayOfWeek.SATURDAY || n.getDayOfWeek() == DayOfWeek.SUNDAY || n.getHour() < 10 || n.getHour() >= 19) return;
            long now = System.currentTimeMillis();
            if (now - p.getLong("nudgedAt", 0) < 90 * 60000L) return;
            JSONArray rec = new JSONArray(p.getString("recent", "[]"));
            long first = -1, firstT = 0, lastV = -1, lastT = 0;
            for (int i = 0; i < rec.length(); i++) {
                JSONArray x = rec.getJSONArray(i);
                if (now - x.getLong(0) <= 65 * 60000L && first < 0) { first = x.getLong(1); firstT = x.getLong(0); }
                lastV = x.getLong(1); lastT = x.getLong(0);
            }
            if (first < 0 || lastT - firstT < 50 * 60000L || lastV < first) return;
            if (lastV - first >= 120) return;
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("move") == null) nm.createNotificationChannel(new android.app.NotificationChannel("move", "Sitting nudges", NotificationManager.IMPORTANCE_DEFAULT));
            Intent open = new Intent(c, MainActivity.class).putExtra("route", "home").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(c, 61, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            android.app.Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new android.app.Notification.Builder(c, "move") : new android.app.Notification.Builder(c);
            b.setSmallIcon(android.R.drawable.ic_popup_reminder).setContentTitle("An hour sitting").setContentText("Stand up and walk for 3 minutes. Good for BP and sugar.").setAutoCancel(true).setContentIntent(pi);
            nm.notify(62, b.build());
            p.edit().putLong("nudgedAt", now).apply();
        } catch (Exception ignored) { }
    }
}
