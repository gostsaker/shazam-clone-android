package com.local.shazamclone;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioPlaybackCaptureConfiguration;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Floating Pop-Up Shazam overlay service (similar to Shazam's FloatingShazamTileService
 * and PlaybackCaptureService). Stays alive over Instagram, YouTube, TikTok, or any app,
 * captures internal playback audio via AudioPlaybackCapture (Android 10+) or microphone
 * fallback, runs fast on-device FFT constellation matching, and shows a compact result
 * pill with one-tap "YouTube" launch.
 */
public class FloatingShazamService extends Service {
    private static final String TAG = "FloatingShazamService";
    public static final String ACTION_START = "com.local.shazamclone.POPUP_START";
    public static final String ACTION_STOP = "com.local.shazamclone.POPUP_STOP";
    public static final String ACTION_ATTACH_PROJECTION = "com.local.shazamclone.ATTACH_PROJECTION";
    public static final String EXTRA_RESULT_CODE = "result_code";
    public static final String EXTRA_RESULT_DATA = "result_data";

    private static final String CHANNEL_ID = "shazam_popup_channel";
    private static final int NOTIF_ID = 7701;

    public static volatile boolean isRunning = false;
    public static volatile boolean hasInternalAudio = false;

    private WindowManager wm;
    private LinearLayout rootRow;
    private FrameLayout bubbleView;
    private LinearLayout pillView;
    private TextView pillTitle;
    private TextView pillSub;
    private TextView pillActionBtn;
    private WindowManager.LayoutParams params;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean listening = new AtomicBoolean(false);

    private NativeFingerprinter fingerprinter;
    private MediaProjection mediaProjection;

    @Override
    public void onCreate() {
        super.onCreate();
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        fingerprinter = new NativeFingerprinter();
        executor.execute(() -> fingerprinter.loadFromAssets(getApplicationContext()));
        createNotificationChannel();
        isRunning = true;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START;

        if (ACTION_STOP.equals(action)) {
            stopSelf();
            return START_NOT_STICKY;
        }

        // Start foreground notification cleanly with appropriate service type
        boolean wantProjection = ACTION_ATTACH_PROJECTION.equals(action);
        startForegroundWithType(wantProjection);

        if (wantProjection && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            int resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED);
            Intent data = intent.getParcelableExtra(EXTRA_RESULT_DATA);
            if (resultCode == Activity.RESULT_OK && data != null) {
                try {
                    if (mediaProjection != null) mediaProjection.stop();
                    MediaProjectionManager mgr =
                        (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
                    mediaProjection = mgr.getMediaProjection(resultCode, data);
                    hasInternalAudio = mediaProjection != null;
                    Log.i(TAG, "Internal audio MediaProjection attached: " + hasInternalAudio);
                } catch (Exception e) {
                    hasInternalAudio = false;
                    Log.e(TAG, "Failed to attach MediaProjection", e);
                }
            }
        }

        if (rootRow == null && Settings.canDrawOverlays(this)) {
            addFloatingBubble();
            showPill(
                hasInternalAudio ? "Internal audio ready" : "Tap bubble to listen",
                hasInternalAudio ? "Open YouTube/Instagram & tap!" : "Uses microphone fallback",
                null,
                null
            );
        } else if (wantProjection && rootRow != null) {
            showPill(
                hasInternalAudio ? "Internal audio active" : "Mic mode active",
                "Play a video & tap bubble",
                null,
                null
            );
        }

        return START_STICKY;
    }

