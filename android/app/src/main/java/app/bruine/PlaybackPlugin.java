package app.bruine;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Pont entre l'appli web et le service de lecture (PlaybackService).
 * Côté JS : src/app/core/native-playback.ts.
 */
@CapacitorPlugin(name = "Playback")
public class PlaybackPlugin extends Plugin {

    private static PlaybackPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) instance = null;
    }

    /** Appelé par le service : un bouton de la notification, du casque ou de l'écran verrouillé. */
    static void emitAction(String action) {
        PlaybackPlugin plugin = instance;
        if (plugin == null) return;
        JSObject data = new JSObject();
        data.put("action", action);
        plugin.notifyListeners("action", data, true);
    }

    @PluginMethod
    public void start(PluginCall call) {
        try {
            ContextCompat.startForegroundService(getContext(), intentFrom(call, PlaybackService.ACTION_START));
            call.resolve();
        } catch (Exception e) {
            // Android 12+ refuse de démarrer un service au premier plan depuis l'arrière-plan
            call.reject("Impossible de démarrer la lecture en arrière-plan", e);
        }
    }

    @PluginMethod
    public void update(PluginCall call) {
        if (!PlaybackService.running) {
            call.resolve();
            return;
        }
        try {
            getContext().startService(intentFrom(call, PlaybackService.ACTION_UPDATE));
            call.resolve();
        } catch (Exception e) {
            call.reject("Mise à jour de la notification impossible", e);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), PlaybackService.class));
        call.resolve();
    }

    @PluginMethod
    public void batteryStatus(PluginCall call) {
        Context context = getContext();
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        boolean ignoring = pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName());
        JSObject result = new JSObject();
        result.put("ignoringOptimizations", ignoring);
        result.put("manufacturer", Build.MANUFACTURER);
        call.resolve(result);
    }

    /**
     * Ouvre la liste des applis soumises à l'optimisation de batterie. On n'utilise pas la demande directe
     * (REQUEST_IGNORE_BATTERY_OPTIMIZATIONS), encadrée par le Play Store.
     */
    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        Context context = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception e) {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        }
        call.resolve();
    }

    private Intent intentFrom(PluginCall call, String action) {
        Intent intent = new Intent(getContext(), PlaybackService.class);
        intent.setAction(action);
        intent.putExtra(PlaybackService.EXTRA_TITLE, call.getString("title", "Bruine"));
        intent.putExtra(PlaybackService.EXTRA_SUBTITLE, call.getString("subtitle", "Bruine"));
        intent.putExtra(PlaybackService.EXTRA_PLAYING, Boolean.TRUE.equals(call.getBoolean("playing", true)));
        Double endsAt = call.getDouble("endsAt");
        intent.putExtra(PlaybackService.EXTRA_ENDS_AT, endsAt == null ? 0L : endsAt.longValue());
        // Libellés de la notification, dans la langue choisie dans l'appli
        JSObject labels = call.getObject("labels");
        if (labels != null) {
            intent.putExtra(PlaybackService.EXTRA_LABEL_PLAY, labels.getString("play"));
            intent.putExtra(PlaybackService.EXTRA_LABEL_PAUSE, labels.getString("pause"));
            intent.putExtra(PlaybackService.EXTRA_LABEL_STOP, labels.getString("stop"));
            intent.putExtra(PlaybackService.EXTRA_LABEL_PAUSED, labels.getString("paused"));
            intent.putExtra(PlaybackService.EXTRA_LABEL_STOPS_AT, labels.getString("stopsAt"));
        }
        return intent;
    }
}
