package com.local.shazamclone;

import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/**
 * Recreates Shazam Android's FloatingShazamTileService:
 * "Add a Shazam button to your Quick Settings menu".
 */
public class FloatingShazamTileService extends TileService {
    @Override
    public void onStartListening() {
        super.onStartListening();
        updateTile();
    }

    @Override
    public void onClick() {
        super.onClick();
        if (FloatingShazamService.isRunning) {
            stopService(new Intent(this, FloatingShazamService.class));
        } else if (Settings.canDrawOverlays(this)) {
            Intent svc = new Intent(this, FloatingShazamService.class)
                .setAction(FloatingShazamService.ACTION_START);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(svc);
            } else {
                startService(svc);
            }
        } else {
            Intent open = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivityAndCollapse(open);
        }
        updateTile();
    }

    private void updateTile() {
        Tile t = getQsTile();
        if (t == null) return;
        t.setState(FloatingShazamService.isRunning ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        t.setLabel("Pop-up Shazam");
        t.updateTile();
    }
}
