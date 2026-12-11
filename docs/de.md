# Escea

Verbinde deine **Escea**-Gaskamine mit Gladys, in deinem lokalen Netzwerk, mit dem Protokoll der
Escea-App: ohne Cloud.

> **Ohne die Hardware entwickelt: Rückmeldungen willkommen.** Die Integration folgt der
> Spezifikation des Escea-Netzwerkprotokolls und der von Home Assistant genutzten Bibliothek
> `pescea` und wird gegen einen simulierten Kamin getestet. Erzähl uns im Gladys-Forum, wie sie
> sich mit deinem verhält.

## Was du bekommst

Ein Gerät pro Kamin:

- **Feuer** ein/aus;
- **Solltemperatur**, 4 bis 30 °C in ganzen Grad;
- **Raumtemperatur**, vom Kamin gemessen (ganze Grad);
- **Gebläse-Boost** und **Nur Flammeneffekt**, zwei Schalter, die sich ausschließen (beide aus:
  automatisches Gebläse);
- **Online** oder nicht.

## Voraussetzungen

- Gladys 5.2.0 oder neuer.
- Ein Escea-Gaskamin mit Netzwerkmodul (das, mit dem die Escea-App spricht), im selben lokalen
  Netzwerk wie Gladys, mit einer **festen IP-Adresse** (DHCP-Reservierung in deinem Router).
- Sonst nichts: Der Kamin verlangt im lokalen Netzwerk kein Passwort.

## Konfiguration

| Einstellung                | Was einzugeben ist                                                                  |
| -------------------------- | ----------------------------------------------------------------------------------- |
| Adressen der Kamine        | IP-Adressen, durch Kommas getrennt, z. B. `192.0.2.10`. Leer: die Suche verwenden.  |
| Aktualisierungsintervall   | 10 s bis 1 min (standardmäßig 30 s). Jedes Mal ein kleiner UDP-Austausch pro Kamin. |
| Befehle erlauben           | Standardmäßig aus: siehe unten.                                                     |
| Sprache der Funktionsnamen | Namen der Funktionen eines neuen Kamins.                                            |

Speichere und nutze dann **Verbindung testen**: Das zeigt die Seriennummer jedes Kamins, ob er
an ist und die Raumtemperatur, oder warum er nicht antwortet. Die Kamine erscheinen dann im Tab
**Entdecken**: Füge sie hinzu.

## Suche

Der Tab **Entdecken** kann auch suchen: Gladys sendet die Anfrage „Kamine suchen“ des Protokolls
per Broadcast in dein Netzwerk (UDP-Port 3300, den du auf dem Installationsbildschirm erlaubst)
und bietet die Kamine an, die antworten. Je nach Firmware schickt der Kamin seine Antwort dorthin,
wo Gladys nicht lauscht: Findet die Suche nichts, gib die Adresse in der Konfiguration ein. Einmal
hinzugefügt, wird ein Kamin unter seiner letzten bekannten Adresse gelesen, auch wenn sie nicht in
der Konfiguration steht, und unter einer neuen Adresse wiedergefunden, sobald du sie eingibst.

## Befehle

Solange **Befehle erlauben** aus ist, liest Gladys die Kamine nur: Jede Änderung wird abgelehnt,
in Rot. Ist es an, lassen sich Feuer, Solltemperatur, Gebläse-Boost und Flammeneffekt über das
Gerät, das Widget und Szenen steuern. Die allgemeinen Schalterbefehle des Kerns („Schalter
ein-/ausschalten“ in einer Szene oder im Chat) erreichen dann auch das Feuer. Das Widget fragt vor
dem Ein- oder Ausschalten nach.

Ein Gasfeuer, das niemand beaufsichtigt, ist ein Risiko: Erlaube die Befehle nur, wenn du
akzeptierst, dass eine Szene oder ein falscher Tipp den Kamin zündet.

