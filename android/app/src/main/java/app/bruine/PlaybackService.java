package app.bruine;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import java.text.DateFormat;
import java.util.Date;

/**
 * Foreground service of type "mediaPlayback": this is what allows the sound to continue with the screen off.
 * It shows the playback notification, exposes a media session (lock screen, headset, watch) and holds a
 * partial wake lock during playback.
 *
 * The sound itself is computed in the WebView (AudioWorklet): this service only keeps it alive.
 */
public class PlaybackService extends Service {

    static final String ACTION_START = "app.bruine.action.START";
    static final String ACTION_UPDATE = "app.bruine.action.UPDATE";
    static final String ACTION_PLAY = "app.bruine.action.PLAY";
    static final String ACTION_PAUSE = "app.bruine.action.PAUSE";
    static final String ACTION_STOP = "app.bruine.action.STOP";

    static final String EXTRA_TITLE = "title";
    static final String EXTRA_SUBTITLE = "subtitle";
    static final String EXTRA_PLAYING = "playing";
    static final String EXTRA_ENDS_AT = "endsAt";
    static final String EXTRA_LABEL_PLAY = "labelPlay";
    static final String EXTRA_LABEL_PAUSE = "labelPause";
    static final String EXTRA_LABEL_STOP = "labelStop";
    static final String EXTRA_LABEL_PAUSED = "labelPaused";
    static final String EXTRA_LABEL_STOPS_AT = "labelStopsAt";

    private static final String CHANNEL_ID = "lecture";
    private static final int NOTIFICATION_ID = 1;
    /** Without a timer, the wake lock is still released after 12 hours. */
    private static final long MAX_WAKE_MS = 12L * 60 * 60 * 1000;
    /** Margin after the end of the timer before stopping the service, if the app has not done it. */
    private static final long TIMER_GRACE_MS = 2L * 60 * 1000;

    static volatile boolean running = false;

    private MediaSessionCompat session;
    private PowerManager.WakeLock wakeLock;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable timerFallback = this::stopFromTimer;
    private boolean receiverRegistered = false;

    private String title = "Bruine";
    private String subtitle = "Bruine";
    private boolean playing = true;
    private long endsAt = 0;
    // Labels sent by the app (English by default until it has sent any)
    private String labelPlay = "Play";
    private String labelPause = "Pause";
    private String labelStop = "Stop";
    private String labelPaused = "Paused";
    private String labelStopsAt = "Stops around {time}";

