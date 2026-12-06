# Polleninformation for Gladys Assistant

A [Gladys Assistant](https://gladysassistant.com) external integration that
brings the **pollen load and the allergy risk** of the places you choose, from
the official API of the
[Austrian Pollen Information Service](https://www.polleninformation.at/en/data-interface)
(EAN network): Austria, Germany, Switzerland and Sweden. A device per location,
a dashboard widget, a scene trigger and a scene action.

> **Developed without an API key: feedback welcome.** The integration was
> tested against a fake server that follows the official documentation, fed
> with a real answer of the service (Vienna, 17/08/2026, recorded by
> [ckadluba/ha-polleninformation-at](https://github.com/ckadluba/ha-polleninformation-at)),
> the documented wrong-key answer, a 429 and outages. Nothing was run against
> the live service.

## Features

- One device per location ("Pollens — Wien"): the load of each pollen from 0 to
  4 today and up to 3 more days, the allergy risk of the service from 0 to 10
  for the same days, and the dominant pollen.
- The pollens of the country, or only the ones you follow.
- Scene trigger **pollen load reaches a level** (1 to 4), today or tomorrow,
  once a day per pollen and level.
- Scene action: the forecast of a location as figures and a ready sentence.
- Dashboard widget: allergy risk, dominant pollen, hourly risk chart, the
  pollens in the air today and tomorrow, link to the website.
- A "Check the key" button.
- Texts in English, French, German and Spanish.

What it adds to the other pollen integrations of the store: the official
forecast of the EAN stations with a personal allergy risk, where
[Pollens](https://github.com/prohand/gladys-pollen) uses the CAMS model for all
of Europe, [MeteoSwiss Pollen](https://github.com/William-De71/gladys-meteoswiss-pollen)
the Swiss measurements and [DWD](https://github.com/LM1LC3N7/gladys-dwd) the
German regional index.

## Requirements

- Gladys Assistant **5.3** or later, with internet access.
- A personal API key, free for non-commercial use, asked with the
  [request form](https://www.polleninformation.at/en/data-interface/request-an-api-key).

## Installation

1. In Gladys, open **Integrations → Install from GitHub** and enter
   `https://github.com/guim31/gladys-polleninformation`.
2. Enter the API key and the locations
   (`Wien: 48.21, 16.37; München: 48.14, 11.58, DE`), save.
3. Create the devices in the **Discover** tab, then add the widget to a
   dashboard.

The documentation in [English](docs/en.md), [French](docs/fr.md),
[German](docs/de.md) and [Spanish](docs/es.md) details every setting.

## How it works

- One `GET https://www.polleninformation.at/api/forecast/public` per location
  and per refresh (every 3 to 12 hours, 4 by default, as the service asks), for
  the created locations only, plus one for a location without a forecast yet (Discover tab). The key is in
  the query string, as documented: the URL is never logged.
- The forecasts are kept in `/data`: a restart asks nothing. After midnight,
  yesterday's "tomorrow" becomes today's value until the next request. A
  failure is tried again 15 minutes later, a 429 an hour later, a location
  without data 12 hours later, a refused key never until the configuration
  changes.
- Devices are published with `should_poll: false`; a 5-minute timer of the
  container publishes the changed states (and a heartbeat every 12 hours) and
  sends the scene events.

## Limitations

- Developed without a key; the HTTP status of the errors is not documented
  (a wrong key is recognised by its message).
- In 2026, only Austria, Germany, Switzerland and Sweden returned data.
- 3 locations at most (fair use). Non-commercial use only, as the terms of the
  service require.

## Development

Node.js 22+, ESM, no build step. The only runtime dependency is
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js).

```bash
npm install
npm test              # node --test, against the SDK's fake Gladys and a fake API
npm run lint
npm run format:check
npx github:GladysAssistant/integration-store --skip-image-check .   # store validator
```

```
index.js              SDK wiring (src/app.js registers the handlers)
src/app.js            handlers → monitor, "Check the key" action, scene action, widget
src/monitor.js        locations, requests and fair use, states, day change, scene trigger
src/api.js            API client, parsing and errors
src/devices.js        Gladys device of a location (features, names)
src/pollens.js        the known pollens and their names
src/widgets.js        dashboard widget
src/messages.js       texts and formats, four languages
src/config.js, store.js
test/fixtures/polleninformation/  real Vienna answer, synthetic German answer, error bodies
```

Versions are bumped by the **Release** workflow (Actions → Release), never by hand.

## Credits

- Data: **Austrian Pollen Information Service, www.polleninformation.at**
  (Österreichischer Polleninformationsdienst, European Aeroallergen Network).
- [ckadluba/ha-polleninformation-at](https://github.com/ckadluba/ha-polleninformation-at)
  (Apache-2.0, Christian Kadluba): the real answer used as test fixture and the
  ids of the pollens.
- [krissen/polleninformation](https://github.com/krissen/polleninformation)
  (Apache-2.0): the error bodies and the per-country availability of the API;
  no code copied.
- The cover shows the Polleninformation logo, taken from
  [polleninformation.at](https://www.polleninformation.at), in white on its green, to name the data
  source. It is a trademark of its owner; its use here implies no endorsement.

Not affiliated with Polleninformation, the Austrian Pollen Information Service
or the EAN.

## License

Apache-2.0, see [LICENSE](LICENSE).
