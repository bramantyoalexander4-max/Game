package com.warcouncil.game;

import android.app.Activity;
import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Hosts the War Council web game in a full-screen WebView. Saves stay in the WebView's localStorage. */
public class MainActivity extends Activity {
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                 // the save game lives in localStorage
        s.setAllowFileAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false); // battle sound effects
        s.setTextZoom(100);                           // keep the layout as designed
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new NativeBridge(), "WarNative");
        setContentView(web);

        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else web.loadUrl("file:///android_asset/www/index.html");
    }

    /** Exposed to the game as window.WarNative. */
    private class NativeBridge {
        /** patternJson: JSON array of ms, alternating vibrate/pause, e.g. [60,40,120]. */
        @JavascriptInterface
        public void vibrate(String patternJson) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;
                String body = patternJson.replaceAll("[\\[\\]\\s]", "");
                if (body.isEmpty()) return;
                String[] parts = body.split(",");
                long[] timings = new long[parts.length + 1];   // leading 0 = start at once
                for (int i = 0; i < parts.length; i++) timings[i + 1] = Math.max(0, Math.min(1000, Long.parseLong(parts[i])));
                if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(timings, -1));
                else v.vibrate(timings, -1);
            } catch (Exception ignored) { }
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    public void onBackPressed() {
        // Back skips a battle that is playing; otherwise it leaves the app (the game is saved every turn).
        web.evaluateJavascript(
            "(function(){var b=document.getElementById('skip');if(b){b.click();return 'skipped';}return 'none';})()",
            value -> { if (!"\"skipped\"".equals(value)) MainActivity.super.onBackPressed(); });
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }
}
