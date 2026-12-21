package com.local.shazamclone;

import android.Manifest;
import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.animation.ValueAnimator;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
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
import androidx.core.content.ContextCompat;
import org.json.JSONArray;
import org.json.JSONObject;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Reverse-engineered Shazam 17.3.0 Pop-up Shazam overlay service.
 * Faithfully recreates:
 * - view_floating_button.xml: circular blue orb with pulsing ripple ring while listening
 * - bg_floating_pill.xml + bg_floating_pill_close_left/right.xml: edge-aware expandable pill
 * - ic_dismiss.xml / ic_dismiss_hover.xml (#ff2255): bottom drag-to-dismiss target with haptic feedback
 * - Saves identified matches to SharedPreferences so My Shazam Tracks syncs when app opens
 * - Uses ONLY Display over other apps + Microphone (zero screen-recording permission!)
 */
public class FloatingShazamService extends Service {
    private static final String TAG = "FloatingShazamService";
    public static final String ACTION_START = "com.local.shazamclone.POPUP_START";
    public static final String ACTION_STOP = "com.local.shazamclone.POPUP_STOP";
    public static final String ACTION_LISTEN_NOW = "com.local.shazamclone.POPUP_LISTEN_NOW";
    public static final String PREFS_NAME = "shazam_clone_prefs";
    public static final String KEY_PENDING_MATCHES = "pending_matches_json";

    private static final String CHANNEL_ID = "shazam_popup_channel";
    private static final int NOTIF_ID = 7701;

    public static volatile boolean isRunning = false;

    private WindowManager wm;
    private LinearLayout rootRow;
    private FrameLayout bubbleContainer;
    private View rippleRing;
    private FrameLayout bubbleView;
    private LinearLayout pillView;
    private TextView pillTitle;
    private TextView pillSub;
    private TextView pillActionBtn;
    private TextView pillCloseBtn;
    private FrameLayout dismissTarget;
    private GradientDrawable dismissBg;

    private WindowManager.LayoutParams params;
    private WindowManager.LayoutParams dismissParams;
    private ObjectAnimator rippleAnim;
    private boolean snappedLeft = true;
    private boolean hoveringDismiss = false;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean listening = new AtomicBoolean(false);
    private NativeFingerprinter fingerprinter;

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

        if (!Settings.canDrawOverlays(this)) {
            Log.w(TAG, "Overlay permission missing; stopping.");
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            Log.w(TAG, "RECORD_AUDIO permission missing; stopping.");
            stopSelf();
            return START_NOT_STICKY;
        }

        try {
            Notification notif = buildNotification();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
            } else {
                startForeground(NOTIF_ID, notif);
            }
        } catch (Exception e) {
            Log.e(TAG, "startForeground failed safely", e);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (rootRow == null) {
            addDismissTarget();
            addFloatingBubble();
            showPill("Pop-up Shazam is on", "Tap bubble to identify music", null, null);
        }

        if (ACTION_LISTEN_NOW.equals(action)) {
            onBubbleTapped();
        }
        return START_STICKY;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID, "Pop-up Shazam", NotificationManager.IMPORTANCE_LOW
            );
            ch.setDescription("Show a persistent floating Shazam button on your phone");
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    private Notification buildNotification() {
        PendingIntent openPi = PendingIntent.getActivity(
            this, 0, new Intent(this, MainActivity.class),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Intent listenIntent = new Intent(this, FloatingShazamService.class).setAction(ACTION_LISTEN_NOW);
        PendingIntent listenPi = PendingIntent.getService(
            this, 1, listenIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Intent stopIntent = new Intent(this, FloatingShazamService.class).setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(
            this, 2, stopIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("Pop-up Shazam is on")
            .setContentText("Drag bubble to bottom × to close")
            .setContentIntent(openPi)
            .setOngoing(true)
            .addAction(0, "Shazam Now", listenPi)
            .addAction(0, "Close", stopPi)
            .build();
    }

    private int dp(float v) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()
        ));
    }

    private void vibrateShort(int ms) {
        try {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                v.vibrate(ms);
            }
        } catch (Exception ignored) {}
    }

    private Bitmap createBubbleEmblemBitmap(int sizePx) {
        Bitmap bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(Color.WHITE);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(sizePx * 0.135f);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);

        float cx = sizePx / 2f;
        float cy = sizePx / 2f;
        float r = sizePx * 0.2f;

        Path p1 = new Path();
        p1.addArc(new RectF(cx - r * 0.35f, cy - r * 1.45f, cx + r * 1.55f, cy + r * 0.45f), 205, 195);
        c.drawPath(p1, p);

        Path p2 = new Path();
        p2.addArc(new RectF(cx - r * 1.55f, cy - r * 0.45f, cx + r * 0.35f, cy + r * 1.45f), 25, 195);
        c.drawPath(p2, p);

        return bmp;
    }

    /** Matches Shazam ic_dismiss.xml (translucent white) -> ic_dismiss_hover.xml (#ff2255). */
    private void addDismissTarget() {
        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;

        dismissParams = new WindowManager.LayoutParams(
            dp(64), dp(64), type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        );
        dismissParams.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        dismissParams.y = dp(48);

        dismissTarget = new FrameLayout(this);
        dismissBg = new GradientDrawable();
        dismissBg.setShape(GradientDrawable.OVAL);
        dismissBg.setColor(Color.parseColor("#B31C1C1E"));
        dismissBg.setStroke(dp(2), Color.WHITE);
        dismissTarget.setBackground(dismissBg);

        TextView x = new TextView(this);
        x.setText("✕");
        x.setTextColor(Color.WHITE);
        x.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f);
        x.setGravity(Gravity.CENTER);
        dismissTarget.addView(x, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT
        ));
        dismissTarget.setVisibility(View.GONE);
        try { wm.addView(dismissTarget, dismissParams); } catch (Exception ignored) {}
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
        params.x = dp(10);
        params.y = dp(200);

        rootRow = new LinearLayout(this);
        rootRow.setOrientation(LinearLayout.HORIZONTAL);
        rootRow.setGravity(Gravity.CENTER_VERTICAL);

        // Bubble container with outer ripple ring (matching view_floating_button.xml colorRipple)
        bubbleContainer = new FrameLayout(this);
        rippleRing = new View(this);
        GradientDrawable rBg = new GradientDrawable();
        rBg.setShape(GradientDrawable.OVAL);
        rBg.setColor(Color.parseColor("#5500BBFF"));
        rippleRing.setBackground(rBg);
        rippleRing.setVisibility(View.INVISIBLE);
        bubbleContainer.addView(rippleRing, new FrameLayout.LayoutParams(dp(76), dp(76), Gravity.CENTER));

        bubbleView = new FrameLayout(this);
        GradientDrawable bg = new GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            new int[] {Color.parseColor("#00BBFF"), Color.parseColor("#0066FF")}
        );
        bg.setShape(GradientDrawable.OVAL);
        bg.setStroke(dp(3), Color.WHITE);
        bubbleView.setBackground(bg);
        bubbleView.setElevation(dp(10));

        ImageView icon = new ImageView(this);
        icon.setImageBitmap(createBubbleEmblemBitmap(dp(40)));
        bubbleView.addView(icon, new FrameLayout.LayoutParams(dp(40), dp(40), Gravity.CENTER));
        bubbleContainer.addView(bubbleView, new FrameLayout.LayoutParams(dp(60), dp(60), Gravity.CENTER));

        // Expandable pill (matching bg_floating_pill.xml + bg_floating_pill_close_left/right.xml)
        pillView = new LinearLayout(this);
        pillView.setOrientation(LinearLayout.HORIZONTAL);
        pillView.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable pillBg = new GradientDrawable();
        pillBg.setColor(Color.parseColor("#F2141720"));
        pillBg.setCornerRadius(dp(20));
        pillBg.setStroke(dp(1), Color.parseColor("#33FFFFFF"));
        pillView.setBackground(pillBg);
        pillView.setElevation(dp(10));
        pillView.setVisibility(View.GONE);

        LinearLayout textCol = new LinearLayout(this);
        textCol.setOrientation(LinearLayout.VERTICAL);
        textCol.setPadding(dp(14), dp(9), dp(12), dp(9));

        pillTitle = new TextView(this);
        pillTitle.setTextColor(Color.WHITE);
        pillTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        pillTitle.setTypeface(null, Typeface.BOLD);
        pillTitle.setSingleLine(true);
        pillTitle.setEllipsize(TextUtils.TruncateAt.END);
        pillTitle.setMaxWidth(dp(180));
        textCol.addView(pillTitle);

        pillSub = new TextView(this);
        pillSub.setTextColor(Color.parseColor("#C2C7D0"));
        pillSub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        pillSub.setSingleLine(true);
        pillSub.setEllipsize(TextUtils.TruncateAt.END);
        pillSub.setMaxWidth(dp(185));
        textCol.addView(pillSub);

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
            LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        btnLp.topMargin = dp(6);
        pillActionBtn.setVisibility(View.GONE);
        textCol.addView(pillActionBtn, btnLp);

        pillCloseBtn = new TextView(this);
        pillCloseBtn.setText("✕");
        pillCloseBtn.setTextColor(Color.parseColor("#C2C7D0"));
        pillCloseBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        pillCloseBtn.setGravity(Gravity.CENTER);
        pillCloseBtn.setPadding(dp(12), dp(14), dp(12), dp(14));
        pillCloseBtn.setOnClickListener(v -> pillView.setVisibility(View.GONE));

        pillView.addView(textCol);
        pillView.addView(pillCloseBtn);

        rebuildRowOrder();

        bubbleView.setOnTouchListener(new View.OnTouchListener() {
            private int initX, initY;
            private float touchX, touchY;
            private long downTime;
            private boolean moved;

            @Override
            public boolean onTouch(View v, MotionEvent e) {
                DisplayMetrics dm = getResources().getDisplayMetrics();
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        initX = params.x;
                        initY = params.y;
                        touchX = e.getRawX();
                        touchY = e.getRawY();
                        downTime = System.currentTimeMillis();
                        moved = false;
                        hoveringDismiss = false;
                        return true;

                    case MotionEvent.ACTION_MOVE:
                        int dx = (int) (e.getRawX() - touchX);
                        int dy = (int) (e.getRawY() - touchY);
                        if (Math.hypot(dx, dy) > dp(8)) {
                            moved = true;
                            if (dismissTarget != null && dismissTarget.getVisibility() != View.VISIBLE) {
                                dismissTarget.setVisibility(View.VISIBLE);
                            }
                            params.x = Math.max(0, initX + dx);
                            params.y = Math.max(dp(28), initY + dy);
                            try { wm.updateViewLayout(rootRow, params); } catch (Exception ignored) {}

                            // Check overlap with bottom-center dismiss circle (ic_dismiss_hover -> #ff2255)
                            float targetCx = dm.widthPixels / 2f;
                            float targetCy = dm.heightPixels - dp(80);
                            boolean near = Math.hypot(e.getRawX() - targetCx, e.getRawY() - targetCy) < dp(68);
                            if (near != hoveringDismiss) {
                                hoveringDismiss = near;
                                if (near) {
                                    vibrateShort(25);
                                    dismissBg.setColor(Color.parseColor("#FF2255"));
                                    dismissTarget.animate().scaleX(1.22f).scaleY(1.22f).setDuration(120).start();
                                } else {
                                    dismissBg.setColor(Color.parseColor("#B31C1C1E"));
                                    dismissTarget.animate().scaleX(1f).scaleY(1f).setDuration(120).start();
                                }
                            }
                        }
                        return true;

                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        if (dismissTarget != null) {
                            dismissTarget.setVisibility(View.GONE);
                            dismissTarget.setScaleX(1f);
                            dismissTarget.setScaleY(1f);
                            dismissBg.setColor(Color.parseColor("#B31C1C1E"));
                        }
                        if (moved && hoveringDismiss) {
                            vibrateShort(35);
                            stopSelf();
                            return true;
                        }
                        long held = System.currentTimeMillis() - downTime;
                        if (!moved && held < 650) {
                            onBubbleTapped();
                        } else if (!moved && held >= 650) {
                            vibrateShort(35);
                            stopSelf();
                        } else {
                            snappedLeft = (params.x + dp(38)) < dm.widthPixels / 2;
                            params.x = snappedLeft
                                ? dp(8)
                                : Math.max(dp(8), dm.widthPixels - dp(86));
                            rebuildRowOrder();
                            try { wm.updateViewLayout(rootRow, params); } catch (Exception ignored) {}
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
            stopSelf();
        }
    }

    /** Edge-aware pill layout matching bg_floating_pill_close_left.xml / _right.xml. */
    private void rebuildRowOrder() {
        if (rootRow == null || bubbleContainer == null || pillView == null) return;
        rootRow.removeAllViews();
        LinearLayout.LayoutParams pLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        if (snappedLeft) {
            pLp.leftMargin = dp(6);
            rootRow.addView(bubbleContainer, new LinearLayout.LayoutParams(dp(76), dp(76)));
            rootRow.addView(pillView, pLp);
        } else {
            pLp.rightMargin = dp(6);
            rootRow.addView(pillView, pLp);
            rootRow.addView(bubbleContainer, new LinearLayout.LayoutParams(dp(76), dp(76)));
        }
    }

    private void startRipple() {
        mainHandler.post(() -> {
            if (rippleRing == null) return;
            rippleRing.setVisibility(View.VISIBLE);
            if (rippleAnim != null) rippleAnim.cancel();
            rippleAnim = ObjectAnimator.ofPropertyValuesHolder(
                rippleRing,
                PropertyValuesHolder.ofFloat(View.SCALE_X, 0.85f, 1.32f),
                PropertyValuesHolder.ofFloat(View.SCALE_Y, 0.85f, 1.32f),
                PropertyValuesHolder.ofFloat(View.ALPHA, 0.9f, 0.0f)
            );
            rippleAnim.setDuration(1050);
            rippleAnim.setRepeatCount(ValueAnimator.INFINITE);
            rippleAnim.start();
        });
    }

    private void stopRipple() {
        mainHandler.post(() -> {
            if (rippleAnim != null) {
                rippleAnim.cancel();
                rippleAnim = null;
            }
            if (rippleRing != null) {
                rippleRing.setVisibility(View.INVISIBLE);
                rippleRing.setScaleX(1f);
                rippleRing.setScaleY(1f);
            }
        });
    }

    private void showPill(String title, String sub, @Nullable String btnText, @Nullable Runnable onBtn) {
        mainHandler.post(() -> {
            if (pillView == null || rootRow == null) return;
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
            try { wm.updateViewLayout(rootRow, params); } catch (Exception ignored) {}
        });
    }

    private void savePendingMatch(NativeFingerprinter.TrackMeta track) {
        try {
            SharedPreferences sp = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            String cur = sp.getString(KEY_PENDING_MATCHES, "[]");
            JSONArray arr = new JSONArray(cur);
            JSONObject obj = new JSONObject();
            obj.put("id", track.id);
            obj.put("title", track.title);
            obj.put("artist", track.artist);
            obj.put("timestamp", System.currentTimeMillis());
            arr.put(obj);
            sp.edit().putString(KEY_PENDING_MATCHES, arr.toString()).apply();
        } catch (Exception ignored) {}
    }

    private void onBubbleTapped() {
        if (listening.get()) return;
        listening.set(true);
        vibrateShort(15);
        startRipple();
        showPill("Listening for music…", "Tap ✕ to cancel", null, null);

        executor.execute(() -> {
            try {
                fingerprinter.loadFromAssets(getApplicationContext());
                float[] samples = captureMicAudio(3.5f);
                if (samples == null || samples.length < 2048) {
                    showPill("Mic unavailable", "Allow microphone permission", "Open App", this::openMainApp);
                    return;
                }

                double energy = 0;
                for (float s : samples) energy += s * s;
                double rms = Math.sqrt(energy / samples.length);
                if (rms < 0.004) {
                    showPill("Didn't catch that", "Turn up volume & tap again", "Try again", this::onBubbleTapped);
                    return;
                }

                long t0 = System.currentTimeMillis();
                NativeFingerprinter.MatchResult match = fingerprinter.match(samples);
                long dt = System.currentTimeMillis() - t0;

                if (match != null) {
                    vibrateShort(45);
                    savePendingMatch(match.track);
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
                        "No match found",
                        "Try again or search on YouTube",
                        "Try again",
                        this::onBubbleTapped
                    );
                }
            } catch (Exception e) {
                Log.e(TAG, "Recognition error", e);
                showPill("Scan error", "Tap bubble to try again", null, null);
            } finally {
                stopRipple();
                listening.set(false);
            }
        });
    }

    private void openMainApp() {
        Intent i = new Intent(this, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        startActivity(i);
    }

    @SuppressLint("MissingPermission")
    private float[] captureMicAudio(float durationSec) {
        int sr = NativeFingerprinter.SAMPLE_RATE;
        int targetSamples = Math.round(sr * durationSec);
        int minBuf = AudioRecord.getMinBufferSize(
            sr, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
        );
        if (minBuf <= 0) minBuf = 4096;
        int bufSize = Math.max(minBuf * 2, 4096);

        AudioRecord recorder = new AudioRecord(
            MediaRecorder.AudioSource.MIC, sr,
            AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufSize
        );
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
        stopRipple();
        if (dismissTarget != null) {
            try { wm.removeView(dismissTarget); } catch (Exception ignored) {}
            dismissTarget = null;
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
