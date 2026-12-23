package app.kararoulette;

import android.annotation.SuppressLint;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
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
import java.util.ArrayList;

/**
 * Activité d'essai (#18) : affiche la page embarquée essai-video.html pour comparer
 * plusieurs façons de lire une vidéo YouTube sur la Bbox (téléphone et Android TV).
 * L'activité normale (MainActivity) n'est pas modifiée.
 * Des messages Toast et un texte natif expliquent ce qui se passe (diagnostic Bbox).
 */
public class EssaiVideoActivity extends AppCompatActivity {
    private static final String BASE = "https://karandomizer.netlify.app/";
    private static final String APERCU_HOST = "deploy-preview-110--karandomizer.netlify.app";
    private static final String APERCU_ICONE = "https://deploy-preview-110--karandomizer.netlify.app/icon.svg";
    private static final String APERCU_PAGE = "https://deploy-preview-110--karandomizer.netlify.app/?tv=1";
    private static final long DELAI_PAGE_MS = 8000;
    private static final long DELAI_RETOUR_MS = 1000;
    private static final long DELAI_TRIPLE_RETOUR_MS = 1500;
    private static final long DELAI_APPUI_LONG_MS = 800;

    private FrameLayout racine;
    private TextView texteChargement;
    private WebView webView;
    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;
    private boolean pageChargee = false;
    private volatile String apercuJson = null;
    private volatile boolean injecter = false;
    private volatile boolean attendreCopie = false;
    private long appuiRetour = 0;
    private final ArrayList<Long> retours = new ArrayList<>();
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

