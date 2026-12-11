// -----------------------------------------------------------------------------
// Every text the integration produces, in the four languages of the Gladys
// interface. German says "du", Spanish "usted" (test/i18n.test.js checks it).
//
// Two kinds of tables:
//   - one table per language (NAMES, FAN_MODE_LABELS...): texts fixed in
//     Gladys in the language of the config (`language`, French by default),
//     since a device integration does not receive the user's language;
//   - multi-language objects (MESSAGES): the core picks the user's language.
// -----------------------------------------------------------------------------

export const LANGS = ['en', 'fr', 'de', 'es'];

/** Feature names, fixed when the device is added to Gladys. */
export const NAMES = {
  en: {
    fire: 'Fire',
    target_temperature: 'Target temperature',
    room_temperature: 'Room temperature',
    fan_boost: 'Fan boost',
    flame_effect: 'Flame effect only',
    online: 'Online',
  },
  fr: {
    fire: 'Feu',
    target_temperature: 'Température de consigne',
    room_temperature: 'Température ambiante',
    fan_boost: 'Ventilation boost',
    flame_effect: 'Effet flamme seul',
    online: 'En ligne',
  },
  de: {
    fire: 'Feuer',
    target_temperature: 'Solltemperatur',
    room_temperature: 'Raumtemperatur',
    fan_boost: 'Gebläse-Boost',
    flame_effect: 'Nur Flammeneffekt',
    online: 'Online',
  },
  es: {
    fire: 'Fuego',
    target_temperature: 'Temperatura de consigna',
    room_temperature: 'Temperatura ambiente',
    fan_boost: 'Ventilación boost',
    flame_effect: 'Solo efecto llama',
    online: 'En línea',
  },
};

/** Fan modes (protocol.js FAN_MODE). */
export const FAN_MODE_LABELS = {
  en: { auto: 'Automatic', fan_boost: 'Fan boost', flame_effect: 'Flame effect only' },
  fr: { auto: 'Automatique', fan_boost: 'Ventilation boost', flame_effect: 'Effet flamme seul' },
  de: { auto: 'Automatisch', fan_boost: 'Gebläse-Boost', flame_effect: 'Nur Flammeneffekt' },
  es: { auto: 'Automático', fan_boost: 'Ventilación boost', flame_effect: 'Solo efecto llama' },
};

/** Fire states shown by the widget. */
export const STATE_LABELS = {
  en: { on: 'On', off: 'Off', offline: 'Unreachable' },
  fr: { on: 'Allumé', off: 'Éteint', offline: 'Injoignable' },
  de: { on: 'An', off: 'Aus', offline: 'Nicht erreichbar' },
  es: { on: 'Encendido', off: 'Apagado', offline: 'Inaccesible' },
};

export const pick = (table, language) => table[language] ?? table.fr;

/** Texts of the dashboard widget, in the language of the user. */
export const WIDGET_TEXT = {
  en: {
    room: 'Room',
    target: 'Target',
    fire: 'Fire',
    fan: 'Fan',
    turnOn: 'Turn on',
    turnOff: 'Turn off',
    setTemperature: 'Target',
    fanBoost: 'Fan boost',
    flameEffect: 'Flame only',
    temperatureField: 'Target temperature (4 to 30 °C)',
    pick: 'Choose an Escea fireplace in the widget settings.',
    unknownDevice: 'This fireplace is unknown: check the integration configuration.',
  },
  fr: {
    room: 'Ambiance',
    target: 'Consigne',
    fire: 'Feu',
    fan: 'Ventilation',
    turnOn: 'Allumer',
    turnOff: 'Éteindre',
    setTemperature: 'Consigne',
    fanBoost: 'Boost',
    flameEffect: 'Flamme seule',
    temperatureField: 'Température de consigne (4 à 30 °C)',
    pick: 'Choisissez un foyer Escea dans les réglages du widget.',
    unknownDevice: "Ce foyer est inconnu : vérifiez la configuration de l'intégration.",
  },
  de: {
    room: 'Raum',
    target: 'Soll',
    fire: 'Feuer',
    fan: 'Gebläse',
    turnOn: 'Einschalten',
    turnOff: 'Ausschalten',
    setTemperature: 'Soll',
    fanBoost: 'Boost',
    flameEffect: 'Nur Flamme',
    temperatureField: 'Solltemperatur (4 bis 30 °C)',
    pick: 'Wähle in den Widget-Einstellungen einen Escea-Kamin.',
    unknownDevice: 'Dieser Kamin ist unbekannt: Prüfe die Konfiguration der Integration.',
  },
  es: {
    room: 'Ambiente',
    target: 'Consigna',
    fire: 'Fuego',
    fan: 'Ventilación',
    turnOn: 'Encender',
    turnOff: 'Apagar',
    setTemperature: 'Consigna',
    fanBoost: 'Boost',
    flameEffect: 'Solo llama',
    temperatureField: 'Temperatura de consigna (4 a 30 °C)',
    pick: 'Elija una chimenea Escea en los ajustes del widget.',
    unknownDevice: 'Esta chimenea es desconocida: compruebe la configuración de la integración.',
  },
};

