package com.local.shazamclone;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

/**
 * Recreates Shazam Android's NotificationShazamService:
 * "Access Shazam from your phone's notification bar".
 */
public class NotificationShazamService extends Service {
    public static final String ACTION_START = "com.local.shazamclone.NOTIF_SHAZAM_START";
    public static final String ACTION_STOP = "com.local.shazamclone.NOTIF_SHAZAM_STOP";
    private static final String CHANNEL_ID = "shazam_notif_shortcut_channel";
    private static final int NOTIF_ID = 7702;

    public static volatile boolean isRunning = false;

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID, "Shazam Notification Bar", NotificationManager.IMPORTANCE_LOW
            );
            ch.setDescription("Tap to Shazam from your phone's notification bar");
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }
        isRunning = true;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        PendingIntent openPi = PendingIntent.getActivity(
            this, 0, new Intent(this, MainActivity.class),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Intent popIntent = new Intent(this, FloatingShazamService.class)
            .setAction(FloatingShazamService.ACTION_LISTEN_NOW);
        PendingIntent popPi = PendingIntent.getService(
            this, 1, popIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Intent stopIntent = new Intent(this, NotificationShazamService.class).setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(
            this, 2, stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("Tap to Shazam")
            .setContentText("Quick access from your notification bar")
            .setContentIntent(openPi)
            .setOngoing(true)
            .addAction(0, "Pop-up Shazam", popPi)
            .addAction(0, "Turn Off", stopPi)
            .build();

        startForeground(NOTIF_ID, notif);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
