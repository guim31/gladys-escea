// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`, Gladys 5.1+). Keys are forever.
//
// `fireplace_command` turns the fireplace on or off and, when turning on,
// optionally sets its target temperature first ("light the fireplace at
// 22 °C" in one step: once lit, the fireplace takes no command for about a
// minute). It fails in red when the fireplace refuses or does not answer,
// which the core's "control a device" action cannot report. Needs
// "Allow commands".
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { ActionFailure, MESSAGES } from './i18n.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  /**
   * @param {import('./hub.js').EsceaHub} hub
   * @param {{ fireplace: string, command: 'turn_on'|'turn_off', target_temperature?: number|string|null }} fields
   */
  async fireplace_command(hub, fields) {
    logger.debug(`Scene action fireplace_command <- ${fields.command}`);
    if (fields.command !== 'turn_on' && fields.command !== 'turn_off') {
      throw new ActionFailure(MESSAGES.unknownCommand);
    }
    const on = fields.command === 'turn_on';
    const celsius = fields.target_temperature;
    // The temperature only matters when lighting: a turn-off never depends on
    // it (a "nobody home → turn off" scene must not fail on a bad value).
    if (on && celsius !== undefined && celsius !== null && celsius !== '') {
      await hub.setTemperature(fields.fireplace, celsius);
    }
    await hub.turn(fields.fireplace, on);
    return undefined;
  },
};
