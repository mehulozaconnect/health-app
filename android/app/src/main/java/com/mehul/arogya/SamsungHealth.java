package com.mehul.arogya;

import android.app.Activity;

import com.samsung.android.sdk.health.data.HealthDataService;
import com.samsung.android.sdk.health.data.HealthDataStore;
import com.samsung.android.sdk.health.data.data.AggregatedData;
import com.samsung.android.sdk.health.data.data.HealthDataPoint;
import com.samsung.android.sdk.health.data.data.entries.HeartRate;
import com.samsung.android.sdk.health.data.data.entries.OxygenSaturation;
import com.samsung.android.sdk.health.data.data.entries.SleepSession;
import com.samsung.android.sdk.health.data.error.ErrorCode;
import com.samsung.android.sdk.health.data.error.HealthDataException;
import com.samsung.android.sdk.health.data.error.ResolvablePlatformException;
import com.samsung.android.sdk.health.data.permission.AccessType;
import com.samsung.android.sdk.health.data.permission.Permission;
import com.samsung.android.sdk.health.data.request.AggregateRequest;
import com.samsung.android.sdk.health.data.request.DataType;
import com.samsung.android.sdk.health.data.request.DataTypes;
import com.samsung.android.sdk.health.data.request.LocalDateFilter;
import com.samsung.android.sdk.health.data.request.LocalTimeFilter;
import com.samsung.android.sdk.health.data.request.LocalTimeGroup;
import com.samsung.android.sdk.health.data.request.LocalTimeGroupUnit;
import com.samsung.android.sdk.health.data.request.ReadDataRequest;
import com.samsung.android.sdk.health.data.response.DataResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.function.Consumer;

/** Reads Samsung Health (Samsung Health Data SDK) and returns one JSON blob for the web UI. */
public class SamsungHealth {
    private final Activity act;
    private HealthDataStore store;

    SamsungHealth(Activity a) { act = a; }

    private HealthDataStore store() {
        if (store == null) store = HealthDataService.getStore(act.getApplicationContext());
        return store;
    }

    static Set<Permission> perms() {
        Set<Permission> s = new HashSet<>();
        s.add(Permission.of(DataTypes.STEPS, AccessType.READ));
        s.add(Permission.of(DataTypes.SLEEP, AccessType.READ));
        s.add(Permission.of(DataTypes.HEART_RATE, AccessType.READ));
        s.add(Permission.of(DataTypes.BLOOD_OXYGEN, AccessType.READ));
        s.add(Permission.of(DataTypes.BLOOD_PRESSURE, AccessType.READ));
        s.add(Permission.of(DataTypes.BLOOD_GLUCOSE, AccessType.READ));
        s.add(Permission.of(DataTypes.BODY_COMPOSITION, AccessType.READ));
        s.add(Permission.of(DataTypes.ENERGY_SCORE, AccessType.READ));
        s.add(Permission.of(DataTypes.ACTIVITY_SUMMARY, AccessType.READ));
        s.add(Permission.of(DataTypes.EXERCISE, AccessType.READ));
        s.add(Permission.of(DataTypes.SKIN_TEMPERATURE, AccessType.READ));
        s.add(Permission.of(DataTypes.FLOORS_CLIMBED, AccessType.READ));
        s.add(Permission.of(DataTypes.IRREGULAR_HEART_RHYTHM_NOTIFICATION, AccessType.READ));
        s.add(Permission.of(DataTypes.SLEEP_APNEA, AccessType.READ));
        return s;
    }

    static String statusOf(Throwable e) {
        Throwable t = e;
        while (t != null && !(t instanceof HealthDataException) && t.getCause() != null && t.getCause() != t) t = t.getCause();
        if (t instanceof HealthDataException) {
            Integer c = ((HealthDataException) t).getErrorCode();
            if (c != null) {
                if (c == ErrorCode.ERR_PLATFORM_NOT_INSTALLED) return "not_installed";
                if (c == ErrorCode.ERR_OLD_VERSION_PLATFORM) return "old_version";
                if (c == ErrorCode.ERR_PLATFORM_DISABLED) return "disabled";
                if (c == ErrorCode.ERR_PLATFORM_NOT_INITIALIZED) return "not_initialized";
                if (c == ErrorCode.ERR_NO_USER_PERMISSION) return "no_permission";
                if (c == ErrorCode.ERR_INVALID_CALLER || c == ErrorCode.ERR_ACCESS_CONTROL || c == ErrorCode.ERR_INVALID_PLATFORM_SIGNATURE) return "dev_mode";
            }
        }
        return "error";
    }

