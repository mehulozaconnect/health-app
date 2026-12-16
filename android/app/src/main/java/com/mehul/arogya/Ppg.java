package com.mehul.arogya;

import android.content.Context;
import android.graphics.ImageFormat;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.Image;
import android.media.ImageReader;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Range;
import android.util.Size;

import java.nio.ByteBuffer;
import java.util.Collections;
import java.util.Locale;

/** Finger on the back camera with the torch on: each frame's average red and green brightness is the pulse wave.
 *  Samples are sent to the page in small batches; the page works out heart rate, HRV and breathing. */
class Ppg {
    interface Sink { void batch(String json); void fail(String why); }
    private final Context c; private final Sink sink;
    private HandlerThread ht; private Handler h;
    private CameraDevice dev; private CameraCaptureSession ses; private ImageReader rd;
    private final StringBuilder buf = new StringBuilder(); private int n = 0;

    Ppg(Context c, Sink sink) { this.c = c; this.sink = sink; }

    void start() {
        ht = new HandlerThread("ppg"); ht.start(); h = new Handler(ht.getLooper());
        try {
            CameraManager cm = (CameraManager) c.getSystemService(Context.CAMERA_SERVICE);
            String id = null;
            for (String x : cm.getCameraIdList()) {
                CameraCharacteristics ch = cm.getCameraCharacteristics(x);
                Integer f = ch.get(CameraCharacteristics.LENS_FACING); Boolean fl = ch.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                if (f != null && f == CameraCharacteristics.LENS_FACING_BACK && Boolean.TRUE.equals(fl)) { id = x; break; }
            }
            if (id == null) { sink.fail("no_flash"); return; }
            CameraCharacteristics ch = cm.getCameraCharacteristics(id);
            StreamConfigurationMap map = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
            Size best = null;
            for (Size s : map.getOutputSizes(ImageFormat.YUV_420_888)) if (s.getWidth() >= 160 && (best == null || s.getWidth() * s.getHeight() < best.getWidth() * best.getHeight())) best = s;
            if (best == null) best = new Size(320, 240);
            Range<Integer> fps = null;
            Range<Integer>[] rs = ch.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES);
            if (rs != null) for (Range<Integer> r : rs) if (r.getUpper() == 30 && (fps == null || r.getLower() > fps.getLower())) fps = r;
            final Range<Integer> ffps = fps;
            rd = ImageReader.newInstance(best.getWidth(), best.getHeight(), ImageFormat.YUV_420_888, 3);
            rd.setOnImageAvailableListener(r -> { Image im = r.acquireLatestImage(); if (im == null) return; try { frame(im); } finally { im.close(); } }, h);
            final String cid = id;
            cm.openCamera(cid, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice d) {
                    dev = d;
                    try {
                        d.createCaptureSession(Collections.singletonList(rd.getSurface()), new CameraCaptureSession.StateCallback() {
                            @Override public void onConfigured(CameraCaptureSession s) {
                                ses = s;
                                try {
                                    CaptureRequest.Builder b = d.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
                                    b.addTarget(rd.getSurface());
                                    b.set(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_ON);
                                    b.set(CaptureRequest.FLASH_MODE, CaptureRequest.FLASH_MODE_TORCH);
                                    b.set(CaptureRequest.CONTROL_AWB_LOCK, true);
                                    if (ffps != null) b.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, ffps);
                                    s.setRepeatingRequest(b.build(), null, h);
                                    // after the exposure settles, lock it so the light level doesn't drift with the pulse
                                    h.postDelayed(() -> { try { b.set(CaptureRequest.CONTROL_AE_LOCK, true); if (ses != null) ses.setRepeatingRequest(b.build(), null, h); } catch (Exception ignored) { } }, 1500);
                                } catch (Exception e) { sink.fail("camera"); }
                            }
                            @Override public void onConfigureFailed(CameraCaptureSession s) { sink.fail("camera"); }
                        }, h);
                    } catch (Exception e) { sink.fail("camera"); }
                }
                @Override public void onDisconnected(CameraDevice d) { d.close(); dev = null; }
                @Override public void onError(CameraDevice d, int e) { d.close(); dev = null; sink.fail("camera_busy"); }
            }, h);
        } catch (SecurityException e) { sink.fail("permission"); }
        catch (Exception e) { sink.fail("camera"); }
    }

    private void frame(Image im) {
        Image.Plane[] p = im.getPlanes();
        int w = im.getWidth(), hh = im.getHeight();
        ByteBuffer Y = p[0].getBuffer(), U = p[1].getBuffer(), V = p[2].getBuffer();
        int ys = p[0].getRowStride(), us = p[1].getRowStride(), up = p[1].getPixelStride(), vs = p[2].getRowStride(), vp = p[2].getPixelStride();
        long sy = 0, su = 0, sv = 0; int cnt = 0;
        int x0 = w / 4, x1 = w * 3 / 4, y0 = hh / 4, y1 = hh * 3 / 4;
        for (int y = y0; y < y1; y += 4) for (int x = x0; x < x1; x += 4) {
            sy += Y.get(y * ys + x) & 0xff;
            int cx = x / 2, cy = y / 2;
            su += U.get(cy * us + cx * up) & 0xff; sv += V.get(cy * vs + cx * vp) & 0xff; cnt++;
        }
        if (cnt == 0) return;
        double yy = (double) sy / cnt, uu = (double) su / cnt - 128, vv = (double) sv / cnt - 128;
        double r = yy + 1.402 * vv, g = yy - 0.344 * uu - 0.714 * vv;
        long t = im.getTimestamp() / 1000000L;
        if (buf.length() > 0) buf.append(',');
        buf.append(String.format(Locale.US, "[%d,%.3f,%.3f]", t, r, g));
        if (++n >= 6) { sink.batch("[" + buf + "]"); buf.setLength(0); n = 0; }
    }

    void stop() {
        try { if (ses != null) ses.close(); } catch (Exception ignored) { }
        try { if (dev != null) dev.close(); } catch (Exception ignored) { }
        try { if (rd != null) rd.close(); } catch (Exception ignored) { }
        ses = null; dev = null; rd = null;
        if (ht != null) ht.quitSafely(); ht = null;
    }
}