/** Messages shown by Gladys: the core picks the language of the user. */
export const MESSAGES = {
  noFireplace: {
    en: 'No fireplace yet: enter its address, or search in the Discover tab.',
    fr: "Aucun foyer pour l'instant : saisissez son adresse, ou lancez une recherche dans l'onglet Découverte.",
    de: 'Noch kein Kamin: Gib seine Adresse ein oder suche im Tab Entdecken.',
    es: 'Aún no hay ninguna chimenea: introduzca su dirección o busque en la pestaña Descubrir.',
  },
  invalidAddresses: (list) => ({
    en: `These addresses are not valid: ${list}. Enter IP addresses, e.g. 192.0.2.10.`,
    fr: `Ces adresses ne sont pas valides : ${list}. Saisissez des adresses IP, ex. 192.0.2.10.`,
    de: `Diese Adressen sind ungültig: ${list}. Gib IP-Adressen ein, z. B. 192.0.2.10.`,
    es: `Estas direcciones no son válidas: ${list}. Introduzca direcciones IP, p. ej. 192.0.2.10.`,
  }),
  initFailed: {
    en: 'The integration could not start: see its logs.',
    fr: "L'intégration n'a pas pu démarrer : consultez ses journaux.",
    de: 'Die Integration konnte nicht starten: Sieh dir ihre Protokolle an.',
    es: 'La integración no ha podido iniciarse: consulte sus registros.',
  },
  failure: {
    unreachable: (where) => ({
      en: `${where} does not answer: check the address, that the fireplace is powered and on the same network as Gladys.`,
      fr: `${where} ne répond pas : vérifiez l'adresse, que le foyer est sous tension et sur le même réseau que Gladys.`,
      de: `${where} antwortet nicht: Prüfe die Adresse und ob der Kamin Strom hat und im selben Netzwerk wie Gladys ist.`,
      es: `${where} no responde: compruebe la dirección y que la chimenea está alimentada y en la misma red que Gladys.`,
    }),
    invalid: (where) => ({
      en: `${where} answered something else than an Escea fireplace.`,
      fr: `${where} a répondu autre chose qu'un foyer Escea.`,
      de: `${where} hat nicht wie ein Escea-Kamin geantwortet.`,
      es: `${where} ha respondido algo distinto de una chimenea Escea.`,
    }),
    address: (where) => ({
      en: `${where}: this address is unknown on the network.`,
      fr: `${where} : cette adresse est inconnue sur le réseau.`,
      de: `${where}: Diese Adresse ist im Netzwerk unbekannt.`,
      es: `${where}: esta dirección es desconocida en la red.`,
    }),
    network: (where) => ({
      en: `${where} cannot be reached from Gladys (network error).`,
      fr: `${where} est inaccessible depuis Gladys (erreur réseau).`,
      de: `${where} ist von Gladys aus nicht erreichbar (Netzwerkfehler).`,
      es: `${where} no es accesible desde Gladys (error de red).`,
    }),
    port: (where) => ({
      en: `The UDP port 3300 cannot be opened to talk to ${where}: restart the integration.`,
      fr: `Le port UDP 3300 ne peut pas être ouvert pour dialoguer avec ${where} : redémarrez l'intégration.`,
      de: `Der UDP-Port 3300 lässt sich für ${where} nicht öffnen: Starte die Integration neu.`,
      es: `No se puede abrir el puerto UDP 3300 para comunicarse con ${where}: reinicie la integración.`,
    }),
  },
  commandUnconfirmed: (where) => ({
    en: `${where} did not confirm the command: it may still apply it. Check its state before trying again.`,
    fr: `${where} n'a pas confirmé la commande : il peut encore l'appliquer. Vérifiez son état avant de réessayer.`,
    de: `${where} hat den Befehl nicht bestätigt: Er kann ihn noch ausführen. Prüfe den Zustand, bevor du es erneut versuchst.`,
    es: `${where} no ha confirmado la orden: aún puede aplicarla. Compruebe su estado antes de volver a intentarlo.`,
  }),
  notSent: (where) => ({
    en: `${where} is busy with another exchange: nothing was sent, try again in a few seconds.`,
    fr: `${where} est occupé par un autre échange : rien n'a été envoyé, réessayez dans quelques secondes.`,
    de: `${where} ist mit einem anderen Austausch beschäftigt: Nichts wurde gesendet, versuche es in ein paar Sekunden erneut.`,
    es: `${where} está ocupada con otro intercambio: no se ha enviado nada, inténtelo de nuevo en unos segundos.`,
  }),
  busy: (where, seconds) => ({
    en: `${where} is still turning on or off: try again in ${seconds} s.`,
    fr: `${where} est encore en train de s'allumer ou de s'éteindre : réessayez dans ${seconds} s.`,
    de: `${where} schaltet sich noch ein oder aus: Versuche es in ${seconds} s erneut.`,
    es: `${where} todavía se está encendiendo o apagando: inténtelo de nuevo en ${seconds} s.`,
  }),
  fireOff: (where) => ({
    en: `${where} is off: turn it on first. The fireplace lights itself when its fan mode changes while off.`,
    fr: `${where} est éteint : allumez-le d'abord. Le foyer s'allume tout seul si son mode de ventilation change pendant qu'il est éteint.`,
    de: `${where} ist aus: Schalte ihn zuerst ein. Der Kamin zündet von selbst, wenn sich der Gebläsemodus im ausgeschalteten Zustand ändert.`,
    es: `${where} está apagada: enciéndala primero. La chimenea se enciende sola si su modo de ventilación cambia mientras está apagada.`,
  }),
  testOk: (lines) => ({
    en: lines
      .map(
        (line) =>
          `${line.name} (serial number ${line.serial}) answers at ${line.host}: ${line.on ? 'on' : 'off'}, ${line.room} °C.`,
      )
      .join(' '),
    fr: lines
      .map(
        (line) =>
          `${line.name} (numéro de série ${line.serial}) répond à ${line.host} : ${line.on ? 'allumé' : 'éteint'}, ${line.room} °C.`,
      )
      .join(' '),
    de: lines
      .map(
        (line) =>
          `${line.name} (Seriennummer ${line.serial}) antwortet unter ${line.host}: ${line.on ? 'an' : 'aus'}, ${line.room} °C.`,
      )
      .join(' '),
    es: lines
      .map(
        (line) =>
          `${line.name} (número de serie ${line.serial}) responde en ${line.host}: ${line.on ? 'encendida' : 'apagada'}, ${line.room} °C.`,
      )
      .join(' '),
  }),
  controlDisabled: {
    en: 'Commands are off: turn on "Allow commands" in the integration settings.',
    fr: "Les commandes sont désactivées : cochez « Autoriser les commandes » dans les réglages de l'intégration.",
    de: 'Befehle sind aus: Aktiviere „Befehle erlauben“ in den Einstellungen der Integration.',
    es: 'Las órdenes están desactivadas: active «Permitir órdenes» en los ajustes de la integración.',
  },
  unknownFireplace: {
    en: 'This fireplace is unknown: check the integration configuration.',
    fr: "Ce foyer est inconnu : vérifiez la configuration de l'intégration.",
    de: 'Dieser Kamin ist unbekannt: Prüfe die Konfiguration der Integration.',
    es: 'Esta chimenea es desconocida: compruebe la configuración de la integración.',
  },
  temperatureOutOfRange: (min, max) => ({
    en: `The target temperature goes from ${min} to ${max} °C, in whole degrees.`,
    fr: `La température de consigne va de ${min} à ${max} °C, en degrés entiers.`,
    de: `Die Solltemperatur geht von ${min} bis ${max} °C, in ganzen Grad.`,
    es: `La temperatura de consigna va de ${min} a ${max} °C, en grados enteros.`,
  }),
  temperatureSet: (celsius) => ({
    en: `Target temperature set to ${celsius} °C.`,
    fr: `Température de consigne réglée à ${celsius} °C.`,
    de: `Solltemperatur auf ${celsius} °C gesetzt.`,
    es: `Temperatura de consigna ajustada a ${celsius} °C.`,
  }),
  turnedOn: {
    en: 'Fireplace turned on.',
    fr: 'Foyer allumé.',
    de: 'Kamin eingeschaltet.',
    es: 'Chimenea encendida.',
  },
  turnedOff: {
    en: 'Fireplace turned off.',
    fr: 'Foyer éteint.',
    de: 'Kamin ausgeschaltet.',
    es: 'Chimenea apagada.',
  },
  fanModeSet: (mode) => ({
    en: `Fan: ${FAN_MODE_LABELS.en[mode]}.`,
    fr: `Ventilation : ${FAN_MODE_LABELS.fr[mode]}.`,
    de: `Gebläse: ${FAN_MODE_LABELS.de[mode]}.`,
    es: `Ventilación: ${FAN_MODE_LABELS.es[mode]}.`,
  }),
  unknownCommand: {
    en: 'Unknown command: update the integration.',
    fr: "Commande inconnue : mettez à jour l'intégration.",
    de: 'Unbekannter Befehl: Aktualisiere die Integration.',
    es: 'Orden desconocida: actualice la integración.',
  },
  readOnly: {
    en: 'This feature cannot be controlled.',
    fr: 'Cette fonctionnalité ne se pilote pas.',
    de: 'Diese Funktion lässt sich nicht steuern.',
    es: 'Esta función no se puede controlar.',
  },
  noValueReceived: {
    en: 'No value received: Gladys 5.2.0 or later is needed.',
    fr: 'Aucune valeur reçue : Gladys 5.2.0 ou plus récent est nécessaire.',
    de: 'Kein Wert erhalten: Gladys 5.2.0 oder neuer ist nötig.',
    es: 'No se ha recibido ningún valor: se necesita Gladys 5.2.0 o posterior.',
  },
};

/**
 * A failure shown in red by Gladys: the handler throws it, its message is the
 * multi-language object (the core picks the user's language).
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.name = 'ActionFailure';
    this.text = text;
    this.message = text;
  }
}