    private void startForegroundWithType(boolean includeProjection) {
        Notification notif = buildNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            int type = ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            if (includeProjection) {
                type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION;
            }
            startForeground(NOTIF_ID, notif, type);
        } else {
            startForeground(NOTIF_ID, notif);
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Pop-Up Shazam",
                NotificationManager.IMPORTANCE_LOW
            );
            ch.setDescription("Floating Shazam bubble over other apps");
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent openPi = PendingIntent.getActivity(
            this, 0, openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(this, FloatingShazamService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(
            this, 1, stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String sub = hasInternalAudio
            ? "Ready to listen to YouTube / Instagram audio"
            : "Tap floating bubble to identify songs";

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Pop-Up Shazam is active")
            .setContentText(sub)
            .setContentIntent(openPi)
            .setOngoing(true)
            .addAction(0, "Close Bubble", stopPi)
            .build();
    }

    private int dp(float v) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()
        ));
    }

    @SuppressLint("ClickableViewAccessibility")
    private void addFloatingBubble() {
        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;

        params = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.TOP | Gravity.START;
        params.x = dp(16);
        params.y = dp(180);

        rootRow = new LinearLayout(this);
        rootRow.setOrientation(LinearLayout.HORIZONTAL);
        rootRow.setGravity(Gravity.CENTER_VERTICAL);

        // Circular blue Shazam floating bubble
        bubbleView = new FrameLayout(this);
        GradientDrawable bg = new GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            new int[] {Color.parseColor("#00A2FF"), Color.parseColor("#0066FF")}
        );
        bg.setShape(GradientDrawable.OVAL);
        bg.setStroke(dp(3), Color.WHITE);
        bubbleView.setBackground(bg);
        bubbleView.setElevation(dp(8));

        ImageView icon = new ImageView(this);
        icon.setImageResource(R.mipmap.ic_launcher_foreground);
        icon.setScaleType(ImageView.ScaleType.CENTER_CROP);
        FrameLayout.LayoutParams iconLp = new FrameLayout.LayoutParams(dp(44), dp(44), Gravity.CENTER);
        bubbleView.addView(icon, iconLp);

        LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(dp(60), dp(60));
        rootRow.addView(bubbleView, bLp);

        // Expandable compact dark result pill
        pillView = new LinearLayout(this);
        pillView.setOrientation(LinearLayout.VERTICAL);
        pillView.setPadding(dp(14), dp(10), dp(14), dp(10));
        GradientDrawable pillBg = new GradientDrawable();
        pillBg.setColor(Color.parseColor("#EE14161E"));
        pillBg.setCornerRadius(dp(18));
        pillBg.setStroke(dp(1), Color.parseColor("#33FFFFFF"));
        pillView.setBackground(pillBg);
        pillView.setElevation(dp(8));
        pillView.setVisibility(View.GONE);

        LinearLayout headerRow = new LinearLayout(this);
        headerRow.setOrientation(LinearLayout.HORIZONTAL);
        headerRow.setGravity(Gravity.CENTER_VERTICAL);

        pillTitle = new TextView(this);
        pillTitle.setTextColor(Color.WHITE);
        pillTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        pillTitle.setTypeface(null, Typeface.BOLD);
        pillTitle.setSingleLine(true);
        pillTitle.setEllipsize(TextUtils.TruncateAt.END);
        pillTitle.setMaxWidth(dp(190));
        headerRow.addView(pillTitle, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        TextView closeX = new TextView(this);
        closeX.setText("  ✕");
        closeX.setTextColor(Color.parseColor("#9AA0A6"));
        closeX.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
        closeX.setOnClickListener(v -> pillView.setVisibility(View.GONE));
        headerRow.addView(closeX);

        pillView.addView(headerRow);

        pillSub = new TextView(this);
        pillSub.setTextColor(Color.parseColor("#C2C7D0"));
        pillSub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        pillSub.setSingleLine(true);
        pillSub.setEllipsize(TextUtils.TruncateAt.END);
        pillSub.setMaxWidth(dp(210));
        pillView.addView(pillSub);

        pillActionBtn = new TextView(this);
        pillActionBtn.setTextColor(Color.WHITE);
        pillActionBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        pillActionBtn.setTypeface(null, Typeface.BOLD);
        pillActionBtn.setPadding(dp(12), dp(5), dp(12), dp(5));
        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setColor(Color.parseColor("#FF0033"));
        btnBg.setCornerRadius(dp(99));
        pillActionBtn.setBackground(btnBg);
        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        btnLp.topMargin = dp(6);
        pillActionBtn.setVisibility(View.GONE);
        pillView.addView(pillActionBtn, btnLp);

        LinearLayout.LayoutParams pLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        pLp.leftMargin = dp(10);
        rootRow.addView(pillView, pLp);

        // Drag + tap + long-press-to-close on bubble
        bubbleView.setOnTouchListener(new View.OnTouchListener() {
            private int initX, initY;
            private float touchX, touchY;
            private long downTime;
            private boolean moved;

            @Override
            public boolean onTouch(View v, MotionEvent e) {
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        initX = params.x;
                        initY = params.y;
                        touchX = e.getRawX();
                        touchY = e.getRawY();
                        downTime = System.currentTimeMillis();
                        moved = false;
                        return true;

                    case MotionEvent.ACTION_MOVE:
                        int dx = (int) (e.getRawX() - touchX);
                        int dy = (int) (e.getRawY() - touchY);
                        if (Math.hypot(dx, dy) > dp(8)) {
                            moved = true;
                            params.x = Math.max(0, initX + dx);
                            params.y = Math.max(dp(24), initY + dy);
                            try {
                                wm.updateViewLayout(rootRow, params);
                            } catch (Exception ignored) {}
                        }
                        return true;

                    case MotionEvent.ACTION_UP:
                        long held = System.currentTimeMillis() - downTime;
                        if (!moved && held < 650) {
                            onBubbleTapped();
                        } else if (!moved && held >= 650) {
                            stopSelf();
                        } else {
                            DisplayMetrics dm = getResources().getDisplayMetrics();
                            params.x = (params.x < dm.widthPixels / 2) ? dp(10) : Math.max(dp(10), dm.widthPixels - dp(74));
                            try {
                                wm.updateViewLayout(rootRow, params);
                            } catch (Exception ignored) {}
                        }
                        return true;
                }
                return false;
            }
        });

        try {
            wm.addView(rootRow, params);
        } catch (Exception e) {
            Log.e(TAG, "Unable to attach overlay bubble", e);
        }
    }

    private void showPill(String title, String sub, @Nullable String btnText, @Nullable Runnable onBtn) {
        mainHandler.post(() -> {
            if (pillView == null) return;
            pillTitle.setText(title);
            pillSub.setText(sub);
            if (btnText != null && onBtn != null) {
                pillActionBtn.setText(btnText);
                pillActionBtn.setVisibility(View.VISIBLE);
                pillActionBtn.setOnClickListener(v -> onBtn.run());
            } else {
                pillActionBtn.setVisibility(View.GONE);
            }
            pillView.setVisibility(View.VISIBLE);
            try {
                wm.updateViewLayout(rootRow, params);
            } catch (Exception ignored) {}
        });
    }

    private void onBubbleTapped() {
        if (listening.get()) return;
        listening.set(true);

        boolean internalMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && mediaProjection != null;
        showPill(
            internalMode ? "Listening to app audio…" : "Listening via mic…",
            "Fast 3.5s acoustic scan",
            null,
            null
        );

        executor.execute(() -> {
            try {
                fingerprinter.loadFromAssets(getApplicationContext());
                float[] samples = internalMode
                    ? captureInternalAudio(3.5f)
                    : captureMicAudio(3.5f);

                if (samples == null || samples.length < 2048) {
                    showPill("No audio captured", "Check permission or volume", null, null);
                    return;
                }

                long t0 = System.currentTimeMillis();
                NativeFingerprinter.MatchResult match = fingerprinter.match(samples);
                long dt = System.currentTimeMillis() - t0;

                if (match != null) {
                    String ytQuery = URLEncoder.encode(
                        match.track.artist + " " + match.track.title,
                        StandardCharsets.UTF_8.name()
                    );
                    String ytUrl = "https://www.youtube.com/results?search_query=" + ytQuery;
                    showPill(
                        match.track.title,
                        match.track.artist + " · " + match.confidence + "% (" + dt + "ms)",
                        "▶ Open on YouTube",
                        () -> {
                            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(ytUrl));
                            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(i);
                        }
                    );
                } else {
                    showPill(
                        "No match in offline DB",
                        fingerprinter.getTrackCount() + " tracks indexed · " + dt + "ms",
                        "Open App",
                        () -> {
                            Intent i = new Intent(this, MainActivity.class);
                            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                            startActivity(i);
                        }
                    );
                }
            } catch (Exception e) {
                Log.e(TAG, "Recognition error", e);
                showPill("Capture error", e.getMessage() != null ? e.getMessage() : "Try mic mode", null, null);
            } finally {
                listening.set(false);
            }
        });
    }

    @SuppressLint("MissingPermission")
    private float[] captureInternalAudio(float durationSec) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || mediaProjection == null) return null;
        int sr = NativeFingerprinter.SAMPLE_RATE;
        int targetSamples = Math.round(sr * durationSec);
        int minBuf = AudioRecord.getMinBufferSize(
            sr, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
        );
        int bufSize = Math.max(minBuf * 2, 4096);

        AudioPlaybackCaptureConfiguration config = new AudioPlaybackCaptureConfiguration.Builder(mediaProjection)
            .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
            .addMatchingUsage(AudioAttributes.USAGE_GAME)
            .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
            .build();

        AudioFormat format = new AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setSampleRate(sr)
            .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
            .build();

        AudioRecord recorder = new AudioRecord.Builder()
            .setAudioFormat(format)
            .setBufferSizeInBytes(bufSize)
            .setAudioPlaybackCaptureConfig(config)
            .build();

        return readSamples(recorder, targetSamples);
    }

    @SuppressLint("MissingPermission")
    private float[] captureMicAudio(float durationSec) {
        int sr = NativeFingerprinter.SAMPLE_RATE;
        int targetSamples = Math.round(sr * durationSec);
        int minBuf = AudioRecord.getMinBufferSize(
            sr, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
        );
        int bufSize = Math.max(minBuf * 2, 4096);
        AudioRecord recorder = new AudioRecord(
            MediaRecorder.AudioSource.MIC,
            sr,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            bufSize
        );
        return readSamples(recorder, targetSamples);
    }

    private float[] readSamples(AudioRecord recorder, int targetSamples) {
        if (recorder.getState() != AudioRecord.STATE_INITIALIZED) {
            recorder.release();
            return null;
        }
        float[] out = new float[targetSamples];
        short[] tmp = new short[1024];
        int filled = 0;
        try {
            recorder.startRecording();
            long deadline = System.currentTimeMillis() + 5000;
            while (filled < targetSamples && System.currentTimeMillis() < deadline) {
                int read = recorder.read(tmp, 0, Math.min(tmp.length, targetSamples - filled));
                if (read <= 0) continue;
                for (int i = 0; i < read; i++) {
                    out[filled++] = tmp[i] / 32768f;
                }
            }
        } finally {
            try { recorder.stop(); } catch (Exception ignored) {}
            recorder.release();
        }
        return out;
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        hasInternalAudio = false;
        if (mediaProjection != null) {
            try { mediaProjection.stop(); } catch (Exception ignored) {}
            mediaProjection = null;
        }
        if (rootRow != null) {
            try { wm.removeView(rootRow); } catch (Exception ignored) {}
            rootRow = null;
        }
        executor.shutdownNow();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