    static String msgOf(Throwable e) {
        Throwable t = e;
        while (t.getCause() != null && t.getCause() != t) t = t.getCause();
        String m = t instanceof HealthDataException ? ((HealthDataException) t).getErrorMessage() : t.getMessage();
        return m == null ? t.getClass().getSimpleName() : m;
    }

    /** Ask for read permission (main thread). Calls done(granted?) when finished. */
    void connect(Consumer<Boolean> done) {
        try {
            store().requestPermissionsAsync(perms(), act).setCallback(act.getMainLooper(),
                    granted -> done.accept(granted != null && !granted.isEmpty()),
                    err -> {
                        Throwable t = err;
                        while (t.getCause() != null && !(t instanceof ResolvablePlatformException)) t = t.getCause();
                        if (t instanceof ResolvablePlatformException && ((ResolvablePlatformException) t).getHasResolution()) {
                            try { ((ResolvablePlatformException) t).resolve(act); } catch (Exception ignored) { }
                        }
                        done.accept(false);
                    });
        } catch (Exception e) {
            done.accept(false);
        }
    }

    private static long ms(Instant i) { return i == null ? 0 : i.toEpochMilli(); }
    private static String dk(LocalDate d) { return d.toString(); }
    private static String dkOf(Instant i) { return dk(i.atZone(ZoneId.systemDefault()).toLocalDate()); }

    private static Float fv(HealthDataPoint p, com.samsung.android.sdk.health.data.data.Field<Float> f) { try { return p.getValue(f); } catch (Exception e) { return null; } }
    private static void put(JSONObject o, String k, Float v) { try { if (v != null && v > 0) o.put(k, Math.round(v * 10) / 10.0); } catch (Exception ignored) { } }

    private List<HealthDataPoint> readAll(ReadDataRequest.DualTimeBuilder<HealthDataPoint> b) throws Exception {
        List<HealthDataPoint> out = new ArrayList<>();
        String tok = null;
        for (int page = 0; page < 30; page++) {
            if (tok != null) b.setPageToken(tok);
            DataResponse<HealthDataPoint> r = store().readDataAsync(b.build()).get();
            out.addAll(r.getDataList());
            tok = r.getPageToken();
            if (tok == null || tok.isEmpty()) break;
        }
        return out;
    }

    private <T> Map<String, T> daily(AggregateRequest.LocalTimeBuilder<T> b, LocalDateTime from, LocalDateTime to) throws Exception {
        AggregateRequest<T> req = b.setLocalTimeFilterWithGroup(LocalTimeFilter.of(from, to), LocalTimeGroup.of(LocalTimeGroupUnit.DAILY, 1)).build();
        DataResponse<AggregatedData<T>> r = store().aggregateDataAsync(req).get();
        Map<String, T> m = new TreeMap<>();
        for (AggregatedData<T> a : r.getDataList()) if (a.getValue() != null) m.put(dk(a.getStartLocalDateTime().toLocalDate()), a.getValue());
        return m;
    }

    private static List<long[]> hrSlice(List<long[]> pts, long a, long b) { List<long[]> o = new ArrayList<>(); for (long[] x : pts) if (x[0] >= a && x[0] <= b) o.add(new long[]{x[0], x[1]}); return o; }
    private static long avgOf(List<long[]> l) { double s = 0; for (long[] x : l) s += x[1]; return Math.round(s / l.size()); }
    private static JSONArray perMinute(List<long[]> l, long a, long b) {
        JSONArray out = new JSONArray(); int mins = (int) Math.min(300, Math.max(1, (b - a) / 60000));
        double[] sum = new double[mins]; int[] n = new int[mins];
        for (long[] x : l) { int i = (int) ((x[0] - a) / 60000); if (i >= 0 && i < mins) { sum[i] += x[1]; n[i]++; } }
        for (int i = 0; i < mins; i++) out.put(n[i] > 0 ? Math.round(sum[i] / n[i]) : 0);
        return out;
    }

