// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys, from the `config_schema` of
// `gladys-assistant-integration.json`. The defaults below MUST match the
// manifest `default` values (test/manifest.test.js checks it).
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

/** Refresh intervals offered by the form, in seconds (manifest select values). */
export const POLL_INTERVALS = ['10', '15', '30', '60'];

/** At most this many fireplaces by address. */
export const MAX_ADDRESSES = 10;

export const DEFAULT_CONFIG = {
  // Addresses of the fireplaces, separated by commas or spaces. Empty: the
  // fireplaces come from the search of the Discover tab.
  addresses: '',
  poll_interval: '30',
  // Off by default: a command (or a scene) lights a gas fireplace.
  allow_control: false,
  language: 'fr',
};

const asBoolean = (value) => value === true || value === 'true' || value === 1 || value === '1';

// An IPv4 address or a host name, without port (the protocol uses 3300).
const ADDRESS =
  /^(?=.{1,253}$)[A-Za-z0-9]([A-Za-z0-9-]{0,62})(\.[A-Za-z0-9]([A-Za-z0-9-]{0,62}))*$/;

/**
 * The addresses of a free text: valid ones, and the rest.
 * @param {unknown} text
 */
export function parseAddresses(text) {
  const valid = [];
  const invalid = [];
  for (const item of String(text ?? '')
    .split(/[\s,;]+/)
    .filter(Boolean)) {
    const address = item.toLowerCase();
    if (!ADDRESS.test(address) || /^[\d.]+$/.test(address) !== isDottedQuad(address)) {
      invalid.push(item);
    } else if (!valid.includes(address)) {
      valid.push(address);
    }
  }
  return { valid: valid.slice(0, MAX_ADDRESSES), invalid };
}

function isDottedQuad(text) {
  const parts = text.split('.');
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

/**
 * Merge the user config with the defaults and derive what the code uses.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const merged = { ...DEFAULT_CONFIG, ...(raw ?? {}) };
  const { valid, invalid } = parseAddresses(merged.addresses);
  return {
    addresses: valid,
    invalidAddresses: invalid,
    poll_interval: POLL_INTERVALS.includes(String(merged.poll_interval))
      ? String(merged.poll_interval)
      : DEFAULT_CONFIG.poll_interval,
    allow_control: asBoolean(merged.allow_control),
    language: LANGUAGES.includes(merged.language) ? merged.language : DEFAULT_CONFIG.language,
  };
}

/** The refresh interval, in milliseconds. */
export function pollIntervalMs(config) {
  return Number(config.poll_interval) * 1000;
}