    /** Headset unplugged or Bluetooth lost: pause rather than switch to the speaker. */
    private final BroadcastReceiver noisyReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction()) && playing) {
                PlaybackPlugin.emitAction("pause");
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        createChannel();

        session = new MediaSessionCompat(this, "Bruine");
        session.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                PlaybackPlugin.emitAction("play");
            }

            @Override
            public void onPause() {
                PlaybackPlugin.emitAction("pause");
            }

            @Override
            public void onStop() {
                PlaybackPlugin.emitAction("stop");
            }
        });
        session.setActive(true);

        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Bruine:lecture");
            wakeLock.setReferenceCounted(false);
        }

        ContextCompat.registerReceiver(
            this,
            noisyReceiver,
            new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
            ContextCompat.RECEIVER_NOT_EXPORTED
        );
        receiverRegistered = true;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (action == null) action = ACTION_UPDATE;

        switch (action) {
            case ACTION_PLAY:
                PlaybackPlugin.emitAction("play");
                break;
            case ACTION_PAUSE:
                PlaybackPlugin.emitAction("pause");
                break;
            case ACTION_STOP:
                PlaybackPlugin.emitAction("stop");
                stopSelf();
                return START_NOT_STICKY;
            default:
                if (intent != null) {
                    title = valueOr(intent.getStringExtra(EXTRA_TITLE), "Bruine");
                    subtitle = valueOr(intent.getStringExtra(EXTRA_SUBTITLE), "Bruine");
                    playing = intent.getBooleanExtra(EXTRA_PLAYING, true);
                    endsAt = intent.getLongExtra(EXTRA_ENDS_AT, 0L);
                    labelPlay = valueOr(intent.getStringExtra(EXTRA_LABEL_PLAY), labelPlay);
                    labelPause = valueOr(intent.getStringExtra(EXTRA_LABEL_PAUSE), labelPause);
                    labelStop = valueOr(intent.getStringExtra(EXTRA_LABEL_STOP), labelStop);
                    labelPaused = valueOr(intent.getStringExtra(EXTRA_LABEL_PAUSED), labelPaused);
                    labelStopsAt = valueOr(intent.getStringExtra(EXTRA_LABEL_STOPS_AT), labelStopsAt);
                }
                break;
        }

        // Always go (back) to the foreground: required within 5 s of startForegroundService()
        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0;
        ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(), type);
        applyState();
        return START_NOT_STICKY;
    }

    private void applyState() {
        session.setMetadata(new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, subtitle)
            .build());
        session.setPlaybackState(new PlaybackStateCompat.Builder()
            .setActions(PlaybackStateCompat.ACTION_PLAY
                | PlaybackStateCompat.ACTION_PAUSE
                | PlaybackStateCompat.ACTION_PLAY_PAUSE
                | PlaybackStateCompat.ACTION_STOP)
            .setState(playing ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED,
                PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN, 1f)
            .build());

        if (wakeLock != null) {
            if (playing) {
                long timeout = endsAt > 0 ? Math.max(60_000L, endsAt - System.currentTimeMillis() + TIMER_GRACE_MS) : MAX_WAKE_MS;
                wakeLock.acquire(Math.min(timeout, MAX_WAKE_MS));
            } else if (wakeLock.isHeld()) {
                wakeLock.release();
            }
        }

        handler.removeCallbacks(timerFallback);
        if (playing && endsAt > 0) {
            handler.postDelayed(timerFallback, Math.max(0, endsAt - System.currentTimeMillis()) + TIMER_GRACE_MS);
        }
    }

    /** Safety net: the timer ended a while ago and the app has not said anything. */
    private void stopFromTimer() {
        PlaybackPlugin.emitAction("stop");
        stopSelf();
    }

    private Notification buildNotification() {
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent content = open == null ? null : PendingIntent.getActivity(this, 0, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        String text = subtitle;
        if (endsAt > 0) {
            text = labelStopsAt.replace("{time}", DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(endsAt)));
        } else if (!playing) {
            text = labelPaused;
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_bruine)
            .setContentTitle(title)
            .setContentText(text)
            .setContentIntent(content)
            .setDeleteIntent(serviceIntent(ACTION_STOP, 3))
            .setOngoing(playing)
            .setSilent(true)
            .setShowWhen(false)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .addAction(playing
                ? new NotificationCompat.Action(android.R.drawable.ic_media_pause, labelPause, serviceIntent(ACTION_PAUSE, 1))
                : new NotificationCompat.Action(android.R.drawable.ic_media_play, labelPlay, serviceIntent(ACTION_PLAY, 1)))
            .addAction(new NotificationCompat.Action(android.R.drawable.ic_menu_close_clear_cancel, labelStop, serviceIntent(ACTION_STOP, 2)))
            .setStyle(new androidx.media.app.NotificationCompat.MediaStyle()
                .setMediaSession(session.getSessionToken())
                .setShowActionsInCompactView(0, 1));
        return builder.build();
    }

    private PendingIntent serviceIntent(String action, int requestCode) {
        Intent intent = new Intent(this, PlaybackService.class).setAction(action);
        return PendingIntent.getService(this, requestCode, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, getString(R.string.channel_name), NotificationManager.IMPORTANCE_LOW);
        channel.setDescription(getString(R.string.channel_description));
        channel.setShowBadge(false);
        channel.setSound(null, null);
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) manager.createNotificationChannel(channel);
    }

    /**
     * The app was swiped away from the recent apps: the WebView is gone, so the service has no reason to
     * stay.
     */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacks(timerFallback);
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        if (receiverRegistered) {
            unregisterReceiver(noisyReceiver);
            receiverRegistered = false;
        }
        session.setActive(false);
        session.release();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private static String valueOr(String value, String fallback) {
        return value == null || value.isEmpty() ? fallback : value;
    }
}
