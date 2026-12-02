package com.nightshift.syndicate;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Hosts the Nightshift Syndicate web game in a full-screen WebView. */
public class MainActivity extends Activity {
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#0D0F17"));
        getWindow().setNavigationBarColor(Color.parseColor("#0D0F17"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0D0F17"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // saves live in localStorage
        s.setAllowFileAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);  // lets the synthesized sound start
        s.setTextZoom(100);                    // keep the layout as designed regardless of system font size
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new NativeBridge(), "SyndicateNative");
        setContentView(web);

        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else web.loadUrl("file:///android_asset/www/index.html");
    }

    /** Exposed to the game as window.SyndicateNative. */
    private class NativeBridge {
        /** patternJson: JSON array of ms, alternating vibrate/pause, e.g. [90,60,260]. */
        @JavascriptInterface
        public void vibrate(String patternJson) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;
                String body = patternJson.replaceAll("[\\[\\]\\s]", "");
                if (body.isEmpty()) return;
                String[] parts = body.split(",");
                long[] timings = new long[parts.length + 1];   // leading 0 = start immediately
                for (int i = 0; i < parts.length; i++) timings[i + 1] = Math.max(0, Math.min(2000, Long.parseLong(parts[i])));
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
        // Close an open dialog first, but never a job that is still in progress; otherwise leave the app.
        web.evaluateJavascript(
            "(function(){var m=document.getElementById('modal');if(!m||m.classList.contains('hidden'))return 'none';" +
            "var S=window.Syndicate&&window.Syndicate.state;if(S&&S.op&&S.op.status==='active')return 'kept';" +
            "var b=document.querySelector('#modal [data-act=close],#modal [data-act=opclose]');if(b){b.click();}else{m.classList.add('hidden');}return 'closed';})()",
            value -> { if ("\"none\"".equals(value)) MainActivity.super.onBackPressed(); });
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.evaluateJavascript("window.SyndicateSound&&window.SyndicateSound.pause(true)", null);
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        web.evaluateJavascript("window.SyndicateSound&&window.SyndicateSound.pause(false)", null);
    }
}
