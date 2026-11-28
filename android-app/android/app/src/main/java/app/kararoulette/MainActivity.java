package app.kararoulette;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    private static final String SITE = "https://karandomizer.netlify.app";

    // Sites qui doivent rester dans l'application (le site lui-même, la connexion, la vidéo).
    private static boolean interne(Uri u) {
        String h = u.getHost() == null ? "" : u.getHost();
        return "https".equals(u.getScheme()) && (h.endsWith(".netlify.app") || h.endsWith(".firebaseapp.com")
            || h.equals("accounts.google.com") || h.endsWith(".youtube-nocookie.com") || h.endsWith(".youtube.com"));
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        final Bridge pont = getBridge();
        WebView vue = pont.getWebView();
        // Les vidéos karaoké et l'extrait musical doivent pouvoir démarrer sans geste supplémentaire.
        WebSettings reglages = vue.getSettings();
        reglages.setMediaPlaybackRequiresUserGesture(false);
        pont.setWebViewClient(new BridgeWebViewClient(pont) {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (interne(u) || "data".equals(u.getScheme()) || "blob".equals(u.getScheme())) return false;
                // Autre site : navigateur. On affiche l'adresse pour comprendre ce qui s'ouvre.
                Toast.makeText(MainActivity.this, "Ouverture : " + u, Toast.LENGTH_LONG).show();
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                return true;
            }
        });
        // Capacitor charge déjà le site (server.url) : le recharger ici faisait démarrer la page deux fois.
        // On ne le fait qu'en secours, si rien ne s'est affiché au bout de 5 secondes.
        vue.postDelayed(() -> {
            String u = vue.getUrl();
            if (u == null || u.startsWith("about:")) vue.loadUrl(SITE);
        }, 5000);
    }
}
