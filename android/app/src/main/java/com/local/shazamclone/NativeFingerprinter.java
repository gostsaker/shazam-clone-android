package com.local.shazamclone;

import android.content.Context;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Fast on-device acoustic constellation fingerprinter (Avery Wang algorithm).
 * Matches 11.025 kHz mono PCM samples directly against assets/fingerprints.json
 * so the floating overlay bubble works instantaneously even while minimized over
 * Instagram, YouTube, or any other app.
 */
public class NativeFingerprinter {
    private static final String TAG = "NativeFingerprinter";
    public static final int SAMPLE_RATE = 11025;
    private static final int FFT_SIZE = 1024;
    private static final int HOP_SIZE = 256;
    private static final int HALF = FFT_SIZE / 2;
    private static final int[][] BANDS = {
        {10, 20}, {20, 40}, {40, 80}, {80, 160}, {160, 320}, {320, 500}
    };
    private static final int FAN_OUT = 5;
    private static final int MIN_DT = 2;
    private static final int MAX_DT = 64;

    public static class TrackMeta {
        public final String id;
        public final String title;
        public final String artist;
        public final float durationSec;

        TrackMeta(String id, String title, String artist, float durationSec) {
            this.id = id;
            this.title = title;
            this.artist = artist;
            this.durationSec = durationSec;
        }
    }

    public static class MatchResult {
        public final TrackMeta track;
        public final int score;
        public final int confidence;
        public final float matchedAtSec;
        public final int queryHashes;

        MatchResult(TrackMeta track, int score, int confidence, float matchedAtSec, int queryHashes) {
            this.track = track;
            this.score = score;
            this.confidence = confidence;
            this.matchedAtSec = matchedAtSec;
            this.queryHashes = queryHashes;
        }
    }

    private final int[] bitRev = new int[FFT_SIZE];
    private final float[] cosT = new float[HALF];
    private final float[] sinT = new float[HALF];
    private final float[] hann = new float[FFT_SIZE];

    private final List<TrackMeta> tracks = new ArrayList<>();
    // hash -> list of packed long: ((long) trackIdx << 32) | (anchorTime & 0xffffffffL)
    private final Map<Integer, List<Long>> index = new HashMap<>(65536);
    private boolean loaded = false;

    public NativeFingerprinter() {
        int bits = 10; // log2(1024)
        for (int i = 0; i < FFT_SIZE; i++) {
            int x = i, r = 0;
            for (int b = 0; b < bits; b++) {
                r = (r << 1) | (x & 1);
                x >>= 1;
            }
            bitRev[i] = r;
        }
        for (int i = 0; i < HALF; i++) {
            double a = (-2.0 * Math.PI * i) / FFT_SIZE;
            cosT[i] = (float) Math.cos(a);
            sinT[i] = (float) Math.sin(a);
        }
        for (int i = 0; i < FFT_SIZE; i++) {
            hann[i] = (float) (0.5 * (1.0 - Math.cos((2.0 * Math.PI * i) / (FFT_SIZE - 1))));
        }
    }

