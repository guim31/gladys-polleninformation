# Polleninformation

Die Pollenbelastung und das Allergierisiko der Orte deiner Wahl, über die offizielle API des
**Österreichischen Polleninformationsdienstes** (Teil des Europäischen Aeroallergen-Netzwerks EAN):
Österreich, Deutschland, die Schweiz und Schweden.

> Inoffizielle Integration, nicht mit Polleninformation verbunden (auch nicht mit dem
> Österreichischen Polleninformationsdienst oder dem EAN). Ohne API-Schlüssel entwickelt: Rückmeldungen
> willkommen. Der Client folgt der Dokumentation des Dienstes und einer echten Antwort, die ein
> anderes Projekt aufgezeichnet hat (Wien, August 2026).

## Was du bekommst

- Ein Gerät pro Ort, mit dem Namen „Pollens — <Ort>“ (wie bei der Integration Pollens).
- Für jede Pollenart des Landes (oder die, die du verfolgst): ihre **Belastung von 0 bis 4** heute
  und bis zu 3 weitere Tage.
- Das **Allergierisiko von 0 bis 10** des Dienstes für dieselben Tage: eine Zahl für alle Pollen in
  der Luft, die der Dienst auch auf die im Pollentagebuch gemeldeten Beschwerden stützt.
- Den **Hauptpollen**: die verfolgte Pollenart mit der höchsten Belastung heute.
- Ein Dashboard-Widget, einen Szenenauslöser „Pollenbelastung erreicht“ und eine Szenenaktion, die
  die Vorhersage in einem Satz liefert.

## Voraussetzungen

