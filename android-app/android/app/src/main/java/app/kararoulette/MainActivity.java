package app.kararoulette;

import android.os.Bundle;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Les vidéos karaoké et l'extrait musical doivent pouvoir démarrer sans geste supplémentaire.
        WebSettings reglages = getBridge().getWebView().getSettings();
        reglages.setMediaPlaybackRequiresUserGesture(false);
    }
}
