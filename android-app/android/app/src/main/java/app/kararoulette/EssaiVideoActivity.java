package app.kararoulette;

import android.annotation.SuppressLint;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/**
 * Activité d'essai (#18) : affiche la page embarquée essai-video.html pour comparer
 * plusieurs façons de lire une vidéo YouTube sur la Bbox (téléphone et Android TV).
 * L'activité normale (MainActivity) n'est pas modifiée.
 * Des messages Toast et un texte natif expliquent ce qui se passe (diagnostic Bbox).
 */
public class EssaiVideoActivity extends AppCompatActivity {
    private static final String BASE = "https://karandomizer.netlify.app/";
    private static final long DELAI_PAGE_MS = 8000;
    private static final long DELAI_RETOUR_MS = 1000;

    private FrameLayout racine;
    private TextView texteChargement;
    private WebView webView;
    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;
    private boolean pageChargee = false;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable delaiPage = new Runnable() {
        @Override
        public void run() {
            if (pageChargee) return;
            toast("Essai vidéo : la page ne se charge pas");
            if (texteChargement != null) {
                texteChargement.setText("La page d'essai ne se charge pas. Appuie sur Retour.");
                texteChargement.setVisibility(View.VISIBLE);
            }
        }
    };

    private void toast(String message) {
        try {
            Toast.makeText(EssaiVideoActivity.this, message, Toast.LENGTH_LONG).show();
        } catch (Exception e) { /* rien */ }
    }

    private TextView texteErreur(String message) {
        TextView t = new TextView(this);
        t.setText(message);
        t.setTextColor(0xFFFFD23F);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 24);
        t.setGravity(Gravity.CENTER);
        t.setPadding(48, 28, 48, 28);
        t.setBackgroundColor(0xFF1A0616);
        return t;
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        toast("Essai vidéo : démarrage");
        try {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            getWindow().setBackgroundDrawable(new ColorDrawable(0xFF1A0616));
            immersif();

            racine = new FrameLayout(this);
            racine.setBackgroundColor(0xFF1A0616);

            // Texte derrière la WebView : si la page ne s'affiche jamais, on voit ce texte au lieu d'un écran noir.
            texteChargement = new TextView(this);
            texteChargement.setText("Chargement de l'essai…");
            texteChargement.setTextColor(0xFFFFD23F);
            texteChargement.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
            texteChargement.setGravity(Gravity.CENTER);
            racine.addView(texteChargement, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

            webView = new WebView(this);
            webView.setBackgroundColor(0xFF1A0616);
            webView.setVisibility(View.INVISIBLE);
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

                @Override
                public void onPageFinished(WebView view, String url) {
                    if (pageChargee) return;
                    pageChargee = true;
                    handler.removeCallbacks(delaiPage);
                    if (webView != null) webView.setVisibility(View.VISIBLE);
                    toast("Essai vidéo : page chargée");
                }

                @Override
                public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                    if (request == null || !request.isForMainFrame()) return;
                    CharSequence desc = error == null ? "" : error.getDescription();
                    toast("Essai vidéo : erreur de chargement : " + desc);
                    if (texteChargement != null) {
                        texteChargement.setText("La page d'essai ne se charge pas. Appuie sur Retour.");
                        texteChargement.setVisibility(View.VISIBLE);
                    }
                }

                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    toast("Essai vidéo : le moteur web s'est arrêté");
                    handler.removeCallbacks(delaiPage);
                    finish();
                    return true;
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

                @Override
                public boolean onConsoleMessage(ConsoleMessage msg) {
                    if (msg != null && msg.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                        toast("Erreur page : " + msg.message() + " (ligne " + msg.lineNumber() + ")");
                    }
                    return false;
                }
            });

            handler.postDelayed(delaiPage, DELAI_PAGE_MS);
            webView.loadDataWithBaseURL(BASE, lireAsset("essai-video.html"), "text/html", "utf-8", null);
        } catch (Throwable e) {
            String message = "Essai vidéo : erreur au démarrage : " + e;
            toast(message);
            try {
                FrameLayout secours = new FrameLayout(this);
                secours.setBackgroundColor(0xFF1A0616);
                TextView t = texteErreur(message);
                secours.addView(t, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                setContentView(secours);
            } catch (Throwable ignore) { /* rien de plus à faire */ }
        }
    }

    private void cacherPleinEcran() {
        if (customView == null) return;
        racine.removeView(customView);
        customView = null;
        if (webView != null) webView.setVisibility(View.VISIBLE);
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
        // Filet de sécurité : si la page ne répond pas sous 1 s, on ferme quand même.
        final Runnable fermer = new Runnable() {
            @Override
            public void run() {
                if (!isFinishing()) finish();
            }
        };
        handler.postDelayed(fermer, DELAI_RETOUR_MS);
        try {
            webView.evaluateJavascript("window.essaiRetour&&window.essaiRetour()", value -> {
                handler.removeCallbacks(fermer);
                // evaluateJavascript renvoie du JSON : true devient "true" (avec guillemets).
                if (value == null || !value.contains("true")) {
                    if (!isFinishing()) finish();
                }
            });
        } catch (Throwable e) {
            handler.removeCallbacks(fermer);
            finish();
        }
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
        handler.removeCallbacks(delaiPage);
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
