package com.masir.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.graphics.Color;
import android.provider.Settings;
import android.view.View;
import android.view.Window;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "FloatingBubble")
public class FloatingBubblePlugin extends Plugin {

    private static FloatingBubblePlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    static void notifyNewNote() {
        if (instance != null) {
            instance.notifyListeners("quickNote", new JSObject());
        }
    }

    static void notifyDismissed() { notifyNewNote(); }

    @PluginMethod
    public void syncSnapshot(PluginCall call) {
        try {
            BubbleNotes.sync(getContext(), call.getArray("notes", new JSArray()),
                call.getArray("ids", new JSArray()), call.getArray("books", new JSArray()));
            call.resolve();
        } catch (Exception e) { call.reject("sync failed", e); }
    }

    @PluginMethod
    public void pendingEdits(PluginCall call) {
        JSObject result = new JSObject();
        result.put("entries", BubbleNotes.pending(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void ackEdits(PluginCall call) {
        try {
            BubbleNotes.ack(getContext(), call.getArray("ids", new JSArray()));
            call.resolve();
        } catch (Exception e) { call.reject("ack failed", e); }
    }

    @PluginMethod
    public void hasPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", Settings.canDrawOverlays(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        try {
            Intent intent = new Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + getContext().getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("cannot open overlay settings");
        }
    }

    @PluginMethod
    public void start(PluginCall call) {
        Context ctx = getContext();
        if (!Settings.canDrawOverlays(ctx)) {
            call.reject("permission");
            return;
        }
        try {
            ctx.getSharedPreferences(BubbleService.PREFS, Context.MODE_PRIVATE).edit().remove("dismissed").apply();
            Intent i = new Intent(ctx, BubbleService.class);
            if (Build.VERSION.SDK_INT >= 26) {
                ctx.startForegroundService(i);
            } else {
                ctx.startService(i);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("start failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setDockMode(PluginCall call) {
        String mode = call.getString("mode", "half");
        getContext().getSharedPreferences(BubbleService.PREFS, Context.MODE_PRIVATE)
            .edit().putBoolean("fullDock", "full".equals(mode)).apply();
        BubbleService.refreshDock();
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context ctx = getContext();
        ctx.stopService(new Intent(ctx, BubbleService.class));
        call.resolve();
    }

    @PluginMethod
    public void isRunning(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("running", BubbleService.running);
        ret.put("dismissed", getContext().getSharedPreferences(BubbleService.PREFS, Context.MODE_PRIVATE).getBoolean("dismissed", false));
        call.resolve(ret);
    }

    @PluginMethod
    public void drainPending(PluginCall call) {
        SharedPreferences sp = getContext().getSharedPreferences(BubbleService.PREFS, Context.MODE_PRIVATE);
        String raw = sp.getString(BubbleService.KEY_PENDING, "[]");
        JSObject ret = new JSObject();
        try {
            ret.put("notes", new JSArray(raw));
        } catch (Exception e) {
            ret.put("notes", new JSArray());
        }
        sp.edit().remove(BubbleService.KEY_PENDING).apply();
        call.resolve(ret);
    }

    /** Paints the area behind the system bars and picks light/dark bar icons. */
    @PluginMethod
    public void setSystemBars(final PluginCall call) {
        final String color = call.getString("color", "#0f1020");
        final boolean darkIcons = Boolean.TRUE.equals(call.getBoolean("darkIcons", false));
        getActivity().runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    Window w = getActivity().getWindow();
                    View decor = w.getDecorView();
                    decor.setBackgroundColor(Color.parseColor(color));
                    WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, decor);
                    c.setAppearanceLightStatusBars(darkIcons);
                    c.setAppearanceLightNavigationBars(darkIcons);
                    call.resolve();
                } catch (Exception e) {
                    call.resolve();
                }
            }
        });
    }
}
