package com.mehul.arogya;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.os.Build;
import android.os.Process;

import org.json.JSONArray;

/** When the screen was on, from Android's usage history. The page finds the long dark stretch at night = sleep. */
class PhoneSleep {
    static boolean allowed(Context c) {
        try {
            AppOpsManager ao = (AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE);
            int m = Build.VERSION.SDK_INT >= 29 ? ao.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName())
                    : ao.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName());
            return m == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) { return false; }
    }

    /** [[on, off], …] screen-on stretches for the last few days (Android keeps about a week of events) */
    static String screenOn(Context c, int days) {
        JSONArray out = new JSONArray();
        if (Build.VERSION.SDK_INT < 28 || !allowed(c)) return out.toString();
        try {
            UsageStatsManager um = (UsageStatsManager) c.getSystemService(Context.USAGE_STATS_SERVICE);
            long now = System.currentTimeMillis();
            UsageEvents ev = um.queryEvents(now - days * 86400000L, now);
            UsageEvents.Event e = new UsageEvents.Event();
            long on = -1;
            while (ev.hasNextEvent()) {
                ev.getNextEvent(e);
                int t = e.getEventType();
                if (t == UsageEvents.Event.SCREEN_INTERACTIVE) { if (on < 0) on = e.getTimeStamp(); }
                else if (t == UsageEvents.Event.SCREEN_NON_INTERACTIVE) { if (on >= 0) { out.put(new JSONArray().put(on).put(e.getTimeStamp())); on = -1; } }
            }
            if (on >= 0) out.put(new JSONArray().put(on).put(now));
        } catch (Exception ignored) { }
        return out.toString();
    }
}
