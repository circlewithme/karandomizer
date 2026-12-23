package app.kararoulette;

import android.annotation.SuppressLint;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.appcompat.app.AppCompatActivity;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/**
 * Activité d'essai (#18) : affiche la page embarquée essai-video.html pour comparer
 * plusieurs façons de lire une vidéo YouTube sur la Bbox (téléphone et Android TV).
 * L'activité normale (MainActivity) n'est pas modifiée.
 */
public class EssaiVideoActivity extends AppCompatActivity {
    private static final String BASE = "https://karandomizer.netlify.app/";

    private FrameLayout racine;
    private WebView webView;
    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setBackgroundDrawable(new ColorDrawable(0xFF1A0616));
        immersif();

        racine = new FrameLayout(this);
        racine.setBackgroundColor(0xFF1A0616);
        webView = new WebView(this);
        webView.setBackgroundColor(0xFF1A0616);
        racine.addView(webView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(racine);

        WebSettings reglages = webView.getSettings();
        reglages.setJavaScriptEnabled(true);
        reglages.setDomStorageEnabled(true);
        reglages.setMediaPlaybackRequiresUserGesture(false);
        reglages.setUserAgentString(reglages.getUserAgentString() + " KararouletteApp");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                String scheme = u.getScheme() == null ? "" : u.getScheme();
                if ("about".equals(scheme) || "data".equals(scheme) || "blob".equals(scheme)) return false;
                String h = u.getHost() == null ? "" : u.getHost();
                boolean dedans = h.equals("karandomizer.netlify.app")
                    || h.equals("youtube-nocookie.com") || h.endsWith(".youtube-nocookie.com")
                    || h.equals("youtube.com") || h.endsWith(".youtube.com")
                    || h.equals("googlevideo.com") || h.endsWith(".googlevideo.com");
                // Les autres liens ne s'ouvrent pas.
                return !dedans;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    if (customCallback != null) customCallback.onCustomViewHidden();
                    return;
                }
                customView = view;
                customCallback = callback;
                view.setBackgroundColor(0xFF000000);
                racine.addView(view, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                webView.setVisibility(View.GONE);
                immersif();
            }

            @Override
            public void onHideCustomView() {
                cacherPleinEcran();
            }
        });

        webView.loadDataWithBaseURL(BASE, lireAsset("essai-video.html"), "text/html", "utf-8", null);
    }

    private void cacherPleinEcran() {
        if (customView == null) return;
        racine.removeView(customView);
        customView = null;
        webView.setVisibility(View.VISIBLE);
        WebChromeClient.CustomViewCallback cb = customCallback;
        customCallback = null;
        if (cb != null) cb.onCustomViewHidden();
        immersif();
    }

    @Override
    public void onBackPressed() {
        if (customView != null) {
            cacherPleinEcran();
            return;
        }
        if (webView == null) {
            finish();
            return;
        }
        webView.evaluateJavascript("window.essaiRetour&&window.essaiRetour()", value -> {
            // evaluateJavascript renvoie du JSON : true devient "true" (avec guillemets).
            if (value == null || !value.contains("true")) finish();
        });
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            onBackPressed();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    private void immersif() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersif();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        immersif();
    }

    @Override
    protected void onDestroy() {
        if (customView != null) {
            racine.removeView(customView);
            customView = null;
            customCallback = null;
        }
        if (webView != null) {
            racine.removeAllViews();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private String lireAsset(String nom) {
        try (InputStream in = getAssets().open(nom)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] tampon = new byte[4096];
            int n;
            while ((n = in.read(tampon)) > 0) out.write(tampon, 0, n);
            return out.toString("UTF-8");
        } catch (Exception e) {
            return "<!doctype html><html lang='fr'><meta charset='utf-8'><body style='background:#23081d;color:#f6ebf2;font-family:sans-serif;padding:48px'><p>Fichier essai-video.html introuvable.</p></body></html>";
        }
    }
}
