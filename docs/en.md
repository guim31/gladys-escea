# Escea

Connect your **Escea** gas fireplaces to Gladys, on your local network, with the protocol the
Escea app uses: no cloud.

> **Developed without the hardware: feedback welcome.** The integration follows the Escea LAN
> protocol specification and the `pescea` library used by Home Assistant, and is tested against
> a simulated fireplace. Tell us on the Gladys forum how it behaves with yours.

## What you get

One device per fireplace:

- **fire** on/off;
- **target temperature**, 4 to 30 °C in whole degrees;
- **room temperature**, measured by the fireplace (whole degrees);
- **fan boost** and **flame effect only**, two switches that exclude each other (both off: the
  fan is automatic);
- **online** or not.

## Requirements

- Gladys 5.2.0 or later.
- An Escea gas fireplace with its network module (the one the Escea app talks to), on the same
  local network as Gladys, with a **fixed IP address** (a DHCP reservation in your router).
- Nothing else: the fireplace asks for no password on the local network.

## Configuration

| Setting                       | What to enter                                                                    |
| ----------------------------- | -------------------------------------------------------------------------------- |
| Fireplace addresses           | IP addresses, separated by commas, e.g. `192.0.2.10`. Empty: use the search.     |
| Refresh interval              | 10 s to 1 min (30 s by default). One small UDP exchange per fireplace each time. |
| Allow commands                | Off by default: see below.                                                       |
| Language of the feature names | Names given to the features of a new fireplace.                                  |

Save, then use **Test the connection**: it shows the serial number of each fireplace, whether
it is on, and the room temperature, or why it does not answer. The fireplaces then appear in the
**Discover** tab: add them.

## Search

The **Discover** tab can also search: Gladys broadcasts the "search for fires" request of the
protocol on your network (UDP port 3300, which the install screen asks you to allow) and the
fireplaces that answer are offered. Depending on the firmware, the fireplace may send its answer
where Gladys does not listen: if the search finds nothing, enter the address in the
configuration. Once added, a fireplace is read at its last known address even if it is not in
the configuration, and found again at a new address when you enter it.

## Commands

While **Allow commands** is off, Gladys only reads the fireplaces: every change is refused, in
red. Once it is on, the fire, the target temperature, the fan boost and the flame effect can be
set from the device, the widget and scenes. The core's generic switch paths ("turn the switches
on/off" in a scene or in the chat) then reach the fire too. The widget asks for confirmation
before turning on or off.

A gas fire nobody watches is a risk: allow the commands only if you accept that a scene, or a
wrong tap, lights the fireplace.

How the fireplace behaves:

- After turning on or off, it needs about a minute before the next command: Gladys says how many
  seconds to wait. Turning off is always sent, even during that minute or when the fireplace seems unreachable.
- Fan boost and flame effect are refused while the fire is off (Gladys reads the fireplace just
  before): the fireplace would light itself. Turning one on turns the other off; turning one off
  leaves the other alone.
- A command the fireplace does not acknowledge may still be applied: check its state before
  trying again.

## Scenes

Trigger **Escea: target temperature reached**: the fireplace is on and the room just reached its
target temperature (it was below at the previous read). Filter by fireplace. Variables: fireplace
name, room temperature, target temperature. It never fires when the integration starts, nor
when the fireplace comes back after being unreachable.

Action **Escea fireplace command** (needs "Allow commands"): turn on, optionally setting the
target temperature first, or turn off (the temperature is then ignored). It fails in red if the
fireplace refuses or does not answer.

## Dashboard

The **Escea** widget shows the room and target temperatures, then the fire and the fan mode.
With the commands allowed, it adds **Turn on**, **Turn off**, a button that opens a form for the
target temperature, and, while the fire is on, **Fan boost** and **Flame only** (tap again to go
back to the automatic fan). The **Hide** setting removes the status block, the on/off buttons,
the setpoint button or the fan buttons.

## Limits

- Developed without the hardware: the protocol comes from the Escea specification and from
  pescea; the exact behaviour of each model and firmware is not known. Tell us.
- The fireplace's own timers stay in the Escea app.
- Temperatures are whole degrees: that is what the fireplace sends.
- The protocol has no password: anyone on your local network can command the fireplace, as with
  the Escea app.
- The search may find nothing (see above): the address then has to be entered.

## Troubleshooting

- **Does not answer**: check the address, that the fireplace is powered and answers in the Escea
  app, and that Gladys and the fireplace are on the same network. A firewall must let UDP port
  3300 through.
- **Not an Escea fireplace**: another device answered at this address.
- **Unreachable** (online at 0): the fireplace did not answer twice in a row; its last values
  stay. It is identified again by its serial number as soon as it answers.
- Logs: set `LOG_LEVEL=debug` to see every exchange.

## Credits

Built from the Escea fireplace LAN communications specification and from what
[pescea](https://github.com/lazdavila/pescea) (Laz Davila, GPL-3.0) learned about the fireplaces,
as used by the Home Assistant `escea` integration (Apache 2.0). No code was copied. Not
affiliated with Escea.
