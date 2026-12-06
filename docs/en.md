# Polleninformation

The pollen load and the allergy risk of the places you choose, from the official API of the
**Austrian Pollen Information Service** (Österreichischer Polleninformationsdienst, part of the
European Aeroallergen Network, EAN): Austria, Germany, Switzerland and Sweden.

> Unofficial integration, not affiliated with Polleninformation, the Austrian Pollen Information
> Service or the EAN. Developed without an API key: feedback welcome. The client follows the
> documentation of the service and a real answer recorded by another project (Vienna, August 2026).

## What you get

- One device per location, named "Pollens — <location>", like the Pollens integration.
- For each pollen of the country (or the ones you follow): its **load from 0 to 4** today, and up
  to 3 more days.
- The **allergy risk from 0 to 10** of the service for the same days: one figure for every pollen
  in the air, which the service also bases on the symptoms reported in its Pollen diary.
- The **dominant pollen**: the followed pollen with the highest load today.
- A dashboard widget, a scene trigger "pollen load reaches a level" and a scene action that reads
  the forecast in a sentence.

## Requirements

- Gladys Assistant 5.3.0 or later.
- A personal **API key**, free for non-commercial use: ask for it with the form of
  [polleninformation.at](https://www.polleninformation.at/en/data-interface/request-an-api-key),
  explaining that it is for your home automation. The key comes by e-mail.
- Internet access from Gladys (the integration calls `www.polleninformation.at`).

## Configuration

Install the integration (Integrations → Install from GitHub,
`https://github.com/guim31/gladys-polleninformation`), open its Configuration screen, fill it in and
save. Then create the devices in the **Discover** tab.

### Settings

| Setting          | Default         | Meaning                                                                       |
| ---------------- | --------------- | ----------------------------------------------------------------------------- |
| API key          | —               | The personal key the service sent you.                                        |
| Locations        | —               | The places to watch, see below. Up to 3.                                      |
| Country          | Austria         | Country of the forecast, for the locations without their own country code.    |
| Pollens followed | (empty)         | Empty: every pollen of the country. Your choice also sets dominant, triggers. |
| Days per pollen  | Today, tomorrow | One feature per pollen and per day: 1 to 4 days.                              |
| Refresh interval | 4 hours         | One request per location; 3 to 12 hours.                                      |
| Language         | French          | Names of the devices and features, texts of the scenes.                       |

The names of the features are set when the device is created: change the language before creating
the devices.

### Locations

One location per line or separated by `;`, written `Name: latitude, longitude`, with a dot as
decimal separator. Add a country code to override the country of the configuration for one place:

```
Wien: 48.21, 16.37; Salzburg: 47.80, 13.04; München: 48.14, 11.58, DE
```

The position, rounded to two decimals, identifies the device: you may rename a location, its device
and its history stay. Moving it creates another device.

## Devices

| Feature                            | Type            | Values |
| ---------------------------------- | --------------- | ------ |
| Allergy risk (and tomorrow…)       | integer counter | 0–10   |
| Dominant pollen                    | text            | name   |
| `<pollen>` pollen load (tomorrow…) | integer counter | 0–4    |

The load scale of the service: 0 none, 1 low, 2 moderate, 3 high, 4 very high. Gladys has a "risk"
type, but it only names 4 steps (0 to 3): the exact scales of the service are kept, as integer
counters, so 4 means "very high" and not "unknown".

The pollens of a device are those the service answers for its country (18 in Austria, about 8 in
Germany): when a new pollen appears in the answer, the Discover tab offers to update the device.

## Dashboard widget

"Pollen forecast" shows, for one location (the first created one by default): the allergy risk of
the day (live), the dominant pollen, a chart of the hourly allergy risk of the day, the pollens in
the air with their load today and tomorrow, and a button to the website. The chart and the button
can be hidden in the settings of the widget.

## Scene trigger

**Pollen load reaches a level**: once a day per pollen and per level, when the load of a followed
pollen reaches the chosen level, today or in tomorrow's forecast.

- Filters: the location, the pollens (empty = any), the level (1 to 4), the day (today or tomorrow).
- Variables: location, pollen, load (0–4) and a sentence ready for a notification.

A load jumping from 0 to 3 sends the levels 1, 2 and 3, so "level 2" fires whatever the jump. The
day changes at midnight in the timezone of Gladys. What it adds over a condition on the device:
several pollens in one trigger, the forecast of tomorrow, and one event a day rather than one per
refresh.

## Scene action

**Get the pollen forecast** for a location, today or tomorrow: allergy risk (0–10, -1 if unknown),
highest pollen load, dominant pollen and a sentence such as "Pollens — Wien, today: allergy risk
8/10. Pollens: Alternaria 3/4, Mugwort 2/4…". The action fails (red) when the device is not a
location of the integration or when no forecast is known yet.

## Scene examples

- Every morning at 7:00, **Get the pollen forecast**, then send its sentence by Telegram.
- **Pollen load reaches a level** 3, grasses, tomorrow → notify "take your antihistamine tonight".
- Allergy risk above 6 (device condition) → close the bedroom windows.

## Data source, terms and attribution

Data: **Austrian Pollen Information Service, www.polleninformation.at** (EAN network: pollen traps,
models and the symptom diaries of the Pollen diary). The terms of the service:

- the key is personal and free for non-commercial use; commercial use is not allowed;
- about one request every 4 hours is enough, and the service may block disproportionate use: the
  integration asks every 4 hours by default, never more often than every 3 hours, and only for the
  locations whose device exists (plus one request for a location without a forecast yet, to fill the Discover tab);
- the origin of the data is named, as the terms ask for public applications (widget caption).

The countries accepted by the API are AT, CH, DE, ES, FR, GB, IT, LV, LT, PL, SE, TR and UA, but in
2026 only Austria, Germany, Switzerland and Sweden returned data.

## Compared with the other pollen integrations

- **Pollens** (`prohand/gladys-pollen`): CAMS Copernicus model on an 11 km grid, the whole of
  Europe, no key. Polleninformation is the official forecast of the EAN stations, with an
  allergy risk that draws on reported symptoms: more accurate where it covers, but limited to its
  countries and needing a key.
- **MeteoSwiss Pollen** (`William-De71/gladys-meteoswiss-pollen`): the hourly measurements of the
  Swiss stations; choose it in Switzerland.
- **DWD** (`LM1LC3N7/gladys-dwd`): the pollen index of the German weather service by region;
  Polleninformation gives a per-position forecast for Germany and the allergy risk.

## Troubleshooting

- **"Polleninformation refuses the API key"**: copy the key from the e-mail again, save, then run
  **Check the key**.
- **"No pollen data for …"**: the service does not cover this country or this place; check the
  country code of the location.
- **"Refuses requests that come too often"**: the service answered 429; the integration waits an
  hour. Use a longer interval or fewer locations.
- **A pollen is missing**: it is not in the answer for this country, or it is not among the pollens
  followed.
- Logs: `LOG_LEVEL=debug` shows each refresh; the key is never written.

## Limits

- Developed without an API key: the requests and the parsing follow the documentation and a real
  answer, but nothing was run against the live service.
- The HTTP status of the errors is not documented: a wrong key is recognised by its message.
- The service updates its forecasts a few times a day; asking more often brings nothing.
- Pollen and mould names come from the integration for the 18 known ids, from the service for the
  others (in the language of the configuration when the service has it).
