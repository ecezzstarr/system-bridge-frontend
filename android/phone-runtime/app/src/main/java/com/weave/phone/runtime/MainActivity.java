package com.weave.phone.runtime;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.StatFs;
import android.graphics.Color;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String SITE = "https://weavingsystem.online";
    private final SecureRandom rng = new SecureRandom();
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final LocalHealth runtime = new LocalHealth();
    private byte[] proof;
    private TextView status;
    private Button request, start, stop;
    private boolean foreground, checking;
    private int foregroundVersion;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        // Intents can open this screen, but no intent data can request or start a task.
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        int padding = (int) (20 * getResources().getDisplayMetrics().density);
        content.setPadding(padding, padding, padding, padding);
        content.addView(text("Weave Phone Runtime", 26));
        content.addView(text("A Time · Phone setup rehearsal", 16));
        content.addView(text("Android ABI: " + String.join(", ", Build.SUPPORTED_ABIS)
            + "\nAvailable app storage: " + new StatFs(getFilesDir().getAbsolutePath()).getAvailableBytes() / 1_048_576 + " MiB", 15));
        content.addView(text("Administrations approves in Weave. You start it here. This profile reports only whether its local health rehearsal passed. It does not run the Weave server or use customer data.", 16));
        request = button(content, "Request Administrations approval", view -> requestApproval());
        start = button(content, "Verify and start", view -> accept());
        stop = button(content, "Stop local rehearsal", view -> {
            runtime.stop(); status.setText("Stopped. No production changes."); stop.setEnabled(false);
        });
        start.setEnabled(false);
        stop.setEnabled(false);
        status = text("No rehearsal started.", 16);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        content.addView(status);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.addView(content);
        scroll.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            }
            return insets;
        });
        setContentView(scroll);
    }

    private TextView text(String label, int size) {
        TextView view = new TextView(this);
        view.setText(label);
        view.setTextSize(size);
        view.setTextColor(Color.WHITE);
        view.setPadding(0, 0, 0, 18);
        return view;
    }
    private Button button(LinearLayout root, String label, View.OnClickListener listener) {
        Button button = new Button(this);
        button.setText(label);
        button.setOnClickListener(listener);
        root.addView(button);
        return button;
    }

    private void requestApproval() {
        runtime.stop(); stop.setEnabled(false);
        try {
            proof = new byte[32];
            rng.nextBytes(proof);
            String fingerprint = hex(MessageDigest.getInstance("SHA-256").digest(proof));
            start.setEnabled(true);
            status.setText("Approve the on-device rehearsal in Phone Setup Workshop, then return to this app.");
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(SITE + "/admin/phone-setup#runtime=" + fingerprint)));
        } catch (Exception e) {
            proof = null; start.setEnabled(false);
            status.setText("Could not open the approval page. Try again.");
        }
    }

    private void accept() {
        if (proof == null || checking || !foreground) return;
        int session = foregroundVersion;
        checking = true;
        request.setEnabled(false); start.setEnabled(false);
        String secret = hex(proof);
        status.setText("Checking the Administrations approval…");
        io.submit(() -> {
            boolean approved = false;
            try {
                JSONObject response = read(SITE + "/api/system/phone-runtime", "{\"action\":\"accept\",\"proof\":\"" + secret + "\"}");
                approved = LocalHealth.PROFILE.equals(response.optString("profile"))
                    && response.has("productionApproved") && !response.optBoolean("productionApproved", true);
            } catch (Exception ignored) {}
            boolean accepted = approved;
            runOnUiThread(() -> {
                if (isDestroyed()) return;
                if (!accepted) {
                    done("Not approved, already used, expired, or unavailable. Retry after approval or request a fresh setup.");
                    return;
                }
                proof = null;
                if (!foreground || session != foregroundVersion) { report(secret, false); done("Approval consumed while away. Request a new approval to start locally."); return; }
                try {
                    int port = runtime.start();
                    io.submit(() -> {
                        boolean healthy = selfCheck(port);
                        runOnUiThread(() -> {
                            if (isDestroyed()) return;
                            if (!foreground || session != foregroundVersion || !healthy) {
                                runtime.stop();
                                report(secret, false);
                                done("Local rehearsal did not complete. Nothing was deployed.");
                            } else {
                                stop.setEnabled(true);
                                report(secret, true);
                                done("Local health rehearsal passed. Keep this screen open to keep it running.");
                            }
                        });
                    });
                } catch (Exception ignored) { report(secret, false); done("Unable to start the local rehearsal."); }
            });
        });
    }

    private void report(String secret, boolean passed) {
        io.submit(() -> {
            String result = passed ? "healthy" : "not_completed";
            try {
                read(SITE + "/api/system/phone-runtime", "{\"action\":\"report\",\"proof\":\"" + secret + "\",\"result\":\"" + result + "\"}");
            } catch (Exception ignored) { /* The workshop will not show a receipt if none arrived. */ }
        });
    }

    private void done(String message) {
        checking = false;
        request.setEnabled(true);
        start.setEnabled(proof != null);
        status.setText(message);
    }

    private static boolean selfCheck(int port) {
        // Raw TCP only to this process's loopback listener. The app has no cleartext
        // network client or arbitrary destination; this verifies the in-app fixture.
        try (java.net.Socket s = new java.net.Socket()) {
            s.connect(new java.net.InetSocketAddress("127.0.0.1", port), 2000);
            s.setSoTimeout(2000);
            s.getOutputStream().write("GET /health HTTP/1.1\r\nHost: localhost\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
            String value = new String(bounded(s.getInputStream()), StandardCharsets.US_ASCII);
            return value.startsWith("HTTP/1.1 200 OK\r\n") && value.endsWith(LocalHealth.HEALTH);
        } catch (Exception ignored) { return false; }
    }

    private static JSONObject read(String address, String body) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(8000);
        try {
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setDoOutput(true);
            try (OutputStream o = connection.getOutputStream()) {
                o.write(body.getBytes(StandardCharsets.UTF_8));
            }
            if (connection.getResponseCode() != 200) return new JSONObject();
            try (InputStream i = connection.getInputStream()) {
                return new JSONObject(new String(bounded(i), StandardCharsets.UTF_8));
            }
        } finally { connection.disconnect(); }
    }

    private static byte[] bounded(InputStream input) throws Exception {
        ByteArrayOutputStream data = new ByteArrayOutputStream();
        byte[] buffer = new byte[512];
        for (int n; (n = input.read(buffer)) != -1;) {
            if (data.size() + n > 4096) throw new java.io.IOException("Unsupported response");
            data.write(buffer, 0, n);
        }
        return data.toByteArray();
    }

    private static String hex(byte[] bytes) {
        char[] digits = "0123456789abcdef".toCharArray();
        char[] out = new char[bytes.length * 2];
        for (int i=0; i<bytes.length; i++) { out[i*2]=digits[(bytes[i]>>4)&15]; out[i*2+1]=digits[bytes[i]&15]; }
        return new String(out);
    }

    @Override protected void onStart() { super.onStart(); foreground=true; }
    @Override protected void onStop() {
        foreground=false;
        foregroundVersion++;
        runtime.stop();
        if (stop.isEnabled()) status.setText("Local rehearsal stopped when the app left the foreground.");
        stop.setEnabled(false);
        super.onStop();
    }
    @Override protected void onDestroy() { runtime.stop(); io.shutdownNow(); proof=null; super.onDestroy(); }
}