- Gladys Assistant 5.3.0 oder neuer.
- Ein persönlicher **API-Schlüssel**, kostenlos für die nicht kommerzielle Nutzung: Fordere ihn
  über das Formular von
  [polleninformation.at](https://www.polleninformation.at/en/data-interface/request-an-api-key) an
  und erkläre, dass er für deine Hausautomation ist. Der Schlüssel kommt per E-Mail.
- Internetzugang für Gladys (die Integration ruft `www.polleninformation.at` auf).

## Konfiguration

Installiere die Integration (Integrationen → Von GitHub installieren,
`https://github.com/guim31/gladys-polleninformation`), öffne ihre Konfiguration, fülle sie aus und
speichere. Lege dann die Geräte im Tab **Entdecken** an.

### Einstellungen

| Einstellung              | Standard         | Bedeutung                                                             |
| ------------------------ | ---------------- | --------------------------------------------------------------------- |
| API-Schlüssel            | —                | Der persönliche Schlüssel, den der Dienst dir geschickt hat.          |
| Orte                     | —                | Die zu beobachtenden Orte, siehe unten. Höchstens 3.                  |
| Land                     | Österreich       | Land der Vorhersage, für Orte ohne eigenen Ländercode.                |
| Verfolgte Pollen         | (leer)           | Leer: alle Pollen des Landes. Gilt auch für Hauptpollen und Auslöser. |
| Tage pro Pollenart       | Heute und morgen | Eine Funktion pro Pollenart und Tag: 1 bis 4 Tage.                    |
| Aktualisierungsintervall | 4 Stunden        | Eine Anfrage pro Ort; 3 bis 12 Stunden.                               |
| Sprache                  | Französisch      | Namen der Geräte und Funktionen, Texte der Szenen.                    |

Die Namen der Funktionen werden beim Anlegen des Geräts festgelegt: Ändere die Sprache, bevor du
die Geräte anlegst.

### Orte

Ein Ort pro Zeile oder getrennt durch `;`, geschrieben `Name: Breitengrad, Längengrad`, mit Punkt
als Dezimaltrennzeichen. Ein Ländercode ersetzt das Land der Konfiguration für einen Ort:

```
Wien: 48.21, 16.37; Salzburg: 47.80, 13.04; München: 48.14, 11.58, DE
```

Die auf zwei Dezimalstellen gerundete Position identifiziert das Gerät: Du kannst einen Ort
umbenennen, Gerät und Verlauf bleiben. Verschiebst du ihn, entsteht ein anderes Gerät.

## Geräte

| Funktion                               | Typ                 | Werte |
| -------------------------------------- | ------------------- | ----- |
| Allergierisiko gesamt (morgen…)        | ganzzahliger Zähler | 0–10  |
| Hauptpollen                            | Text                | Name  |
| Pollenbelastung — `<Pollen>` (morgen…) | ganzzahliger Zähler | 0–4   |

Die Belastungsskala des Dienstes: 0 keine, 1 gering, 2 mäßig, 3 hoch, 4 sehr hoch. Gladys hat einen
Typ „Risiko“, der aber nur 4 Stufen benennt (0 bis 3): Die genauen Skalen des Dienstes bleiben als
ganzzahlige Zähler erhalten, damit 4 „sehr hoch“ bedeutet und nicht „unbekannt“.

Die Pollen eines Geräts sind die, die der Dienst für sein Land liefert (18 in Österreich, etwa 8 in
Deutschland): Taucht eine neue Pollenart in der Antwort auf, bietet der Tab Entdecken an, das Gerät
zu aktualisieren.

## Dashboard-Widget

„Pollenvorhersage“ zeigt für einen Ort (standardmäßig den zuerst angelegten): das Allergierisiko
des Tages (live), den Hauptpollen, ein Diagramm des stündlichen Allergierisikos, die Pollen in der
Luft mit ihrer Belastung heute und morgen und eine Schaltfläche zur Website. Diagramm und
Schaltfläche lassen sich in den Einstellungen des Widgets ausblenden.

## Szenenauslöser

**Pollenbelastung erreicht**: einmal am Tag pro Pollenart und Stufe, wenn die Belastung einer
verfolgten Pollenart die gewählte Stufe erreicht, heute oder in der Vorhersage für morgen.

- Filter: der Ort, die Pollen (leer = alle), die Stufe (1 bis 4), der Tag (heute oder morgen).
- Variablen: Ort, Pollenart, Belastung (0–4) und ein Satz, fertig für eine Benachrichtigung.

Springt eine Belastung von 0 auf 3, werden die Stufen 1, 2 und 3 gesendet: „Stufe 2“ löst bei
jedem Sprung aus. Der Tag wechselt um Mitternacht in der Zeitzone von Gladys. Was er gegenüber einer
Bedingung auf das Gerät bringt: mehrere Pollenarten in einem Auslöser, die Vorhersage für morgen
und ein Ereignis pro Tag statt einem pro Aktualisierung.

## Szenenaktion

**Pollenvorhersage abrufen** für einen Ort, heute oder morgen: Allergierisiko (0–10, -1 wenn
unbekannt), höchste Pollenbelastung, Hauptpollen und ein Satz wie „Pollens — Wien, heute:
Allergierisiko 8/10. Pollen: Alternaria 3/4, Beifuß 2/4…“. Die Aktion schlägt fehl (rot), wenn
das Gerät kein Ort der Integration ist oder noch keine Vorhersage bekannt ist.

## Szenenbeispiele

- Jeden Morgen um 7:00 **Pollenvorhersage abrufen** und den Satz per Telegram senden.
- **Pollenbelastung erreicht** Stufe 3, Gräser, morgen → „Nimm heute Abend dein Antihistaminikum“
  melden.
- Allergierisiko über 6 (Bedingung auf das Gerät) → die Schlafzimmerfenster schließen.

## Datenquelle, Bedingungen und Quellenangabe

Daten: **Österreichischer Polleninformationsdienst, www.polleninformation.at** (EAN-Netz:
Pollenfallen, Modelle und die Beschwerdedaten des Pollentagebuchs). Die Bedingungen des Dienstes:

- Der Schlüssel ist persönlich und für nicht kommerzielle Nutzung kostenlos; kommerzielle Nutzung
  ist nicht erlaubt;
- etwa eine Anfrage alle 4 Stunden reicht, und der Dienst kann unverhältnismäßige Nutzung sperren:
  Die Integration fragt standardmäßig alle 4 Stunden, nie öfter als alle 3 Stunden, und nur für
  die Orte, deren Gerät existiert (plus eine Anfrage für einen Ort ohne Vorhersage, für den Tab Entdecken);
- die Herkunft der Daten wird genannt, wie es die Bedingungen für öffentliche Anwendungen
  verlangen (Bildunterschrift des Widgets).

Die API nimmt AT, CH, DE, ES, FR, GB, IT, LV, LT, PL, SE, TR und UA an, aber 2026 lieferten nur
Österreich, Deutschland, die Schweiz und Schweden Daten.

## Vergleich mit den anderen Pollen-Integrationen

- **Pollens** (`prohand/gladys-pollen`): CAMS-Modell von Copernicus auf einem 11-km-Raster, ganz
  Europa, ohne Schlüssel. Polleninformation ist die offizielle Vorhersage der EAN-Stationen, mit
  einem Allergierisiko, das sich auf gemeldete Beschwerden stützt: genauer, wo es abdeckt, aber auf
  seine Länder beschränkt und mit Schlüssel.
- **MeteoSwiss Pollen** (`William-De71/gladys-meteoswiss-pollen`): die stündlichen Messungen der
  Schweizer Stationen; in der Schweiz die bessere Wahl.
- **DWD** (`LM1LC3N7/gladys-dwd`): der Pollenflug-Gefahrenindex des Deutschen Wetterdienstes nach
  Region; Polleninformation liefert für Deutschland eine Vorhersage pro Position und das
  Allergierisiko.

## Fehlerbehebung

- **„Polleninformation lehnt den API-Schlüssel ab“**: Kopiere den Schlüssel erneut aus der E-Mail,
  speichere und starte **Schlüssel prüfen**.
- **„Keine Pollendaten für …“**: Der Dienst deckt dieses Land oder diesen Ort nicht ab; prüfe den
  Ländercode des Orts.
- **„Lehnt zu häufige Anfragen ab“**: Der Dienst hat 429 geantwortet; die Integration wartet eine
  Stunde. Wähle ein längeres Intervall oder weniger Orte.
- **Eine Pollenart fehlt**: Diese Art ist nicht in der Antwort für dieses Land oder gehört nicht zu den verfolgten Pollen.
- Logs: `LOG_LEVEL=debug` zeigt jede Aktualisierung; der Schlüssel wird nie geschrieben.

## Grenzen

- Ohne API-Schlüssel entwickelt: Anfragen und Auswertung folgen der Dokumentation und einer echten
  Antwort, aber nichts lief gegen den Live-Dienst.
- Der HTTP-Status der Fehler ist nicht dokumentiert: Ein falscher Schlüssel wird an seiner Meldung
  erkannt.
- Der Dienst aktualisiert seine Vorhersagen einige Male am Tag; häufigeres Fragen bringt nichts.
- Die Namen der Pollen und Schimmelpilze stammen für die 18 bekannten Kennungen von der Integration,
  für die anderen vom Dienst (in der Sprache der Konfiguration, wenn der Dienst sie hat).