    public synchronized void loadFromAssets(Context ctx) {
        if (loaded) return;
        try (InputStream is = ctx.getAssets().open("public/fingerprints.json")) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = is.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            String jsonStr = new String(bos.toByteArray(), StandardCharsets.UTF_8);
            JSONObject root = new JSONObject(jsonStr);
            JSONArray arr = root.getJSONArray("tracks");
            tracks.clear();
            index.clear();

            for (int tIdx = 0; tIdx < arr.length(); tIdx++) {
                JSONObject obj = arr.getJSONObject(tIdx);
                tracks.add(new TrackMeta(
                    obj.getString("id"),
                    obj.getString("title"),
                    obj.getString("artist"),
                    (float) obj.optDouble("durationSec", 30.0)
                ));
                JSONArray h = obj.getJSONArray("h");
                int len = h.length();
                for (int i = 0; i + 1 < len; i += 2) {
                    int hash = h.getInt(i);
                    int anchorTime = h.getInt(i + 1);
                    List<Long> bucket = index.get(hash);
                    if (bucket == null) {
                        bucket = new ArrayList<>(2);
                        index.put(hash, bucket);
                    }
                    bucket.add((((long) tIdx) << 32) | (anchorTime & 0xffffffffL));
                }
            }
            loaded = true;
            Log.i(TAG, "Loaded " + tracks.size() + " tracks, " + index.size() + " unique hashes");
        } catch (Exception e) {
            Log.e(TAG, "Failed to load fingerprints.json", e);
        }
    }

    public int getTrackCount() {
        return tracks.size();
    }

    private void magSpec(float[] frame, float[] re, float[] im, float[] out) {
        for (int i = 0; i < FFT_SIZE; i++) {
            re[bitRev[i]] = frame[i] * hann[i];
            im[i] = 0f;
        }
        for (int len = 2; len <= FFT_SIZE; len <<= 1) {
            int h = len >> 1;
            int step = FFT_SIZE / len;
            for (int i = 0; i < FFT_SIZE; i += len) {
                int tw = 0;
                for (int j = 0; j < h; j++) {
                    float c = cosT[tw];
                    float s = sinT[tw];
                    int i1 = i + j;
                    int i2 = i1 + h;
                    float tRe = re[i2] * c - im[i2] * s;
                    float tIm = re[i2] * s + im[i2] * c;
                    re[i2] = re[i1] - tRe;
                    im[i2] = im[i1] - tIm;
                    re[i1] += tRe;
                    im[i1] += tIm;
                    tw += step;
                }
            }
        }
        for (int i = 0; i < HALF; i++) {
            out[i] = (float) Math.hypot(re[i], im[i]);
        }
    }

    public MatchResult match(float[] samples) {
        if (!loaded || tracks.isEmpty() || samples.length < FFT_SIZE * 2) return null;

        int frameCount = Math.max(0, (samples.length - FFT_SIZE) / HOP_SIZE + 1);
        float[] frame = new float[FFT_SIZE];
        float[] re = new float[FFT_SIZE];
        float[] im = new float[FFT_SIZE];
        float[] mag = new float[HALF];

        int[][] bBin = new int[BANDS.length][frameCount];
        float[][] bMag = new float[BANDS.length][frameCount];
        float[] fAvg = new float[frameCount];

        for (int t = 0; t < frameCount; t++) {
            System.arraycopy(samples, t * HOP_SIZE, frame, 0, FFT_SIZE);
            magSpec(frame, re, im, mag);
            float sp = 0f;
            for (int b = 0; b < BANDS.length; b++) {
                int lo = BANDS[b][0];
                int hi = BANDS[b][1];
                float mv = 0f;
                int mb = lo;
                for (int k = lo; k < hi; k++) {
                    if (mag[k] > mv) {
                        mv = mag[k];
                        mb = k;
                    }
                }
                bBin[b][t] = mb;
                bMag[b][t] = mv;
                sp += mv;
            }
            fAvg[t] = sp / BANDS.length;
        }

        float[] bMean = new float[BANDS.length];
        for (int b = 0; b < BANDS.length; b++) {
            float sum = 0f;
            for (int t = 0; t < frameCount; t++) sum += bMag[b][t];
            bMean[b] = frameCount > 0 ? sum / frameCount : 0f;
        }

        List<int[]> peaks = new ArrayList<>();
        for (int t = 1; t < frameCount - 1; t++) {
            float lt = fAvg[t] * 0.72f;
            for (int b = 0; b < BANDS.length; b++) {
                float v = bMag[b][t];
                if (v <= 1e-3f || v < Math.max(lt, bMean[b] * 1.15f)) continue;
                if (v >= bMag[b][t - 1] && v > bMag[b][t + 1]) {
                    peaks.add(new int[] {t, bBin[b][t]});
                }
            }
        }

        // Hash query peaks and vote on (trackIdx, delta)
        Map<Integer, Map<Integer, Integer>> hists = new HashMap<>();
        int qHashCount = 0;
        for (int i = 0; i < peaks.size(); i++) {
            int[] a = peaks.get(i);
            int paired = 0;
            for (int j = i + 1; j < peaks.size() && paired < FAN_OUT; j++) {
                int[] tgt = peaks.get(j);
                int dt = tgt[0] - a[0];
                if (dt < MIN_DT) continue;
                if (dt > MAX_DT) break;
                int hash = ((a[1] & 0x1ff) << 18) | ((tgt[1] & 0x1ff) << 9) | (dt & 0x1ff);
                qHashCount++;
                paired++;

                List<Long> bucket = index.get(hash);
                if (bucket == null) continue;
                for (long entry : bucket) {
                    int tIdx = (int) (entry >>> 32);
                    int dbTime = (int) (entry & 0xffffffffL);
                    int delta = dbTime - a[0];
                    Map<Integer, Integer> hist = hists.get(tIdx);
                    if (hist == null) {
                        hist = new HashMap<>();
                        hists.put(tIdx, hist);
                    }
                    Integer prev = hist.get(delta);
                    hist.put(delta, prev == null ? 1 : prev + 1);
                }
            }
        }

        int bestTrack = -1;
        int bestScore = 0;
        int secondScore = 0;
        int bestDelta = 0;

        for (Map.Entry<Integer, Map<Integer, Integer>> e : hists.entrySet()) {
            int tIdx = e.getKey();
            Map<Integer, Integer> hist = e.getValue();
            int localBest = 0;
            int localDelta = 0;
            for (int delta : hist.keySet()) {
                int s = getCount(hist, delta - 1) + getCount(hist, delta) + getCount(hist, delta + 1);
                if (s > localBest) {
                    localBest = s;
                    localDelta = delta;
                }
            }
            if (localBest > bestScore) {
                secondScore = bestScore;
                bestScore = localBest;
                bestTrack = tIdx;
                bestDelta = localDelta;
            } else if (localBest > secondScore) {
                secondScore = localBest;
            }
        }

        if (bestTrack < 0 || bestScore < 4) return null;

        float ratio = Math.min(1f, (bestScore / Math.max(3f, secondScore * 1.15f)) * 0.55f);
        float abs = Math.min(1f, bestScore / 28f);
        int conf = Math.max(15, Math.min(99, Math.round(ratio * 45f + abs * 54f)));
        float matchedSec = Math.max(0f, bestDelta * ((float) HOP_SIZE / SAMPLE_RATE));
        return new MatchResult(tracks.get(bestTrack), bestScore, conf, matchedSec, qHashCount);
    }

    private int getCount(Map<Integer, Integer> m, int k) {
        Integer v = m.get(k);
        return v == null ? 0 : v;
    }
}
