# Anleitung Basketball Scoreboard

Diese Anleitung beschreibt die Bedienung des Scoreboards beim Spiel. Technische Details, Installation aus dem Quellcode
und Entwicklung stehen in der [README](../README.md).

- [Anleitung Basketball Scoreboard](#anleitung-basketball-scoreboard)
  - [Installation](#installation)
  - [System starten](#system-starten)
  - [Controller](#controller)
    - [Interface für Heim- \& Gastteam](#interface-für-heim---gastteam)
      - [Name](#name)
      - [Logo](#logo)
      - [Punkte](#punkte)
      - [Fouls](#fouls)
      - [Timeouts](#timeouts)
    - [Zeitmanagement](#zeitmanagement)
      - [Gameclock](#gameclock)
      - [Ballbesitzanzeigender Pfeil](#ballbesitzanzeigender-pfeil)
      - [Periode](#periode)
      - [Timeout-Uhr](#timeout-uhr)
      - [Buzzer](#buzzer)
    - [Sponsoren-Liste](#sponsoren-liste)
    - [Soundboard](#soundboard)
    - [Dropdown-Menü](#dropdown-menü)
      - [Team-Einstellungen](#team-einstellungen)
      - [Anzeige-Einstellungen](#anzeige-einstellungen)
      - [Controller-Einstellungen](#controller-einstellungen)
      - [Soundboard-Einstellungen](#soundboard-einstellungen)
      - [Spielzeit-Einstellungen](#spielzeit-einstellungen)
      - [Verlängerung ansetzen](#verlängerung-ansetzen)
      - [Anleitung](#anleitung)
      - [Reset Game](#reset-game)
    - [Dateien hochladen](#dateien-hochladen)
  - [Anzeige](#anzeige)
    - [Pregame](#pregame)
      - [Mit Sponsor of the Day](#mit-sponsor-of-the-day)
      - [Mit Sponsoren, aber ohne Sponsor of the Day](#mit-sponsoren-aber-ohne-sponsor-of-the-day)
      - [Ohne Sponsoren](#ohne-sponsoren)
    - [Game](#game)
  - [Stream](#stream)

<div style="page-break-after: always;"></div>

## Installation

Die fertige Version gibt es auf der Seite _Releases_ des GitHub-Repos. Auf dem Rechner muss nichts weiter installiert
werden.

| Rechner                           | Datei                         |
| --------------------------------- | ----------------------------- |
| Windows                           | `scoreboard-win-x64.zip`      |
| Mac mit Apple Silicon (M1, M2, …) | `scoreboard-mac-arm64.tar.gz` |
| Mac mit Intel-Prozessor           | `scoreboard-mac-x64.tar.gz`   |
| Linux                             | `scoreboard-linux-x64.tar.gz` |

Welcher Mac es ist, steht im Apple-Menü (oben links) unter _Über diesen Mac_ bei _Chip_ (Apple M…) bzw. _Prozessor_
(Intel).

1. Archiv herunterladen und den Ordner an einen festen Platz entpacken (z.B. `C:\Scoreboard`).
2. Eine Verknüpfung zu `freethrow-scoreboard.exe` auf den Desktop legen (Rechtsklick → _Senden an_ → _Desktop
   (Verknüpfung erstellen)_). Die Datei trägt das Scoreboard-Logo als Symbol.

Im Ordner liegen:

- `freethrow-scoreboard.exe` (Linux/macOS: `freethrow-scoreboard`): das Programm. Es startet das Scoreboard und öffnet
  Controller und Anzeige im Browser
- `public/`: die Oberfläche und die Buzzer-Sounds
- `LICENSE`, `THIRD_PARTY_LICENSES.txt`: die Lizenztexte

Beim ersten Start werden daneben die Ordner `db/` (Spielstände) und `uploads/` (hochgeladene Logos, Sponsoren,
Hintergründe, Sounds) angelegt, später auch die Datei `config.json` (dauerhafte Einstellungen).

### Update

nur `freethrow-scoreboard.exe` und `public/` ersetzen, `db/`, `uploads/` und `config.json` bleiben erhalten. Nach einem
Update fragen Windows und macOS beim ersten Start wieder nach, ob das Programm ausgeführt werden darf (siehe unten).

## System starten

Das Scoreboard wird über die Verknüpfung auf dem Desktop (bzw. Doppelklick auf `freethrow-scoreboard.exe`) gestartet,
auf dem Mac per Doppelklick auf `freethrow-scoreboard` (bzw. dessen Alias), unter Linux im Terminal mit
`./freethrow-scoreboard`.

Daraufhin öffnen sich im Browser zwei Tabs:

- der Controller: dieser bleibt auf dem Bildschirm des Laptops. Mit ihm wird das Scoreboard gesteuert
- die Anzeige: diese soll auf dem großen Bildschirm an der Wand angezeigt werden (einfach den Tab dort hinziehen) und
  dann im Fullscreen-Modus des Browsers angezeigt werden (<kbd>F11</kbd> drücken)

Außerdem öffnet sich noch ein kleines schwarzes Fenster im Hintergrund mit der Meldung:

```
Scoreboard ist unter http://localhost:3000/controller bzw http://localhost:3000/view zu finden.
ZUM BEENDEN DES SCOREBOARDS DIESES FENSTER SCHLIESSEN!
```

Dieses Fenster muss nicht beachtet werden (auf dem Mac ist es ein Terminal-Fenster). Zum Beenden des Scoreboards dieses
Fenster einfach schließen; der Mac fragt dabei nach, ob der laufende Prozess beendet werden soll: _Beenden_.

Ein neuer Tag beginnt immer mit einem neuen Spiel. Wird das Scoreboard am selben Tag neu gestartet (z.B. nach einem
Absturz), geht es mit dem gespeicherten Spielstand weiter.

### Erstes Starten des Scoreboards

#### Windows

Windows zeigt beim ersten Start evtl. eine SmartScreen-Warnung ("Unbekannter Herausgeber"), weil das Programm nicht
signiert ist: _Weitere Informationen_ → _Trotzdem ausführen_. Das gilt für jede neue Version: Nach einem Update kommt
die Warnung beim ersten Start noch einmal.

#### Mac

Archiv im Finder per Doppelklick entpacken und den Ordner z.B. in den Ordner _Programme_ oder den Benutzerordner
verschieben. Für den schnellen Start `freethrow-scoreboard` mit gedrückter <kbd>cmd</kbd>- und <kbd>alt</kbd>-Taste ins
Dock oder auf den Schreibtisch ziehen (legt einen Alias an). Beim ersten Start meldet macOS, dass das Programm nicht
überprüft werden kann, weil es nicht bei Apple registriert ist. Dann:

1. Die Meldung mit _Fertig_ bzw. _OK_ schließen.
2. _Systemeinstellungen_ → _Datenschutz & Sicherheit_ öffnen, nach unten scrollen und bei "freethrow-scoreboard wurde
   blockiert" auf _Dennoch öffnen_ klicken, mit dem Passwort bestätigen.
3. Das Programm erneut starten und in der Rückfrage _Dennoch öffnen_ wählen.

Bei älteren macOS-Versionen (bis 14) reicht stattdessen Rechtsklick auf die Datei → _Öffnen_. Ab dem zweiten Start kommt
keine Rückfrage mehr, bis zum nächsten Update: Jede neue Version muss beim ersten Start noch einmal so bestätigt werden.
Fragt macOS, ob das Programm eingehende Netzwerkverbindungen annehmen darf, mit _Erlauben_ antworten, sonst erreichen
andere Geräte (z.B. ein Streaming-PC) die Anzeige nicht.

<div style="page-break-after: always;"></div>

## Controller

![Controller Interface](img/anleitung_img/controller.png)

Das Interface des Controllers ist in 5 Bereiche aufgeteilt:

- [Heimteam](#interface-für-heim---gastteam) ([Name](#name), [Logo](#logo), [Punkte](#punkte), [Fouls](#fouls),
  [Timeouts](#timeouts))
- [Zeitmanagement](#zeitmanagement) ([Gameclock](#gameclock),
  [ballbesitzanzeigender Pfeil](#ballbesitzanzeigender-pfeil), [Periode](#periode), [Timeout-Uhr](#timeout-uhr),
  [Buzzer](#buzzer))
- [Gastteam](#interface-für-heim---gastteam) ([Name](#name), [Logo](#logo), [Punkte](#punkte), [Fouls](#fouls),
  [Timeouts](#timeouts))
- [Sponsoren-Liste](#sponsoren-liste) ([Logos der Sponsoren](#sponsoren-liste), die z.B. während Pausen auf der Anzeige
  durchlaufen können)
- [Soundboard](#soundboard)

Zusätzlich gibt es oben rechts ein [Dropdown-Menü](#dropdown-menü), in dem folgende Aktionen möglich sind:

### Interface für Heim- & Gastteam

Hier können der [Name](#name), das [Logo](#logo), die [Punkte](#punkte), [Fouls](#fouls) und [Timeouts](#timeouts)
gemanaged werden.

#### Name

Der Name wird in den [Team-Einstellungen](#team-einstellungen) im Dropdown-Menü geändert.

#### Logo

Das Logo wird auch auf der Anzeige angezeigt. Solange kein Logo gewählt ist (oder die Datei fehlt), wird ein Basketball
angezeigt. Ein Logo wird in den [Team-Einstellungen](#team-einstellungen) im Dropdown-Menü gewählt oder hochgeladen.

#### Punkte

Die Punkte können über zwei unterschiedliche Arten angepasst werden:

- über die Buttons unter der Anzeige der Punkte (`-1`, `+1`, `+2`, `+3`)
- über einen Klick auf die Punktzahl, woraufhin sich ein Dialog öffnet, in dem die Punktzahl eingegeben werden kann.

#### Fouls

Die Fouls werden über die Buttons neben der Anzeige der Fouls (`+`, `-`) eingegeben. Ab einer Anzahl von 5 Fouls oder
mehr wird der Hintergrund im Bereich der Anzeige der Fouls rot, um das Übertreten der Teamfouls anzuzeigen. Zu Beginn
welcher Perioden die Teamfouls zurückgesetzt werden, wird in den [Spielzeit-Einstellungen](#spielzeit-einstellungen)
festgelegt (Standard: jede Periode, aber nicht in Verlängerungen).

#### Timeouts

Die Timeouts werden über zwei Möglichkeiten gemanaged:

- `TIMEOUT`-Knopf: Durch klicken auf diesen Knopf wird ein Timeout für das entsprechende Team gestartet. Das Starten
  eines Timeouts ist nur bei stehender Gameclock möglich und wenn momentan kein anderes Timeout läuft.
- Für eine manuelle Anpassung der Anzahl der Timeouts kann auf die Anzeige der verbleibenden Timeouts geklickt werden
  und im sich öffnenden Dialog die entsprechende Zahl eingetragen werden.

Beim Starten des letzten Timeouts für eine Mannschaft erscheint ein Dialog mit dem Hinweis, dass dies das letzte Timeout
für diese Mannschaft im entsprechenden Zeitraum ist. Wie viele Timeouts es zu Beginn welcher Periode gibt und ob sie
gegen Ende einer Periode begrenzt werden, wird in den [Spielzeit-Einstellungen](#spielzeit-einstellungen) festgelegt.
Standard (`Erwachsene 4x10`): 2 Timeouts in der 1. Hälfte, 3 in der 2. Hälfte, 1 je Verlängerung. In den letzten zwei
Minuten von Q4 werden die Timeouts auf maximal 2 begrenzt, falls das Team in der 2. Hälfte noch keines genommen hat.

### Zeitmanagement

Für das Abspielen des Buzzers können die entsprechenden Knöpfe gedrückt werden. Es gibt einen `Kurzen`, `Mittleren` und
`Langen` Buzzer. Der kurze Buzzer kann z.B. für Anzeigen von Wechseln genutzt werden.

#### Gameclock

Die Gameclock kann auf zwei Arten gestartet und gestoppt werden:

- der große Button darunter mit "Play" oder "Pause"-Symbol
- durch drücken der Leertaste

Wenn die Gameclock läuft, erscheint um das Interface des Controllers ein grüner Rahmen, bei stehender Uhr ein dezenter
grauer Rahmen, um den Zustand der Gameclock schneller erfassbar zu machen.

Für manuelle Änderungen der Gameclock kann bei stehender Gameclock auf die aktuelle Zeit der Gameclock geklickt werden.
Daraufhin erscheint ein Dialog, in dem die Minuten, Sekunden und Zehntel-Sekunden angepasst werden können.

Ist als Periode `PREGAME` eingestellt, gibt es zwei Möglichkeiten die Uhr einzustellen:

- Timer mit bestimmter Ablaufzeit: Hier werden Minuten, Sekunden, Zehntelsekunden eingestellt, die ablaufen sollen und
  die Uhr wird gestartet.
- Timer bis zu bestimmter Uhrzeit starten: Hier wird die Differenz bis zur gesetzten Uhrzeit eingestellt und die Uhr
  wird gestartet.

#### Ballbesitzanzeigender Pfeil

Der Ballbesitzanzeigende Pfeil kann durch klicken auf einen der Pfeile neben der Gameclock aktiviert werden. Die
Richtung des ballbesitzenden Pfeils wird zur Halbzeit nicht automatisch gedreht, dies soll gemeinsam mit den
Schiedsrichtern geschehen.

#### Periode

Die Anzeige der Perioden und Overtimes wird mit `Bezeichnung + Zahl` (z.B. `Q 1`, `P 1`) oder `OT + Zahl` angezeigt. Die
Bezeichnung, die Anzahl und Länge der Perioden und die Pausen werden in den
[Spielzeit-Einstellungen](#spielzeit-einstellungen) festgelegt. Nach dem Ende einer Periode startet automatisch die
Pause, danach wird die Anzeige auf die folgende Periode angepasst.

Endet die letzte Periode (oder eine Verlängerung) unentschieden, erscheint der Dialog
`UNENTSCHIEDEN – VERLÄNGERUNG STARTEN?`. Mit OK startet die Pause vor der Verlängerung und danach die Verlängerung.

Für eine manuelle Anpassung der Periode kann auf die aktuelle Periode geklickt werden und im sich öffnenden Dialog die
korrekte Periode ausgewählt werden (`PREGAME`, `Q 1`, `Q 1 - PAUSE`,...).

#### Timeout-Uhr

Die Anzeige der Timeout Uhr steht standardmäßig auf `00`. Wird ein Timeout gestartet, laufen hier die 60 Sekunden des
Timeouts ab. Bei 10 Sekunden und bei 0 Sekunden ertönt automatisch ein Buzzer.

Sollte das Timeout abgebrochen werden müssen, kann auf den Knopf mit dem "Stop"-Symbol unter der Timeout-Uhr geklickt
werden. **ACHTUNG:** Dies führt nicht dazu, dass ein ggf. gestartetes Timeout wieder gut geschrieben wird!

#### Buzzer

Für das Abspielen des Buzzers kann der entsprechende Knopf gedrückt und gehalten werden. Dieser Buzzer kann z.B. für
Anzeigen von Wechseln genutzt werden. Die Buzzer zum Ende der Spielzeit, zum Ende von Pausen oder zum Ende von Timeouts
werden von alleine abgespielt.

### Sponsoren-Liste

Bei der Liste der Sponsoren gibt es folgende Möglichkeiten der Interaktion:

- Play-Knopf: Mit dem Play-Knopf wird auf der Anzeige die Liste der Sponsoren animiert durchlaufen. Dies kann nur
  während Pausen und Timeouts aktiviert werden.
- Stopp-Knopf: Mit dem Stopp-Knopf wird die Anzeige der Liste der Sponsoren gestoppt.
- Plus-Knopf: Durch das Klicken des Plus-Knopfes öffnet sich der Datei-Explorer, in dem Bilder/Logos der Sponsoren
  hochgeladen werden können. Es können mehrere Bilder auf einmal ausgewählt oder auf die Liste gezogen werden (siehe
  [Dateien hochladen](#dateien-hochladen)).
- Stern-Knopf: Mit diesem Knopf kann der Sponsor als `Sponsor of the Day` ausgewählt werden. Dieser wird auf der Anzeige
  im unteren Bereich während des Spiels dauerhaft dargestellt. Zudem wird der Sponsor of the Day während des PREGAME
  Countdowns auf der Anzeige dargestellt. Ist kein Sponsor of the Day ausgewählt, laufen während des PREGAME Countdowns
  alle Sponsoren nacheinander.
- Minus-Knopf: Bei jedem Eintrag in der Liste der Sponsoren kann auf einen Minus-Knopf geklickt werden. Durch diesen
  wird der Sponsor aus der Liste entfernt.

### Soundboard

Mit dem Soundboard können bis zu 6 eigene Sounds abgespielt werden (z. B. ein Jingle nach einem Dreier). Ein Klick auf
einen Knopf spielt seinen Sound von vorne ab; solange er läuft, ist der Knopf grün, und ein weiterer Klick stoppt ihn.
Knöpfe ohne Sound sind blass und lassen sich nicht anklicken. Name und Sound jedes Knopfs werden in den
[Soundboard-Einstellungen](#soundboard-einstellungen) im Dropdown-Menü festgelegt. Mit dem Scoreboard werden keine
Sounds mitgeliefert.

### Dropdown-Menü

Das Dropdown-Menü bietet folgende Möglichkeiten:

- [Name, Logo und Farbe der Teams ändern](#team-einstellungen)
- [Anzeige öffnen, spiegeln, Hintergrund und Text-Farbe der Anzeige ändern](#anzeige-einstellungen)
- [Farben des Controllers ändern, Teams im Controller tauschen](#controller-einstellungen)
- [Soundboard-Knöpfe benennen und Sounds hochladen](#soundboard-einstellungen)
- [Spielzeit-Einstellungen](#spielzeit-einstellungen)
- [Verlängerung ansetzen](#verlängerung-ansetzen)
- [Diese Anleitung öffnen](#anleitung)
- [Spiel zurücksetzen](#reset-game)

#### Team-Einstellungen

Mit einem Klick auf den Knopf öffnet sich ein Dialog mit je einer Spalte für das Heim- und das Gastteam:

- **NAME**: Name des Teams im Controller.
- **FARBE**: Farbe des Rahmens um die Teamhälfte im Controller, damit die Teams beim Bedienen nicht verwechselt werden.
  Die Farben erscheinen nicht auf der Anzeige.
- **LOGO**: Mit einem Klick auf ein Logo wird es ausgewählt. Die erste Kachel (Basketball) bedeutet "kein Logo". Mit
  "LOGO HOCHLADEN" öffnet sich der Datei-Explorer, in dem ein oder mehrere neue Bilder ausgewählt werden können; sie
  erscheinen danach in beiden Spalten, das zuletzt hochgeladene ist für dieses Team gleich ausgewählt. Mit dem roten ×
  an einem Logo wird es nach einer Rückfrage sofort gelöscht (nicht erst mit "Übernehmen"); Teams, die es verwenden,
  haben danach kein Logo mehr. Zum Hochladen siehe auch [Dateien hochladen](#dateien-hochladen).

Erst mit "Übernehmen" werden die Änderungen gespeichert:

- Die Einstellungen des **Heimteams** werden dauerhaft in `config.json` gespeichert und gelten damit als neuer Standard,
  auch an den folgenden Tagen und nach "Reset Game".
- Die Einstellungen des **Gastteams** gelten nur für das aktuelle Spiel. Sie werden bei "Reset Game" und an jedem neuen
  Tag zurückgesetzt (Name "GAST", Basketball-Logo, schwarzer Rahmen).

#### Anzeige-Einstellungen

Mit einem Klick auf den Knopf öffnet sich ein Dialog für die Anzeige und den Stream. Eine Vorschau zeigt, wie
Hintergrund und Text-Farbe zusammen aussehen.

- **ANZEIGE ÖFFNEN**: öffnet die Anzeige für den TV sofort in einem neuen Fenster. Im Normalfall muss der Knopf nicht
  bedient werden.
- **ANZEIGE SPIEGELN**: Ohne Häkchen zeigt die Anzeige die Teams auf denselben Seiten wie der Controller (also auch,
  wenn die Teams im Controller [getauscht](#controller-einstellungen) sind), und die Ballbesitz-Pfeile zeigen in die
  gleiche Richtung. Mit Häkchen ist die Anzeige seitenverkehrt zum Controller: Teams getauscht, Pfeile gedreht. Das ist
  z. B. nötig, wenn der Fernseher hinter dem Laptop mit dem Controller steht und die Zuschauer von der anderen Seite auf
  das Spielfeld schauen. Der Stream ist davon nicht betroffen. Die Einstellung wird in `config.json` gespeichert und
  bleibt auch an den folgenden Tagen erhalten.

- **TEXT-FARBE**: Farbe des Textes auf der Anzeige. Sie wird in der Datei `config.json` gespeichert (siehe unten) und
  bleibt über mehrere Tage und auch bei "Reset Game" erhalten.
- **HINTERGRUND**: Liste aller hochgeladenen Hintergründe. Mit dem Scoreboard wird kein Hintergrund mitgeliefert; ohne
  Hintergrundbild zeigt die Anzeige eine dunkelgraue Fläche ("Kein Hintergrundbild"). Mit einem Klick wird ein
  Hintergrund ausgewählt. Mit dem Knopf "HINTERGRUND HOCHLADEN" öffnet sich der Datei-Explorer, in dem ein oder mehrere
  hochzuladende Bilder ausgewählt werden können. Sie erscheinen danach in der Liste, das zuletzt hochgeladene ist gleich
  ausgewählt (siehe [Dateien hochladen](#dateien-hochladen)).
- **STANDARD**: Mit dem Häkchen neben einem Hintergrund wird dieser zum Standard-Hintergrund. Mit ihm beginnt jeder neue
  Tag, und auf ihn setzt "Reset Game" zurück. Es kann höchstens ein Standard gesetzt sein; ohne Häkchen gibt es keinen.
  Der Standard wird in der Datei `config.json` (neben den Ordnern `db` und `uploads`) gespeichert und bleibt daher auch
  über mehrere Tage erhalten.
- **ENTFERNEN**: Löscht den Hintergrund nach einer Rückfrage sofort (auch ohne "Übernehmen"). Ist es der gerade aktive
  Hintergrund, zeigt die Anzeige den Standard-Hintergrund (bzw. kein Bild). Ist es der Standard-Hintergrund, gibt es
  danach keinen Standard mehr.

Erst mit "Übernehmen" werden die Änderungen auf die Anzeige übertragen. Der Controller selbst zeigt kein
Hintergrundbild, siehe [Controller-Einstellungen](#controller-einstellungen).

Dauerhafte Einstellungen (Standard-Hintergrund, Text-Farbe der Anzeige, Farben des Controllers, Soundboard) speichert
das Scoreboard in der Datei `config.json` neben den Ordnern `db` und `uploads`. Sie wird beim ersten Ändern einer dieser
Einstellungen angelegt. Wird sie gelöscht, gelten wieder die Standard-Werte.

#### Controller-Einstellungen

Mit einem Klick auf den Knopf öffnet sich ein Dialog mit den Einstellungen für den Controller. Sie werden in der Datei
`config.json` gespeichert und gelten damit für jeden Browser, in dem der Controller geöffnet wird.

- **TEAMS IM CONTROLLER TAUSCHEN**: zeigt im Controller das Gastteam links und das Heimteam rechts, z. B. wenn die Bänke
  andersherum stehen. Die Anzeige folgt dem Controller (mit "Anzeige spiegeln" ist sie weiterhin seitenverkehrt zum
  Controller). Der Ballbesitz-Pfeil zeigt eine Richtung auf dem Spielfeld an und bleibt beim Tauschen unverändert.
- **HINTERGRUND-FARBE / TEXT-FARBE**: Der Controller zeigt statt des Hintergrundbildes eine einfarbige Fläche (Standard:
  Dunkelgrau mit weißer Schrift). Der Knopf "AUTOMATISCH" wählt als Text-Farbe Schwarz oder Weiß, je nachdem, was auf
  dem Hintergrund besser lesbar ist. "STANDARD WIEDERHERSTELLEN" setzt beide Farben zurück. Die Farben haben keinen
  Einfluss auf die Anzeige.

#### Soundboard-Einstellungen

Mit einem Klick auf den Knopf öffnet sich ein Dialog mit einer Zeile pro Soundboard-Knopf:

- **NAME**: Text auf dem Knopf. Ohne Namen steht dort der Dateiname des Sounds.
- **SOUND**: Auswahl aus allen hochgeladenen Sounds, oder "KEIN SOUND".
- **⏵**: Sound zum Probehören abspielen (nochmal klicken zum Stoppen).

Darunter stehen alle **HOCHGELADENEN SOUNDS**, ebenfalls mit ⏵ zum Probehören. Mit "SOUND HOCHLADEN" öffnet sich der
Datei-Explorer, in dem ein neuer Sound ausgewählt werden kann (mp3, wav, ogg, opus, m4a, aac, webm oder flac, höchstens
20 MB). Er erscheint danach in der Liste und in der Auswahl jedes Knopfs. Mit dem roten × wird ein Sound nach einer
Rückfrage sofort gelöscht (nicht erst mit "Übernehmen"); Knöpfe, die ihn verwenden, behalten ihren Namen, haben aber
keinen Sound mehr. Zum Hochladen siehe auch [Dateien hochladen](#dateien-hochladen).

Erst mit "Übernehmen" werden Namen und Sounds gespeichert. Sie stehen in `config.json` und bleiben damit auch an den
folgenden Tagen und nach "Reset Game" erhalten. Die Sound-Dateien liegen im Ordner `uploads/sounds/`.

#### Spielzeit-Einstellungen

Hier wird der Ablauf des Spiels festgelegt. Die Einstellungen können nur bei stehender Gameclock geändert werden und
gelten für den aktuellen Spieltag (an einem neuen Tag gilt wieder die Vorlage `Erwachsene 4x10`).

**ACHTUNG:** Beim Speichern wird nach einer Sicherheitsabfrage das Spiel zurückgesetzt (Punkte, Fouls, Timeouts, Uhr,
Periode, Ballbesitzpfeil). Team-Einstellungen, Hintergrund und Text-Farbe bleiben erhalten. Die Einstellungen daher vor
dem Spiel festlegen.

- **Vorlage**: lädt eine fertige Einstellung:
  - `Erwachsene 4x10`: 4 Perioden à 10 Minuten, Pausen 2 / 15 / 2 Minuten, Verlängerungen à 5 Minuten
  - `U12 8x5`: 8 Perioden à 5 Minuten, Pausen je 1 Minute (Halbzeit nach P 4: 10 Minuten), keine Timeouts

  Wird danach etwas geändert, steht die Vorlage auf `Benutzerdefiniert`.

- **Perioden-Bezeichnung**: Kürzel für die Anzeige (z.B. `Q` → `Q 1`, `P` → `P 1`).
- **Pregame-Uhr**: Länge des Countdowns vor dem Spiel.
- **Tabelle**: eine Zeile pro Periode und eine Zeile für alle Verlängerungen:
  - _Dauer_: Länge der Periode in Minuten
  - _Pause danach_: Länge der Pause nach der Periode. Nach der letzten Periode und nach Verlängerungen ist das die Pause
    vor der (nächsten) Verlängerung.
  - _TOL zu Beginn_: Timeouts beider Teams zu Beginn der Periode (leer = keine Änderung)
  - _Fouls zurücksetzen_: Teamfouls zu Beginn der Periode auf 0 setzen
  - _Warn-Buzzer_: kurzer Buzzer so viele Sekunden vor dem Ende der Pause (z.B. `30`). Leer = kein Buzzer. Standard: 30
    Sekunden, außer in der Halbzeit von `Erwachsene 4x10`.
  - _TOL-Begrenzung_: Timeouts werden auf `max` begrenzt, sobald weniger als `ab Restzeit` Minuten übrig sind
- Mit `+ PERIODE` / `− PERIODE` werden Perioden hinzugefügt oder entfernt.

#### Verlängerung ansetzen

Dieser Knopf startet die Pause vor der (nächsten) Verlängerung, danach die Verlängerung mit den Werten aus den
[Spielzeit-Einstellungen](#spielzeit-einstellungen) (Standard: 5 Minuten, 1 Timeout, Fouls werden nicht zurückgesetzt).
Normalerweise wird er nicht gebraucht, weil bei Unentschieden automatisch nachgefragt wird.

Eine Verlängerung kann nur nach der letzten Periode, bei abgelaufener Gameclock und gleichem Score beider Teams
angesetzt werden.

#### Anleitung

Öffnet diese Anleitung in einem neuen Tab (`http://<Rechner>:3000/doc`, auch über die Startseite erreichbar). Der
Controller läuft im alten Tab weiter.

#### Reset Game

DIESER KNOPF SOLLTE NICHT IN LIVE-SPIELEN BEDIENT WERDEN!!! Mit diesem Knopf werden alle Einstellungen und Eingaben auf
den Standard-Wert zurückgesetzt!

### Dateien hochladen

Sponsoren-Logos ([Sponsoren-Liste](#sponsoren-liste)), Team-Logos ([Team-Einstellungen](#team-einstellungen)),
Hintergründe ([Anzeige-Einstellungen](#anzeige-einstellungen)) und Sounds
([Soundboard-Einstellungen](#soundboard-einstellungen)) werden über den Controller hochgeladen. Für alle gilt:

Hochgeladene Dateien werden unter einem vereinfachten Namen gespeichert: Umlaute werden ersetzt (ä → ae, ß → ss),
Leerzeichen und Sonderzeichen werden zu `_` (aus `Bäckerei Müller #1.png` wird `Baeckerei_Mueller_1.png`). Ein Name ohne
lateinische Buchstaben oder Ziffern (z. B. nur chinesische Zeichen) wird abgelehnt; dann die Datei vorher umbenennen.

Als Bilder (Logos, Sponsoren, Hintergründe) werden PNG, JPG, WebP, GIF, BMP, AVIF und SVG angenommen. Sie werden beim
Hochladen auf eine passende Größe verkleinert; GIF, BMP, AVIF und SVG werden dabei in PNG umgewandelt (aus `logo.svg`
wird `logo.png`, von animierten GIFs bleibt das erste Bild). HEIC-Fotos vom iPhone gehen nicht, sie müssen vorher z. B.
als JPG exportiert werden.

Gibt es eine Datei mit demselben Namen schon (auch nach dem Umbenennen, z. B. `logo.svg` → `logo.png`), fragt der
Controller vor dem Hochladen nach: "ERSETZEN" überschreibt die vorhandene Datei, "ÜBERSPRINGEN" lädt nur die neuen
Dateien hoch (bzw. "ABBRECHEN", wenn es keine neuen gibt). Ein ersetztes Bild erscheint sofort auf allen offenen
Anzeigen, ohne sie neu zu laden.

Statt über den Knopf und den Datei-Explorer lassen sich Dateien auch einfach mit der Maus hineinziehen: auf die
Sponsoren-Liste, in die Spalte eines Teams (Logos), auf den Dialog ANZEIGE-EINSTELLUNGEN (Hintergründe) oder in den
Bereich HOCHGELADENE SOUNDS. Beim Darüberziehen legt sich eine farbige, gestrichelt umrandete Fläche über den Bereich;
in der Mitte steht, was hochgeladen wird. In den Dialogen weist unter dem Knopf zum Hochladen ein kurzer Text darauf
hin, bei den Sponsoren der Tooltip am Plus-Knopf.

<div style="page-break-after: always;"></div>

## Anzeige

Die Anzeige muss nicht bedient werden. Sie muss nur auf den Fernseher gezogen werden und mit <kbd>F11</kbd> in
Fullscreen gesetzt werden.

Nachfolgend kommen Screenshots von unterschiedlichen Anzeigen-Interfaces.

### Pregame

Ist als Periode `PREGAME` eingestellt, wird eines der drei Interfaces angezeigt, je nachdem ob Sponsoren vorhanden sind
bzw ob ein Sponsor of the Day gesetzt ist.

#### Mit Sponsor of the Day

![Anzeige Interface Pregame Sponsor of the Day](img/anleitung_img/view_pregame_sponsor_of_the_day.png)

#### Mit Sponsoren, aber ohne Sponsor of the Day

![Anzeige Interface Pregame Sponsoren](img/anleitung_img/view_pregame_sponsors.png)

#### Ohne Sponsoren

![Anzeige Interface Pregame Ohne Sponsoren](img/anleitung_img/view_pregame_no_sponsors.png)

### Game

Während des Spiels ist das folgende Interface die Standard-Anzeige.

![Anzeige Interface](img/anleitung_img/view.png)

Wird während einer Pause oder bei stehender Gameclock der "Play"-Knopf der Sponsoren geklickt, sieht das Interface so
aus:

![Anzeige Interface](img/anleitung_img/view_sponsors.png)

## Stream

Unter `http://<Rechner>:3000/stream` gibt es eine kompakte Score-Leiste (Logos, Punkte, Fouls, Uhr, Periode), z.B. als
Browser-Quelle in OBS für einen Live-Stream. Sie wird wie die Anzeige nur über den Controller gesteuert. Hintergrund und
Text-Farbe kommen aus den [Anzeige-Einstellungen](#anzeige-einstellungen), die Teams werden nicht getauscht oder
gespiegelt. Läuft der Stream auf einem anderen Rechner, muss dieser im selben Netzwerk sein; statt `<Rechner>` dann die
IP-Adresse des Laptops mit dem Scoreboard eingeben.
