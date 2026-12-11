# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-11

### Added

- Escea gas fireplaces over the local network (UDP port 3300, the protocol of
  the Escea app), without the cloud: one device per fireplace, several
  fireplaces by address or found by the search of the Discover tab.
- Fire on/off, target temperature (4 to 30 °C), fan boost and flame effect,
  writable only when "Allow commands" is on; room temperature and online.
- Scene trigger "target temperature reached" and scene action "Escea fireplace
  command" (turn on, optionally at a target temperature, or off).
- Dashboard widget: room and target temperatures, fire and fan mode, with
  on/off, setpoint and fan buttons.
- "Test the connection" action; texts in English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-escea/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-escea/releases/tag/v1.0.0
