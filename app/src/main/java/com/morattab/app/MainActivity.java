package com.morattab.app;

import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.*;
import androidx.appcompat.app.AppCompatActivity;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.*;
import android.widget.Toast;
import java.io.OutputStream;

public class MainActivity extends AppCompatActivity {
    // بصمة، ولو مش متاحة رمز قفل الجهاز
    private static final int AUTH = BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
    private SharedPreferences prefs;
    private LinearLayout lock;
    private TextView reason;
    private Button open;
    private BiometricPrompt prompt;
    private AlertDialog dialog;
    private boolean locked, autoAsked, asking;
    private Boolean wanted;          // طلب تفعيل/إيقاف القفل
    private Uri[] heldFile;           // ملف مستني فتح القفل
    private boolean hasHeldFile;
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private byte[] pending;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("security", MODE_PRIVATE);
        locked = prefs.getBoolean("lock", false);
        secure(locked);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#111111"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        web.addJavascriptInterface(this, "Android");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsAlert(WebView v, String url, String msg, JsResult r) { return ask(msg, r, false); }
            @Override public boolean onJsConfirm(WebView v, String url, String msg, JsResult r) { return ask(msg, r, true); }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picker != null) picker.onReceiveValue(null);
                picker = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                startActivityForResult(i, 1);
                return true;
            }
        });
        FrameLayout root = new FrameLayout(this);
        root.addView(web);
        buildLock();
        root.addView(lock);
        setContentView(root);
        applyColors();
        prompt = new BiometricPrompt(this, ContextCompat.getMainExecutor(this), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                asking = false;
                if (wanted != null) {
                    prefs.edit().putBoolean("lock", wanted).apply();
                    secure(wanted);
                    wanted = null;
                    syncSwitch();
                }
                locked = false;
                showLock();
                deliverFile();
            }
            @Override public void onAuthenticationError(int code, CharSequence msg) {
                asking = false;
                wanted = null;
                syncSwitch();
                reason.setText(msg);
            }
        });
        showLock();
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override protected void onPostResume() {
        super.onPostResume();
        if (locked && !autoAsked) { autoAsked = true; authenticate(); }
    }

    @Override protected void onStop() {
        super.onStop();
        if (prefs.getBoolean("lock", false)) {
            locked = true;
            if (!asking) autoAsked = false;
            if (dialog != null) dialog.cancel();
            showLock();
        }
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (locked) moveTaskToBack(true); else if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    private boolean ask(String msg, JsResult r, boolean confirm) {
        if (locked) { r.cancel(); return true; }
        AlertDialog.Builder b = new AlertDialog.Builder(this, dialogStyle()).setMessage(msg)
                .setPositiveButton("موافق", (d, w) -> r.confirm()).setOnCancelListener(d -> r.cancel());
        if (confirm) b.setNegativeButton("إلغاء", (d, w) -> r.cancel());
        dialog = b.show();
        return true;
    }

    private void secure(boolean on) {
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    // ألوان الثيم المختار للأجزاء اللي برا الويب
    @JavascriptInterface public void paint(String head, String bg, String card, String accent, String onAccent, boolean light) {
        prefs.edit().putString("head", head).putString("bg", bg).putString("card", card)
                .putString("accent", accent).putString("onAccent", onAccent).putBoolean("light", light).apply();
        runOnUiThread(this::applyColors);
    }

    private int color(String key, String fallback) {
        return Color.parseColor(prefs.getString(key, fallback));
    }

    private int dialogStyle() {
        return prefs.getBoolean("light", false) ? android.R.style.Theme_DeviceDefault_Light_Dialog_Alert
                : android.R.style.Theme_DeviceDefault_Dialog_Alert;
    }

    @SuppressWarnings("deprecation")
    private void applyColors() {
        boolean light = prefs.getBoolean("light", false);
        getWindow().setStatusBarColor(color("head", "#111111"));
        // أندرويد 7 مبيدعمش أيقونات غامقة في الشريط السفلي
        getWindow().setNavigationBarColor(android.os.Build.VERSION.SDK_INT >= 26 ? color("card", "#1C1C1C") : Color.BLACK);
        getWindow().getDecorView().setSystemUiVisibility(light
                ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
        web.setBackgroundColor(color("bg", "#111111"));
        lock.setBackgroundColor(color("bg", "#111111"));
        open.setBackgroundColor(color("accent", "#F5B400"));
        open.setTextColor(color("onAccent", "#111111"));
    }

    private void buildLock() {
        lock = new LinearLayout(this);
        lock.setOrientation(LinearLayout.VERTICAL);
        lock.setGravity(Gravity.CENTER);
        lock.setBackgroundColor(Color.parseColor("#111111"));
        lock.setClickable(true);
        int pad = (int) (24 * getResources().getDisplayMetrics().density);
        lock.setPadding(pad, pad, pad, pad);
        ImageView logo = new ImageView(this);
        try { logo.setImageBitmap(android.graphics.BitmapFactory.decodeStream(getAssets().open("logo.png"))); } catch (java.io.IOException ignored) { }
        lock.addView(logo, new LinearLayout.LayoutParams(pad * 7, pad * 7));
        reason = new TextView(this);
        reason.setTextColor(Color.parseColor("#AAAAAA"));
        reason.setGravity(Gravity.CENTER);
        reason.setPadding(0, pad, 0, pad);
        lock.addView(reason);
        open = new Button(this);
        open.setText("افتح القفل");
        open.setTextColor(Color.parseColor("#111111"));
        open.setBackgroundColor(Color.parseColor("#F5B400"));
        open.setOnClickListener(v -> authenticate());
        lock.addView(open, new LinearLayout.LayoutParams(pad * 8, pad * 2));
    }

    private void showLock() {
        lock.setVisibility(locked ? View.VISIBLE : View.GONE);
        web.setVisibility(locked ? View.INVISIBLE : View.VISIBLE);
    }

    private void authenticate() {
        if (asking) return;
        int status = BiometricManager.from(this).canAuthenticate(AUTH);
        if (status != BiometricManager.BIOMETRIC_SUCCESS) {
            String why = status == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED
                    ? "مفيش بصمة أو رمز قفل متسجل على الموبايل. سجلهم من الإعدادات وارجع."
                    : "المصادقة مش متاحة على الجهاز دلوقتي.";
            wanted = null;
            syncSwitch();
            reason.setText(why);
            if (locked) {
                if (status == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) {
                    dialog = new AlertDialog.Builder(this, dialogStyle()).setMessage(why)
                            .setPositiveButton("فتح الإعدادات", (d, w) -> startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS)))
                            .setNegativeButton("إغلاق", null).show();
                }
            } else Toast.makeText(this, why, Toast.LENGTH_LONG).show();
            return;
        }
        asking = true;
        reason.setText("التطبيق مقفول");
        prompt.authenticate(new BiometricPrompt.PromptInfo.Builder()
                .setTitle("المرتب").setSubtitle("أكد هويتك بالبصمة أو رمز الجهاز")
                .setAllowedAuthenticators(AUTH).build());
    }

    private void syncSwitch() {
        web.evaluateJavascript("window.lockState&&lockState(" + prefs.getBoolean("lock", false) + ")", null);
    }

    private void deliverFile() {
        if (hasHeldFile && picker != null) { picker.onReceiveValue(heldFile); picker = null; }
        hasHeldFile = false;
        heldFile = null;
    }

    @JavascriptInterface public boolean lockEnabled() { return prefs.getBoolean("lock", false); }

    @JavascriptInterface public void setLock(boolean on) {
        runOnUiThread(() -> { if (!locked && !asking) { wanted = on; authenticate(); } });
    }

    // يحفظ ملف Excel أو النسخة الاحتياطية في المكان اللي المستخدم يختاره
    @JavascriptInterface public void save(String name, String data, String mime) {
        runOnUiThread(() -> {
            pending = Base64.decode(data, Base64.DEFAULT);
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(mime).putExtra(Intent.EXTRA_TITLE, name);
            startActivityForResult(i, 2);
        });
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        Uri uri = res == RESULT_OK && data != null ? data.getData() : null;
        if (req == 1 && picker != null) {
            heldFile = uri == null ? null : new Uri[]{uri};
            hasHeldFile = true;
            if (!locked) deliverFile();
        } else if (req == 2 && uri != null && pending != null) {
            try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                out.write(pending);
                Toast.makeText(this, "تم حفظ الملف", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "فشل حفظ الملف", Toast.LENGTH_LONG).show();
            }
        }
    }
}
