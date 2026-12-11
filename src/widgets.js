// -----------------------------------------------------------------------------
// Dashboard widget "escea" (Gladys 5.2+): the fireplace at a glance.
//
// 2 live tiles bound to the device features (room and target temperatures),
// 1 status list (fire, fan mode), and — when "Allow commands" is on, unless
// the widget setting `hide` says otherwise — turn on, turn off, one button
// that opens a form for the target temperature, fan boost and flame effect.
// 8 components, the core's budget.
//
// The current choice is marked by the icon, never by the `primary` style,
// invisible in dark mode (Gladys#3153).
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { FAN_MODE, TEMPERATURE_MAX, TEMPERATURE_MIN, fanModeOf } from './escea/protocol.js';
import { FEATURE } from './devices.js';
import {
  ActionFailure,
  FAN_MODE_LABELS,
  LANGS,
  MESSAGES,
  STATE_LABELS,
  WIDGET_TEXT,
  pick,
} from './i18n.js';
import { WIDGET_KEY } from './hub.js';

export { WIDGET_KEY };

/** Button action keys (forever once published). */
export const WIDGET_ACTION = {
  TURN_ON: 'turn_on',
  TURN_OFF: 'turn_off',
  SET_TEMPERATURE: 'set_temperature',
  FAN_BOOST: 'fan_boost',
  FLAME_EFFECT: 'flame_effect',
};

/** What the widget setting `hide` (multi_select) can hide: keys forever. */
export const HIDEABLE = ['status', 'on_off_buttons', 'setpoint_button', 'fan_buttons'];

const hiddenSet = (value) => new Set(Array.isArray(value) ? value : value ? [value] : []);

const multi = (key) => Object.fromEntries(LANGS.map((lang) => [lang, WIDGET_TEXT[lang][key]]));

/**
 * The content of the widget.
 * @param {object} options
 * @param {object} options.fireplace the hub's fireplace (reading null when it never answered)
 * @param {string} options.deviceExternalId
 * @param {string} options.language
 * @param {boolean} options.controls commands allowed
 * @param {Set<string>} [options.hidden] blocks hidden by the widget setting
 */
export function buildContent({
  fireplace,
  deviceExternalId,
  language,
  controls,
  hidden = new Set(),
}) {
  const text = pick(WIDGET_TEXT, language);
  const featureId = (key) => `${deviceExternalId}:${key}`;
  const r = fireplace.reading;

  const components = [
    { type: 'value', label: text.room, device_feature: featureId(FEATURE.ROOM_TEMPERATURE) },
    { type: 'value', label: text.target, device_feature: featureId(FEATURE.TARGET_TEMPERATURE) },
  ];

  const states = pick(STATE_LABELS, language);
  if (!fireplace.online || !r) {
    components.push({
      type: 'status',
      items: [{ label: text.fire, value: states.offline, color: WIDGET_COLORS.WARNING }],
    });
    return { ttl_seconds: 60, components };
  }

  const mode = fanModeOf(r);
  if (!hidden.has('status')) {
    components.push({
      type: 'status',
      items: [
        {
          label: text.fire,
          value: r.on ? states.on : states.off,
          color: r.on ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
        },
        {
          label: text.fan,
          value: pick(FAN_MODE_LABELS, language)[mode],
          color: mode === FAN_MODE.AUTO ? WIDGET_COLORS.NEUTRAL : WIDGET_COLORS.INFO,
        },
      ],
    });
  }

  if (!controls) {
    return { ttl_seconds: 60, components };
  }
  const button = (label, icon, action) => ({
    type: 'button',
    label,
    icon,
    style: 'secondary',
    action,
  });
  if (!hidden.has('on_off_buttons')) {
    components.push(
      // Confirmed before sending: one stray tap must not light or stop a gas fire.
      button(text.turnOn, r.on ? 'check-circle' : 'power', {
        key: WIDGET_ACTION.TURN_ON,
        confirm: true,
      }),
      button(text.turnOff, r.on ? 'power' : 'check-circle', {
        key: WIDGET_ACTION.TURN_OFF,
        confirm: true,
      }),
    );
  }
  if (!hidden.has('setpoint_button')) {
    components.push(
      button(text.setTemperature, 'thermometer', {
        key: WIDGET_ACTION.SET_TEMPERATURE,
        fields: [
          {
            key: 'celsius',
            type: 'number',
            label: multi('temperatureField'),
            required: true,
            min: TEMPERATURE_MIN,
            max: TEMPERATURE_MAX,
            default: r.targetTemperature,
          },
        ],
      }),
    );
  }
  // Toggles, only while the fire is on (off, a fan command lights it).
  if (!hidden.has('fan_buttons') && r.on) {
    components.push(
      button(text.fanBoost, mode === FAN_MODE.FAN_BOOST ? 'check-circle' : 'wind', {
        key: WIDGET_ACTION.FAN_BOOST,
      }),
      button(text.flameEffect, mode === FAN_MODE.FLAME_EFFECT ? 'check-circle' : 'zap', {
        key: WIDGET_ACTION.FLAME_EFFECT,
      }),
    );
  }
  return { ttl_seconds: 60, components };
}

/** The content when the widget has no fireplace to show. */
export function messageContent(message) {
  return { components: [{ type: 'text', variant: 'body', text: message }] };
}

/**
 * The widget handlers, bound to the hub.
 * @param {import('./hub.js').EsceaHub} hub
 */
export function createWidget(hub) {
  return {
    async get({ settings = {}, language = 'en' }) {
      const text = pick(WIDGET_TEXT, language);
      const deviceExternalId = settings.device;
      if (!deviceExternalId) {
        return messageContent(text.pick);
      }
      const fireplace = hub.fireplaceOf(deviceExternalId);
      if (!fireplace) {
        return messageContent(text.unknownDevice);
      }
      return buildContent({
        fireplace,
        deviceExternalId,
        language,
        controls: Boolean(hub.config?.allow_control),
        hidden: hiddenSet(settings.hide),
      });
    },

    async action(actionKey, _params, { settings = {}, values } = {}) {
      const device = settings.device;
      const mode = () => fanModeOf(hub.fireplaceOf(device)?.reading ?? {});
      switch (actionKey) {
        case WIDGET_ACTION.TURN_ON:
          return hub.turn(device, true);
        case WIDGET_ACTION.TURN_OFF:
          return hub.turn(device, false);
        case WIDGET_ACTION.SET_TEMPERATURE:
          // A core older than 5.2.0 drops the form and sends no values.
          if (values?.celsius === undefined) {
            throw new ActionFailure(MESSAGES.noValueReceived);
          }
          return hub.setTemperature(device, values.celsius);
        case WIDGET_ACTION.FAN_BOOST:
          return hub.setFanMode(
            device,
            mode() === FAN_MODE.FAN_BOOST ? FAN_MODE.AUTO : FAN_MODE.FAN_BOOST,
          );
        case WIDGET_ACTION.FLAME_EFFECT:
          return hub.setFanMode(
            device,
            mode() === FAN_MODE.FLAME_EFFECT ? FAN_MODE.AUTO : FAN_MODE.FLAME_EFFECT,
          );
        default:
          throw new ActionFailure(MESSAGES.unknownCommand);
      }
    },
  };
}

/** For the tests: the ids the content binds to. */
export function boundFeatureIds(content) {
  return content.components.filter((c) => c.device_feature).map((c) => c.device_feature);
}