Wie sich der Kamin verhält:

- Nach dem Ein- oder Ausschalten braucht er etwa eine Minute bis zum nächsten Befehl: Gladys
  sagt, wie viele Sekunden du warten musst. Das Ausschalten wird immer gesendet, auch in dieser
  Minute oder wenn der Kamin unerreichbar scheint.
- Gebläse-Boost und Flammeneffekt werden abgelehnt, solange das Feuer aus ist (Gladys liest den
  Kamin direkt davor): Der Kamin würde von selbst zünden. Einen einschalten schaltet den anderen
  aus; einen ausschalten lässt den anderen, wie er ist.
- Ein Befehl, den der Kamin nicht bestätigt, kann trotzdem ausgeführt werden: Prüfe den Zustand,
  bevor du es erneut versuchst.

## Szenen

Auslöser **Escea: Solltemperatur erreicht**: Der Kamin ist an und der Raum hat gerade seine
Solltemperatur erreicht (beim vorherigen Lesen lag er darunter). Filter nach Kamin. Variablen:
Name des Kamins, Raumtemperatur, Solltemperatur. Er löst nie beim Start der Integration aus und
nie, wenn ein unerreichbarer Kamin zurückkommt.

Aktion **Escea-Kaminbefehl** (braucht „Befehle erlauben“): einschalten, auf Wunsch zuerst mit
Solltemperatur, oder ausschalten (die Temperatur wird dann ignoriert). Die Aktion schlägt rot fehl, wenn
der Kamin ablehnt oder nicht antwortet.

## Dashboard

Das Widget **Escea** zeigt Raum- und Solltemperatur, dann Feuer und Gebläsemodus. Mit erlaubten
Befehlen kommen **Einschalten**, **Ausschalten**, eine Taste mit Formular für die Solltemperatur
und, solange das Feuer an ist, **Boost** und **Nur Flamme** hinzu (erneut tippen: zurück zum
automatischen Gebläse). Die Einstellung **Ausblenden** entfernt den Zustandsblock, die
Ein/Aus-Tasten, die Sollwert-Taste oder die Gebläse-Tasten.

## Grenzen

- Ohne die Hardware entwickelt: Das Protokoll stammt aus der Escea-Spezifikation und aus pescea;
  das genaue Verhalten jedes Modells und jeder Firmware ist nicht bekannt. Sag es uns.
- Die Zeitprogramme des Kamins bleiben in der Escea-App.
- Temperaturen in ganzen Grad: So sendet sie der Kamin.
- Das Protokoll hat kein Passwort: Jeder in deinem lokalen Netzwerk kann den Kamin steuern, wie
  mit der Escea-App.
- Die Suche findet eventuell nichts (siehe oben): Dann musst du die Adresse eingeben.

## Fehlerbehebung

- **Antwortet nicht**: Prüfe die Adresse, ob der Kamin Strom hat und in der Escea-App antwortet
  und ob Gladys und der Kamin im selben Netzwerk sind. Eine Firewall muss UDP-Port 3300
  durchlassen.
- **Kein Escea-Kamin**: Ein anderes Gerät hat unter dieser Adresse geantwortet.
- **Nicht erreichbar** (Online auf 0): Der Kamin hat zweimal hintereinander nicht geantwortet;
  seine letzten Werte bleiben. Er wird anhand seiner Seriennummer neu erkannt, sobald er antwortet.
- Protokolle: Setze `LOG_LEVEL=debug`, um jeden Austausch zu sehen.

## Danksagung

Gebaut auf der Spezifikation der Netzwerkkommunikation der Escea-Kamine und auf dem, was
[pescea](https://github.com/lazdavila/pescea) (Laz Davila, GPL-3.0) über die Kamine gelernt hat,
wie es die Home-Assistant-Integration `escea` (Apache 2.0) nutzt. Es wurde kein Code kopiert.
Nicht mit Escea verbunden.
