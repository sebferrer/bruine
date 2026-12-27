import { PlayerService } from '../core/player.service';
import { I18nService } from '../i18n/i18n.service';

/** The status line below the name of what is playing: playing, paused, or the end time of the timer. */
export function playerState(player: PlayerService, i18n: I18nService): string {
  const item = player.current();
  if (!item) return '';
  const playing = player.playing();
  const end = player.timerEnd();
  if (playing && end !== null) return i18n.t('player.stopsAt', { time: i18n.clock(end) });
  if (item.kind === 'atelier') return i18n.t(playing ? 'player.atelierPlaying' : 'player.atelierPaused');
  return i18n.t(playing ? 'player.playing' : 'player.paused');
}