    /** Blocking read; call off the main thread. */
    String read(int days) {
        JSONObject o = new JSONObject();
        try {
            Set<Permission> g = store().getGrantedPermissionsAsync(perms()).get();
            if (g == null || g.isEmpty()) { o.put("status", "no_permission"); return o.toString(); }
            o.put("status", "ok");
            LocalDate today = LocalDate.now();
            LocalDateTime from = today.minusDays(days - 1).atStartOfDay(), to = today.plusDays(1).atStartOfDay();
            JSONArray errs = new JSONArray();
            final List<JSONObject> sleepObjs = new ArrayList<>();
            final List<long[]> hrPts = new ArrayList<>();

            try {
                JSONObject steps = new JSONObject();
                for (Map.Entry<String, Long> e : daily(DataType.StepsType.TOTAL.getRequestBuilder(), from, to).entrySet()) steps.put(e.getKey(), e.getValue());
                o.put("steps", steps);
            } catch (Exception e) { errs.put("steps: " + msgOf(e)); }

            try {
                JSONObject ak = new JSONObject(), dist = new JSONObject();
                for (Map.Entry<String, Float> e : daily(DataType.ActivitySummaryType.TOTAL_ACTIVE_CALORIES_BURNED.getRequestBuilder(), from, to).entrySet()) ak.put(e.getKey(), e.getValue());
                for (Map.Entry<String, Float> e : daily(DataType.ActivitySummaryType.TOTAL_DISTANCE.getRequestBuilder(), from, to).entrySet()) dist.put(e.getKey(), e.getValue());
                o.put("activeKcal", ak); o.put("distance", dist);
            } catch (Exception e) { errs.put("activity: " + msgOf(e)); }

            try {
                JSONArray sl = new JSONArray();
                for (HealthDataPoint p : readAll(DataTypes.SLEEP.getReadDataRequestBuilder().setLocalTimeFilter(LocalTimeFilter.of(from.minusDays(1), to)))) {
                    JSONObject s = new JSONObject();
                    s.put("start", ms(p.getStartTime())); s.put("end", ms(p.getEndTime()));
                    Integer sc = null; try { sc = p.getValue(DataType.SleepType.SLEEP_SCORE); } catch (Exception ignored) { }
                    s.put("score", sc == null ? 0 : sc);
                    JSONArray st = new JSONArray();
                    List<SleepSession> ss = null; try { ss = p.getValue(DataType.SleepType.SESSIONS); } catch (Exception ignored) { }
                    if (ss != null) for (SleepSession x : ss) {
                        if (x.getStages() == null) continue;
                        for (SleepSession.SleepStage g2 : x.getStages()) {
                            JSONObject q = new JSONObject();
                            q.put("s", ms(g2.getStartTime())); q.put("e", ms(g2.getEndTime()));
                            String n = g2.getStage() == null ? "light" : g2.getStage().name().toLowerCase();
                            q.put("type", n.equals("undefined") ? "light" : n);
                            st.put(q);
                        }
                    }
                    s.put("stages", st);
                    sl.put(s); sleepObjs.add(s);
                }
                o.put("sleep", sl); o.put("sleepRecords", sl.length());
            } catch (Exception e) { errs.put("sleep: " + msgOf(e)); }

            try {
                // Samsung often stores many readings inside one record (SERIES_DATA); expand them so no reading is lost
                Map<String, float[]> d = new TreeMap<>(); // min, max, sum, n
                List<HealthDataPoint> hr = readAll(DataTypes.HEART_RATE.getReadDataRequestBuilder().setLocalTimeFilter(LocalTimeFilter.of(from, to)));
                List<long[]> pts = new ArrayList<>(); // time, bpm, min, max
                for (HealthDataPoint p : hr) {
                    List<HeartRate> series = null;
                    try { series = p.getValue(DataType.HeartRateType.SERIES_DATA); } catch (Exception ignored) { }
                    if (series != null && !series.isEmpty()) {
                        for (HeartRate x : series) {
                            if (x.getHeartRate() <= 0) continue;
                            pts.add(new long[]{ms(x.getEndTime() != null ? x.getEndTime() : x.getStartTime()), Math.round(x.getHeartRate()), Math.round(x.getMin() > 0 ? x.getMin() : x.getHeartRate()), Math.round(x.getMax() > 0 ? x.getMax() : x.getHeartRate())});
                        }
                        continue;
                    }
                    Float v = p.getValue(DataType.HeartRateType.HEART_RATE);
                    if (v == null || v <= 0) continue;
                    Float mn = null, mx = null;
                    try { mn = p.getValue(DataType.HeartRateType.MIN_HEART_RATE); mx = p.getValue(DataType.HeartRateType.MAX_HEART_RATE); } catch (Exception ignored) { }
                    pts.add(new long[]{ms(p.getEndTime() != null ? p.getEndTime() : p.getStartTime()), Math.round(v), Math.round(mn != null && mn > 0 ? mn : v), Math.round(mx != null && mx > 0 ? mx : v)});
                }
                pts.sort((x, y) -> Long.compare(x[0], y[0]));
                for (long[] x : pts) {
                    String k = dkOf(Instant.ofEpochMilli(x[0]));
                    float[] a = d.get(k); if (a == null) { a = new float[]{999, 0, 0, 0}; d.put(k, a); }
                    a[0] = Math.min(a[0], x[2]); a[1] = Math.max(a[1], x[3]); a[2] += x[1]; a[3]++;
                }
                JSONObject hj = new JSONObject(), rh = new JSONObject();
                for (Map.Entry<String, float[]> e : d.entrySet()) {
                    float[] a = e.getValue();
                    hj.put(e.getKey(), new JSONObject().put("min", Math.round(a[0])).put("max", Math.round(a[1])).put("avg", Math.round(a[2] / a[3])).put("n", (int) a[3]));
                    rh.put(e.getKey(), Math.round(a[0]));
                }
                JSONArray recent = new JSONArray();
                for (int i = Math.max(0, pts.size() - 60); i < pts.size(); i++) recent.put(new JSONObject().put("t", pts.get(i)[0]).put("bpm", pts.get(i)[1]));
                o.put("hr", hj); o.put("restingHr", rh); o.put("hrRecent", recent);
                o.put("hrRecords", hr.size()); o.put("hrReadings", pts.size());
                hrPts.addAll(pts);
                /* heart rate while asleep, and a true resting rate from the calm waking minutes */
                for (JSONObject sj : sleepObjs) {
                    long a0 = sj.getLong("start"), a1 = sj.getLong("end"); double sum = 0; int cn = 0; long mn = 999;
                    for (long[] x : pts) if (x[0] >= a0 && x[0] <= a1) { sum += x[1]; cn++; mn = Math.min(mn, x[1]); }
                    if (cn >= 5) { sj.put("hrAvg", Math.round(sum / cn)); sj.put("hrMin", mn); sj.put("hrN", cn); }
                    if (cn >= 5) { // heart rate through the night, one value per 5 minutes
                        int nb = (int) Math.min(200, Math.max(1, (a1 - a0) / 300000L + 1)); double[] bs = new double[nb]; int[] bn = new int[nb]; long mnT = 0;
                        for (long[] x : pts) if (x[0] >= a0 && x[0] <= a1) { int bi = (int) ((x[0] - a0) / 300000L); if (bi >= 0 && bi < nb) { bs[bi] += x[1]; bn[bi]++; } if (x[1] == mn && mnT == 0) mnT = x[0]; }
                        JSONArray h5 = new JSONArray(); for (int bi = 0; bi < nb; bi++) h5.put(bn[bi] > 0 ? Math.round(bs[bi] / bn[bi]) : 0);
                        sj.put("hrs5", h5); if (mnT > 0) sj.put("hrMinT", mnT);
                    }
                }
                Map<String, List<Long>> awake = new TreeMap<>();
                for (long[] x : pts) {
                    boolean inSleep = false;
                    for (JSONObject sj : sleepObjs) if (x[0] >= sj.getLong("start") && x[0] <= sj.getLong("end")) { inSleep = true; break; }
                    if (inSleep) continue;
                    String k = dkOf(Instant.ofEpochMilli(x[0]));
                    List<Long> l = awake.get(k); if (l == null) { l = new ArrayList<>(); awake.put(k, l); } l.add(x[1]);
                }
                JSONObject rest = new JSONObject(), awakeAvg = new JSONObject();
                for (Map.Entry<String, List<Long>> e : awake.entrySet()) {
                    List<Long> l = e.getValue(); if (l.size() < 8) continue;
                    java.util.Collections.sort(l);
                    int m = Math.max(3, l.size() / 10); double sum = 0; for (int i = 0; i < m; i++) sum += l.get(i);
                    rest.put(e.getKey(), Math.round(sum / m));
                    double all = 0; for (long v : l) all += v; awakeAvg.put(e.getKey(), Math.round(all / l.size()));
                }
                o.put("restHr2", rest); o.put("awakeHr", awakeAvg);
            } catch (Exception e) { errs.put("heart rate: " + msgOf(e)); }

            try {
                JSONArray sp = new JSONArray();
                for (HealthDataPoint p : readAll(DataTypes.BLOOD_OXYGEN.getReadDataRequestBuilder().setLocalTimeFilter(LocalTimeFilter.of(from.minusDays(1), to)))) {
                    List<OxygenSaturation> series = null;
                    try { series = p.getValue(DataType.BloodOxygenType.SERIES_DATA); } catch (Exception ignored) { }
                    if (series != null && !series.isEmpty()) {
                        for (OxygenSaturation x : series) if (x.getOxygenSaturation() > 0) sp.put(new JSONObject().put("t", ms(x.getStartTime())).put("pct", Math.round(x.getOxygenSaturation())));
                        continue;
                    }
                    Float v = p.getValue(DataType.BloodOxygenType.OXYGEN_SATURATION);
                    if (v != null && v > 0) sp.put(new JSONObject().put("t", ms(p.getStartTime())).put("pct", Math.round(v)));
                }
                long rawFrom = ms(today.minusDays(2).atStartOfDay().atZone(java.time.ZoneId.systemDefault()).toInstant());
                JSONArray raw = new JSONArray();
                for (JSONObject sj : sleepObjs) {
                    long a0 = sj.getLong("start"), a1 = sj.getLong("end"); double sum = 0; int cn = 0, low = 0; long mn = 101;
                    for (int i = 0; i < sp.length(); i++) { JSONObject x = sp.getJSONObject(i); long t = x.getLong("t"); if (t < a0 || t > a1) continue; long v = x.getLong("pct"); sum += v; cn++; mn = Math.min(mn, v); if (v < 90) low++; }
                    if (cn > 0) sj.put("spo2", new JSONObject().put("avg", Math.round(sum / cn)).put("min", mn).put("low", low).put("n", cn));
                }
                for (int i = 0; i < sp.length(); i++) if (sp.getJSONObject(i).getLong("t") >= rawFrom) raw.put(sp.getJSONObject(i));
                o.put("spo2", raw);
            } catch (Exception e) { errs.put("oxygen: " + msgOf(e)); }

            LocalDateTime longAgo = today.minusDays(120).atStartOfDay();
            try {
                JSONArray bp = new JSONArray();
                for (HealthDataPoint p : readAll(DataTypes.BLOOD_PRESSURE.getReadDataRequestBuilder().setLocalTimeFilter(LocalTimeFilter.of(longAgo, to)))) {
                    Float s = p.getValue(DataType.BloodPressureType.SYSTOLIC), di = p.getValue(DataType.BloodPressureType.DIASTOLIC);
                    Integer pu = null; try { pu = p.getValue(DataType.BloodPressureType.PULSE_RATE); } catch (Exception ignored) { }
                    if (s != null && di != null) bp.put(new JSONObject().put("t", ms(p.getStartTime())).put("sys", Math.round(s)).put("dia", Math.round(di)).put("pulse", pu == null ? 0 : pu));
                }
                o.put("bp", bp);
            } catch (Exception e) { errs.put("BP: " + msgOf(e)); }

            try {
                JSONArray gl = new JSONArray();
                for (HealthDataPoint p : readAll(DataTypes.BLOOD_GLUCOSE.getReadDataRequestBuilder().setLocalTimeFilter(LocalTimeFilter.of(longAgo, to)))) {
                    Float v = p.getValue(DataType.BloodGlucoseType.GLUCOSE_LEVEL);
                    if (v == null || v <= 0) continue;
                    float mg = v < 35 ? v * 18.016f : v;
                    String rel = "random";
                    try {
                        Object st = p.getValue(DataType.BloodGlucoseType.MEAL_STATUS);
                        String n = st == null ? "" : st.toString();
                        if (n.equals("FASTING") || n.equals("BEFORE_BREAKFAST")) rel = "fasting";
                        else if (n.startsWith("AFTER_")) rel = "pp";
                    } catch (Exception ignored) { }
                    gl.put(new JSONObject().put("t", ms(p.getStartTime())).put("mgdl", Math.round(mg)).put("relation", rel));
                }
                o.put("glucose", gl);
            } catch (Exception e) { errs.put("sugar: " + msgOf(e)); }

            try {
                JSONArray w = new JSONArray();
                JSONArray body = new JSONArray();
                for (HealthDataPoint p : readAll(DataTypes.BODY_COMPOSITION.getReadDataRequestBuilder().setLocalTimeFilter(LocalTimeFilter.of(longAgo, to.plusDays(1))))) {
                    Float v = fv(p, DataType.BodyCompositionType.WEIGHT);
                    long t = ms(p.getStartTime());
                    if (v != null && v > 0) w.put(new JSONObject().put("t", t).put("kg", Math.round(v * 10) / 10.0));
                    JSONObject b = new JSONObject().put("t", t);
                    put(b, "kg", v); put(b, "fat", fv(p, DataType.BodyCompositionType.BODY_FAT)); put(b, "fatMass", fv(p, DataType.BodyCompositionType.BODY_FAT_MASS));
                    put(b, "skm", fv(p, DataType.BodyCompositionType.SKELETAL_MUSCLE)); put(b, "skmMass", fv(p, DataType.BodyCompositionType.SKELETAL_MUSCLE_MASS));
                    put(b, "muscle", fv(p, DataType.BodyCompositionType.MUSCLE_MASS)); put(b, "water", fv(p, DataType.BodyCompositionType.TOTAL_BODY_WATER));
                    put(b, "ffm", fv(p, DataType.BodyCompositionType.FAT_FREE_MASS)); put(b, "bmi", fv(p, DataType.BodyCompositionType.BODY_MASS_INDEX)); put(b, "height", fv(p, DataType.BodyCompositionType.HEIGHT));
                    try { Integer bmr = p.getValue(DataType.BodyCompositionType.BASAL_METABOLIC_RATE); if (bmr != null && bmr > 0) b.put("bmr", bmr); } catch (Exception ignored) { }
                    body.put(b);
                }
                o.put("weight", w); o.put("body", body);
            } catch (Exception e) { errs.put("weight: " + msgOf(e)); }

            try {
                List<long[]> sk = new ArrayList<>(); // time, temp*100
                for (HealthDataPoint p : readAll(DataTypes.SKIN_TEMPERATURE.getReadDataRequestBuilder().setLocalTimeFilter(LocalTimeFilter.of(from.minusDays(1), to)))) {
                    List<com.samsung.android.sdk.health.data.data.entries.SkinTemperature> series = null;
                    try { series = p.getValue(DataType.SkinTemperatureType.SERIES_DATA); } catch (Exception ignored) { }
                    if (series != null && !series.isEmpty()) { for (com.samsung.android.sdk.health.data.data.entries.SkinTemperature x : series) if (x.getSkinTemperature() > 20) sk.add(new long[]{ms(x.getStartTime()), Math.round(x.getSkinTemperature() * 100)}); continue; }
                    Float v = null; try { v = p.getValue(DataType.SkinTemperatureType.SKIN_TEMPERATURE); } catch (Exception ignored) { }
                    if (v != null && v > 20) sk.add(new long[]{ms(p.getStartTime()), Math.round(v * 100)});
                }
                for (JSONObject sj : sleepObjs) {
                    long a0 = sj.getLong("start"), a1 = sj.getLong("end"); double sum = 0; int cn = 0;
                    for (long[] x : sk) if (x[0] >= a0 && x[0] <= a1) { sum += x[1]; cn++; }
                    if (cn > 0) sj.put("skin", Math.round(sum / cn) / 100.0);
                }
                o.put("skinReadings", sk.size());
            } catch (Exception e) { errs.put("skin temperature: " + msgOf(e)); }

            /* the watch's irregular-rhythm alerts and sleep apnea checks (last year) */
            try {
                JSONArray ih = new JSONArray();
                for (HealthDataPoint p : readAll(DataTypes.IRREGULAR_HEART_RHYTHM_NOTIFICATION.getReadDataRequestBuilder().setLocalTimeFilter(LocalTimeFilter.of(today.minusDays(365).atStartOfDay(), to)))) {
                    Object st = null; try { st = p.getValue(DataType.IrregularHeartRhythmNotificationType.STATUS); } catch (Exception ignored) { }
                    ih.put(new JSONObject().put("t", ms(p.getStartTime())).put("status", st == null ? "" : st.toString()));
                }
                o.put("irregular", ih);
            } catch (Exception e) { errs.put("irregular rhythm: " + msgOf(e)); }
            try {
                JSONArray ap = new JSONArray();
                for (HealthDataPoint p : readAll(DataTypes.SLEEP_APNEA.getReadDataRequestBuilder().setLocalTimeFilter(LocalTimeFilter.of(today.minusDays(365).atStartOfDay(), to)))) {
                    Object st = null; try { st = p.getValue(DataType.SleepApneaType.DETECTED_SIGN); } catch (Exception ignored) { }
                    ap.put(new JSONObject().put("t", ms(p.getStartTime())).put("sign", st == null ? "" : st.toString()));
                }
                o.put("apnea", ap);
            } catch (Exception e) { errs.put("sleep apnea: " + msgOf(e)); }

            try {
                JSONObject fl = new JSONObject();
                for (Map.Entry<String, Float> e : daily(DataType.FloorsClimbedType.TOTAL.getRequestBuilder(), from, to).entrySet()) fl.put(e.getKey(), Math.round(e.getValue()));
                o.put("floors", fl);
            } catch (Exception e) { errs.put("floors: " + msgOf(e)); }

            try {
                JSONObject sh = new JSONObject();
                AggregateRequest<Long> req = DataType.StepsType.TOTAL.getRequestBuilder().setLocalTimeFilterWithGroup(LocalTimeFilter.of(today.minusDays(7).atStartOfDay(), to), LocalTimeGroup.of(LocalTimeGroupUnit.HOURLY, 1)).build();
                for (AggregatedData<Long> a : store().aggregateDataAsync(req).get().getDataList()) {
                    if (a.getValue() == null) continue;
                    String k = dk(a.getStartLocalDateTime().toLocalDate());
                    JSONArray arr = sh.optJSONArray(k); if (arr == null) { arr = new JSONArray(); for (int i = 0; i < 24; i++) arr.put(0); sh.put(k, arr); }
                    arr.put(a.getStartLocalDateTime().getHour(), a.getValue());
                }
                o.put("stepsHr", sh);
            } catch (Exception e) { errs.put("hourly steps: " + msgOf(e)); }

            try {
                JSONObject en = new JSONObject();
                DataResponse<HealthDataPoint> r = store().readDataAsync(DataTypes.ENERGY_SCORE.getReadDataRequestBuilder().setLocalDateFilter(LocalDateFilter.of(today.minusDays(days - 1), today.plusDays(1))).build()).get();
                for (HealthDataPoint p : r.getDataList()) {
                    Float v = p.getValue(DataType.EnergyScoreType.ENERGY_SCORE);
                    if (v != null) en.put(dk(p.getStartLocalDateTime().toLocalDate()), Math.round(v));
                }
                o.put("energy", en);
            } catch (Exception e) { errs.put("energy: " + msgOf(e)); }

            try {
                JSONArray ex = new JSONArray();
                for (HealthDataPoint p : readAll(DataTypes.EXERCISE.getReadDataRequestBuilder().setLocalTimeFilter(LocalTimeFilter.of(today.minusDays(7).atStartOfDay(), to)))) {
                    String title = null;
                    try { title = p.getValue(DataType.ExerciseType.CUSTOM_TITLE); } catch (Exception ignored) { }
                    if (title == null || title.isEmpty()) {
                        try { Object t = p.getValue(DataType.ExerciseType.EXERCISE_TYPE); if (t != null) { String n = t.toString().replace('_', ' ').toLowerCase(); title = Character.toUpperCase(n.charAt(0)) + n.substring(1); } } catch (Exception ignored) { }
                    }
                    JSONObject e = new JSONObject().put("start", ms(p.getStartTime())).put("end", ms(p.getEndTime())).put("title", title == null ? "Workout" : title);
                    try { Object t = p.getValue(DataType.ExerciseType.EXERCISE_TYPE); if (t != null) e.put("type", t.toString()); } catch (Exception ignored) { }
                    /* calories, time and heart rate from the workout's sessions */
                    try {
                        java.util.List<com.samsung.android.sdk.health.data.data.entries.ExerciseSession> ss = p.getValue(DataType.ExerciseType.SESSIONS);
                        if (ss != null && !ss.isEmpty()) {
                            double kcal = 0, sec = 0, hrSum = 0, hrW = 0, hrMax = 0, dist = 0; boolean auto = false;
                            for (com.samsung.android.sdk.health.data.data.entries.ExerciseSession x : ss) {
                                kcal += x.getCalories();
                                double d = x.getDuration() != null ? x.getDuration().getSeconds() : 0; sec += d;
                                if (x.getMeanHeartRate() != null && x.getMeanHeartRate() > 0) { hrSum += x.getMeanHeartRate() * Math.max(1, d); hrW += Math.max(1, d); }
                                if (x.getMaxHeartRate() != null) hrMax = Math.max(hrMax, x.getMaxHeartRate());
                                if (x.getDistance() != null) dist += x.getDistance();
                                if (Boolean.TRUE.equals(x.getAutoDetected())) auto = true;
                                if (e.optString("type", "").isEmpty() && x.getExerciseType() != null) e.put("type", x.getExerciseType().toString());
                            }
                            e.put("kcal", Math.round(kcal)).put("sec", Math.round(sec)).put("dist", Math.round(dist)).put("auto", auto);
                            if (hrW > 0) e.put("hr", Math.round(hrSum / hrW));
                            if (hrMax > 0) e.put("hrMax", Math.round(hrMax));
                            List<long[]> lg = new ArrayList<>();
                            for (com.samsung.android.sdk.health.data.data.entries.ExerciseSession x : ss) {
                                try { if (x.getLog() != null) for (com.samsung.android.sdk.health.data.data.entries.ExerciseLog lgx : x.getLog()) if (lgx.getHeartRate() != null && lgx.getHeartRate() > 30 && lgx.getTimestamp() != null) lg.add(new long[]{ms(lgx.getTimestamp()), Math.round(lgx.getHeartRate())}); } catch (Throwable ignored) { }
                            }
                            e.put("hrLog", lg.size());
                            if (lg.isEmpty()) lg = hrSlice(hrPts, e.getLong("start"), e.getLong("end"));
                            e.put("hrs", perMinute(lg, e.getLong("start"), e.getLong("end")));
                        }
                    } catch (Throwable ignored) { }
                    try {
                        long end = e.getLong("end"); List<long[]> af = hrSlice(hrPts, end + 45000, end + 100000), en0 = hrSlice(hrPts, end - 60000, end);
                        if (!af.isEmpty() && !en0.isEmpty()) { e.put("hrEnd", avgOf(en0)); e.put("hrAfter", avgOf(af)); }
                    } catch (Exception ignored) { }
                    ex.put(e);
                }
                o.put("exercise", ex);
            } catch (Exception e) { errs.put("exercise: " + msgOf(e)); }

            o.put("errors", errs); o.put("readAt", System.currentTimeMillis());
        } catch (Exception e) {
            try { o.put("status", statusOf(e)); o.put("msg", msgOf(e)); } catch (Exception ignored) { }
        }
        return o.toString();
    }
}
