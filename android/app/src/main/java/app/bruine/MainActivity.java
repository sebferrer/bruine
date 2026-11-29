package app.bruine;

import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PlaybackPlugin.class);
        super.onCreate(savedInstanceState);

        // Le moteur audio (AudioWorklet) tourne dans le processus de rendu de la WebView.
        // On lui garde une priorité haute même quand l'appli n'est plus visible (écran éteint).
        // Capacitor, lui, ne met pas la WebView en pause en arrière-plan (préférence KeepRunning à true par défaut).
        WebView webView = getBridge().getWebView();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        }
    }
}