    /** Appelé par la page d'essai (bouton F) : ouvre l'aperçu #110 avec la mémoire du site. */
    private class Pont {
        @JavascriptInterface
        public void ouvrirApercu(String json) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (webView == null) return;
                        String u = webView.getUrl();
                        // Le pont n'agit que depuis la page d'essai (pas depuis l'aperçu ni un autre site).
                        if (u == null || !u.startsWith(BASE)) return;
                        apercuJson = json;
                        injecter = true;
                        attendreCopie = false;
                        webView.setVisibility(View.VISIBLE);
                        // Petite ressource de la même origine que l'aperçu, sans app.js : on écrit la mémoire du site
                        // AVANT que l'appli de l'aperçu ne démarre et n'écrase la copie.
                        webView.loadUrl(APERCU_ICONE);
                    } catch (Throwable e) {
                        toast("Essai vidéo : erreur : " + e);
                    }
                }
            });
        }
    }

    private static String hote(String url) {
        try {
            Uri u = Uri.parse(url);
            String h = u.getHost();
            return h == null ? "" : h;
        } catch (Exception e) {
            return "";
        }
    }

    private static boolean estApercu(String url) {
        String h = hote(url);
        return h.endsWith("--karandomizer.netlify.app");
    }

    private void injecterMemoire() {
        if (webView == null) return;
        try {
            StringBuilder js = new StringBuilder("(function(){try{");
            if (apercuJson != null && apercuJson.length() > 0) {
                org.json.JSONObject o = new org.json.JSONObject(apercuJson);
                String songs = o.isNull("songs") ? null : o.optString("songs", null);
                String yt2 = o.isNull("yt2") ? null : o.optString("yt2", null);
                if (songs != null) js.append("localStorage.setItem('karaoke-songs',").append(org.json.JSONObject.quote(songs)).append(");");
                if (yt2 != null) js.append("localStorage.setItem('karaoke-yt2',").append(org.json.JSONObject.quote(yt2)).append(");");
            }
            js.append("return 'ok';}catch(e){return 'err:'+(e&&e.message||e);}})()");
            webView.evaluateJavascript(js.toString(), value -> {
                injecter = false;
                boolean ok = value != null && value.contains("ok") && !value.contains("err");
                if (!ok) toast("Essai : copie des chansons impossible");
                attendreCopie = ok;
                try {
                    if (webView != null) webView.loadUrl(APERCU_PAGE);
                } catch (Throwable e) {
                    toast("Essai vidéo : erreur : " + e);
                }
            });
        } catch (Throwable e) {
            injecter = false;
            toast("Essai : copie des chansons impossible");
            try { if (webView != null) webView.loadUrl(APERCU_PAGE); } catch (Throwable ignore) { /* rien */ }
        }
    }

    private void compterChansons() {
        try {
            if (webView == null) return;
            webView.evaluateJavascript("Object.keys(JSON.parse(localStorage.getItem('karaoke-songs')||'{}')).length", value -> {
                String n = value == null ? "0" : value.replace("\"", "").trim();
                toast("Essai : " + n + " chansons copiées");
            });
        } catch (Throwable e) { /* rien */ }
    }

    private void envoyerEchap() {
        try {
            if (webView == null) return;
            webView.evaluateJavascript("(function(){var t=document.activeElement||document.body;t.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',keyCode:27,which:27,bubbles:true,cancelable:true}));})()", null);
        } catch (Throwable e) { /* rien */ }
    }

    private void retourMenuEssai() {
        injecter = false;
        attendreCopie = false;
        try {
            if (webView != null) {
                webView.setVisibility(View.VISIBLE);
                webView.loadDataWithBaseURL(BASE, lireAsset("essai-video.html"), "text/html", "utf-8", null);
            }
        } catch (Throwable e) {
            toast("Essai vidéo : erreur : " + e);
        }
    }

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
            immersif();
            webView.addJavascriptInterface(new Pont(), "EssaiNatif");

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
                    boolean dedans = h.equals("karandomizer.netlify.app") || h.equals(APERCU_HOST)
                        || h.equals("youtube-nocookie.com") || h.endsWith(".youtube-nocookie.com")
                        || h.equals("youtube.com") || h.endsWith(".youtube.com")
                        || h.equals("googlevideo.com") || h.endsWith(".googlevideo.com")
                        || h.equals("www.gstatic.com")
                        || h.equals("fonts.googleapis.com") || h.equals("fonts.gstatic.com")
                        || h.equals("i.ytimg.com") || h.endsWith(".ytimg.com")
                        || h.endsWith(".mzstatic.com")
                        || h.endsWith(".dzcdn.net")
                        || h.equals("api.deezer.com") || h.equals("itunes.apple.com");
                    // Les autres liens ne s'ouvrent pas.
                    return !dedans;
                }

                @Override
                public void onPageFinished(WebView view, String url) {
                    String h = hote(url);
                    if (injecter && APERCU_HOST.equals(h) && url != null && url.contains("icon.svg")) {
                        injecterMemoire();
                        return;
                    }
                    if (attendreCopie && APERCU_HOST.equals(h)) {
                        attendreCopie = false;
                        compterChansons();
                    }
                    if (!pageChargee) {
                        pageChargee = true;
                        handler.removeCallbacks(delaiPage);
                        toast("Essai vidéo : page chargée");
                    }
                    if (webView != null) webView.setVisibility(View.VISIBLE);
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
                    if (msg == null || msg.messageLevel() != ConsoleMessage.MessageLevel.ERROR) return false;
                    String m = msg.message() == null ? "" : msg.message();
                    // Le tiroir Netlify des aperçus (app.netlify.com) est bloqué par notre CSP : normal, sans effet.
                    if (m.contains("app.netlify.com")) return false;
                    // Les erreurs de la page d'essai seulement (pas celles de l'aperçu ni d'une autre page).
                    String u = null;
                    try { u = webView == null ? null : webView.getUrl(); } catch (Throwable e) { u = null; }
                    if (u != null && estApercu(u)) return false;
                    toast("Erreur page : " + m + " (ligne " + msg.lineNumber() + ")");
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
        String url = null;
        try { url = webView.getUrl(); } catch (Throwable e) { url = null; }
        if (url != null && estApercu(url)) {
            // Sur l'aperçu : Échap à la page (comme Retour en mode télé) ; 3 appuis en moins de 1,5 s ramènent au menu d'essai.
            long now = SystemClock.uptimeMillis();
            retours.add(now);
            while (!retours.isEmpty() && now - retours.get(0) > DELAI_TRIPLE_RETOUR_MS) retours.remove(0);
            if (retours.size() >= 3) {
                retours.clear();
                retourMenuEssai();
            } else {
                envoyerEchap();
            }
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
            if (event.getRepeatCount() == 0) {
                appuiRetour = SystemClock.uptimeMillis();
                onBackPressed();
            } else {
                String url = null;
                try { url = webView == null ? null : webView.getUrl(); } catch (Throwable e) { url = null; }
                if (url != null && estApercu(url) && appuiRetour != Long.MAX_VALUE && SystemClock.uptimeMillis() - appuiRetour > DELAI_APPUI_LONG_MS) {
                    appuiRetour = Long.MAX_VALUE;
                    retourMenuEssai();
                }
            }
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    private void immersif() {
        try {
            android.view.Window w = getWindow();
            View decor = w.getDecorView(); // force la création de la DecorView
            androidx.core.view.WindowCompat.setDecorFitsSystemWindows(w, false);
            androidx.core.view.WindowInsetsControllerCompat c = androidx.core.view.WindowCompat.getInsetsController(w, decor);
            c.hide(androidx.core.view.WindowInsetsCompat.Type.systemBars());
            c.setSystemBarsBehavior(androidx.core.view.WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        } catch (Throwable t) { /* le plein écran système n'est pas indispensable à l'essai */ }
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
