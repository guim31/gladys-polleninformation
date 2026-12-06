# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-06

### Added

- Pollen load (0 to 4) and allergy risk (0 to 10) of the Austrian Pollen
  Information Service (EAN) for up to 5 locations in Austria, Germany,
  Switzerland or Sweden: a device per location, today and up to 3 more days,
  and the dominant pollen.
- Choice of the pollens followed, of the number of days and of the refresh
  interval (3 to 12 hours, as the service asks).
- Scene trigger "Pollen load reaches a level", today or tomorrow.
- Scene action "Get the pollen forecast", with a ready sentence.
- Dashboard widget: allergy risk, dominant pollen, hourly risk chart, pollens
  in the air.
- "Check the key" action.
- English, French, German and Spanish texts and documentation.

[Unreleased]: https://github.com/guim31/gladys-polleninformation/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-polleninformation/releases/tag/v1.0.0
