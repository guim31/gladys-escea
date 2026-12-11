# Escea for Gladys Assistant

An external integration for [Gladys Assistant](https://gladysassistant.com) that connects
**Escea** gas fireplaces fitted with a network module, on the local network, with the UDP protocol
the Escea app uses. No cloud, no account.

> **Developed without the hardware: feedback welcome.** It follows the Escea fireplace LAN
> communications specification and [pescea](https://github.com/lazdavila/pescea), the library of
> the Home Assistant `escea` integration, and is tested against a simulated fireplace answering
> the frames of the specification. Please report how it behaves with your fireplace.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) ·
[Español](docs/es.md).

## What it does

- One Gladys device per fireplace, keyed on its serial number; several fireplaces at once.
- **Fire on/off**, **target temperature** (4 to 30 °C), **fan boost** and **flame effect only**:
  writable only once "Allow commands" is ticked (off by default: lighting a gas fire remotely is
  not harmless). Room temperature and online state.
- Fireplaces by address, or found by the search of the Discover tab (UDP broadcast relayed by the
  Gladys core).
- Scene trigger **target temperature reached**; scene action **Escea fireplace command** (turn on,
  optionally at a target temperature, or off), red when the fireplace refuses or does not answer.
- Dashboard widget: room and target temperatures, fire and fan mode, with on/off, setpoint and fan
  buttons (each block can be hidden).
- Texts in English, French, German and Spanish.

## Requirements

- Gladys 5.2.0 or later.
- An Escea gas fireplace with its network module, ideally at a fixed IP address.

## Installation

In Gladys: **Integrations → Install from GitHub**, then enter
`https://github.com/guim31/gladys-escea`. The install screen asks to allow a UDP broadcast on port
3300 (the search). Enter the addresses of the fireplaces (or search in the **Discover** tab), save,
use **Test the connection**, then add the fireplaces from the **Discover** tab.

## How it works

Every exchange is one 15-byte UDP datagram on port 3300 (`G`, id, size, 10 data bytes, CRC, `F`)
and its answer: `SEARCH_FOR_FIRES` → `I_AM_A_FIRE` (serial number), `STATUS_PLEASE` → `STATUS`
(fire, fan boost, flame effect, target and room temperatures), and the acknowledged commands
`POWER_ON/OFF`, `FAN_BOOST_ON/OFF`, `FLAME_EFFECT_ON/OFF`, `NEW_SET_TEMP`. The fireplace answers
to port 3300, so the container sends and listens on 3300: through the NAT of the Gladys sandbox,
the answer comes back on the connection tracking entry of the request; no port is published.

The integration reads the fireplaces on its own timer (the core's polling is only a fallback),
sends only the values that changed, waits about a minute after an on/off command as the Escea
remote does, never changes the fan mode of a fireplace that is off (that would light it), and
keeps quiet logs.

## Limits

- Developed without the hardware: the exact behaviour of each model and firmware is not known.
- The search relies on the fireplace answering the Gladys core where it listens; if it finds
  nothing, enter the address.
- Timers stay in the Escea app. The protocol has no password.
- Not affiliated with Escea.

## Development

```bash
npm ci
npm run format:check
npm run lint
npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run the real wiring against the SDK's fake Gladys and a fake fireplace on a real UDP
socket (`test/helpers/fakeEscea.js`). See `CLAUDE.md` for the project rules.

## Credits

- The _Fireplace LAN Communications Protocol Specification_ (Kamahi Electronics for Escea, 2014),
  published with pescea: frames, commands and answers.
- [pescea](https://github.com/lazdavila/pescea) by Laz Davila (GPL-3.0): the behaviour of the
  fireplaces (answers on port 3300, about a minute busy after on/off, fan commands lighting a
  fireplace that is off). Read, not copied: this project is an independent implementation.
- The Home Assistant [`escea`](https://www.home-assistant.io/integrations/escea) integration
  (Apache 2.0): the choice of controls.
- Cover: the official Escea logo, from [escea.com](https://escea.com).
- Escea and its logo are trademarks of their owner; this project is not affiliated with Escea.

## License

[Apache-2.0](LICENSE).
