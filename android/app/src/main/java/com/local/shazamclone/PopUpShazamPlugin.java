package com.local.shazamclone;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Capacitor bridge exposing Android's floating "Pop-Up Shazam" overlay bubble and
 * internal app audio capture (AudioPlaybackCapture via MediaProjection) to React.
 */
@CapacitorPlugin(name = "PopUpShazam")
public class PopUpShazamPlugin extends Plugin {

    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("canOverlay", Settings.canDrawOverlays(getContext()));
        ret.put("isRunning", FloatingShazamService.isRunning);
        ret.put("hasInternalAudio", FloatingShazamService.hasInternalAudio);
        ret.put("supportsInternalAudio", Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q);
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

        boolean withInternalAudio = call.getBoolean("withInternalAudio", true);

        // Start overlay bubble immediately
        Intent svc = new Intent(ctx, FloatingShazamService.class);
        svc.setAction(FloatingShazamService.ACTION_START);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ctx.startForegroundService(svc);
        } else {
            ctx.startService(svc);
        }

        // Request Android 10+ MediaProjection consent for internal Instagram/YouTube audio
        if (withInternalAudio && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && getActivity() != null) {
            MediaProjectionManager mgr =
                (MediaProjectionManager) ctx.getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            if (mgr != null) {
                startActivityForResult(call, mgr.createScreenCaptureIntent(), "onMediaProjectionResult");
                return;
            }
        }

        JSObject ret = new JSObject();
        ret.put("started", true);
        ret.put("hasInternalAudio", false);
        call.resolve(ret);
    }

    @ActivityCallback
    private void onMediaProjectionResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        boolean attached = false;
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            Intent svc = new Intent(getContext(), FloatingShazamService.class);
            svc.setAction(FloatingShazamService.ACTION_ATTACH_PROJECTION);
            svc.putExtra(FloatingShazamService.EXTRA_RESULT_CODE, result.getResultCode());
            svc.putExtra(FloatingShazamService.EXTRA_RESULT_DATA, result.getData());
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(svc);
            } else {
                getContext().startService(svc);
            }
            attached = true;
        }
        JSObject ret = new JSObject();
        ret.put("started", true);
        ret.put("hasInternalAudio", attached);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopPopUp(PluginCall call) {
        Intent svc = new Intent(getContext(), FloatingShazamService.class);
        svc.setAction(FloatingShazamService.ACTION_STOP);
        getContext().startService(svc);
        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }
}
