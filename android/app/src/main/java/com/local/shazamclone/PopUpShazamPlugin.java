package com.local.shazamclone;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;

/**
 * Full Capacitor bridge for Shazam 17.3.0 Android features:
 * - Pop-up Shazam floating bubble (Display over other apps + Mic ONLY — NO screen recording!)
 * - Notification bar Shazam shortcut
 * - Sync matches found by the floating bubble back into My Shazam Tracks
 */
@CapacitorPlugin(
    name = "PopUpShazam",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO })
    }
)
public class PopUpShazamPlugin extends Plugin {

    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("canOverlay", Settings.canDrawOverlays(getContext()));
        ret.put("hasMic", ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO)
            == PackageManager.PERMISSION_GRANTED);
        ret.put("isRunning", FloatingShazamService.isRunning);
        ret.put("notifBarRunning", NotificationShazamService.isRunning);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestOverlayPermission(PluginCall call) {
        if (Settings.canDrawOverlays(getContext())) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        Intent intent = new Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:" + getContext().getPackageName())
        );
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        JSObject ret = new JSObject();
        ret.put("granted", false);
        ret.put("openedSettings", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void startPopUp(PluginCall call) {
        Context ctx = getContext();
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "onMicPermissionResult");
            return;
        }
        if (!Settings.canDrawOverlays(ctx)) {
            Intent perm = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + ctx.getPackageName())
            );
            perm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(perm);
            JSObject ret = new JSObject();
            ret.put("started", false);
            ret.put("needsOverlayPermission", true);
            call.resolve(ret);
            return;
        }
        Intent svc = new Intent(ctx, FloatingShazamService.class)
            .setAction(FloatingShazamService.ACTION_START);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ctx.startForegroundService(svc);
        } else {
            ctx.startService(svc);
        }
        JSObject ret = new JSObject();
        ret.put("started", true);
        call.resolve(ret);
    }

    @PermissionCallback
    private void onMicPermissionResult(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("started", false);
            ret.put("needsMicPermission", true);
            call.resolve(ret);
            return;
        }
        startPopUp(call);
    }

    @PluginMethod
    public void stopPopUp(PluginCall call) {
        try {
            getContext().stopService(new Intent(getContext(), FloatingShazamService.class));
        } catch (Exception ignored) {}
        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void startNotificationBar(PluginCall call) {
        Intent svc = new Intent(getContext(), NotificationShazamService.class)
            .setAction(NotificationShazamService.ACTION_START);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getContext().startForegroundService(svc);
        } else {
            getContext().startService(svc);
        }
        JSObject ret = new JSObject();
        ret.put("running", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopNotificationBar(PluginCall call) {
        try {
            getContext().stopService(new Intent(getContext(), NotificationShazamService.class));
        } catch (Exception ignored) {}
        JSObject ret = new JSObject();
        ret.put("running", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingMatches(PluginCall call) {
        SharedPreferences sp = getContext().getSharedPreferences(
            FloatingShazamService.PREFS_NAME, Context.MODE_PRIVATE
        );
        String raw = sp.getString(FloatingShazamService.KEY_PENDING_MATCHES, "[]");
        sp.edit().putString(FloatingShazamService.KEY_PENDING_MATCHES, "[]").apply();
        JSObject ret = new JSObject();
        try {
            JSONArray parsed = new JSONArray(raw);
            JSArray out = new JSArray();
            for (int i = 0; i < parsed.length(); i++) {
                out.put(parsed.getJSONObject(i));
            }
            ret.put("matches", out);
        } catch (Exception e) {
            ret.put("matches", new JSArray());
        }
        call.resolve(ret);
    }
}
