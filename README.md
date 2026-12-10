<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/logo/freethrow-logo-dark.svg" />
  <img alt="FreeThrow Logo" src="docs/img/logo/freethrow-logo.svg" width="360" />
</picture>

# FreeThrow

**Free open-source basketball scoreboard for clubs**

FreeThrow ist eine kostenlose Open-Source-Anzeigetafel für Basketball-Heimspiele von Vereinen. Sie läuft komplett lokal
auf einem Laptop am Kampfgericht: Ein kleiner Node-Server stellt im Browser drei Oberflächen und die Anleitung bereit:

| Route         | Zweck                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------- |
| `/controller` | Bedienung am Kampfgericht: Punkte, Fouls, Timeouts, Spieluhr, Buzzer, Sponsoren, Soundboard          |
| `/view`       | Vollbild-Anzeige für die Zuschauer auf dem Hallen-TV (nur lesend)                                    |
| `/stream`     | kompakte Score-Leiste als Overlay für einen Live-Stream, z.B. als Browser-Quelle in OBS (nur lesend) |
| `/doc`        | die [Anleitung](docs/Anleitung.md) als Webseite (auch offline)                                       |

![Controller](docs/img/anleitung_img/controller.png)

**Funktionen**

- Spieluhr mit Zehntelsekunden, Pausen, Timeout-Uhr und automatischen Buzzern
- frei einstellbarer Spielablauf (Anzahl und Länge der Perioden, Pausen, Timeouts, Teamfouls, Verlängerungen), mit
  Vorlagen (`Erwachsene 4x10`, `U12 8x5`). Man könnte also auch alternative Modi für Turniere oder Ähnliches nutzen.
- Team-Logos, Hintergrundbilder und Sponsoren-Logos per Upload, Sponsoren-Karussell und "Sponsor of the Day"
- Spielstand wird laufend gespeichert: nach einem Neustart am selben Tag geht es nahtlos weiter
- keine Internetverbindung nötig, keine Installation auf dem Spiel-Laptop (portable Version für Windows, macOS und
  Linux)

Die Oberfläche ist auf Deutsch. **Die Bedienung ist in der [Anleitung](docs/Anleitung.md) beschrieben.**

## Installation

### Fertige Version (empfohlen)

Unter [Releases](https://github.com/lukasberberich/freethrow-basketball-scoreboard/releases) gibt es
`scoreboard-win-x64.zip`, `scoreboard-linux-x64.tar.gz` und für den Mac `scoreboard-mac-arm64.tar.gz` (Apple Silicon, M1
und neuer) bzw. `scoreboard-mac-x64.tar.gz` (Intel). Entpacken und `freethrow-scoreboard.exe` (Linux/macOS:
`freethrow-scoreboard`) starten; Node.js wird nicht benötigt. Details stehen in der
[Anleitung](docs/Anleitung.md#installation).

#### Update

Neben dem Programm legt das Scoreboard beim Betrieb eigene Daten an. Diese bei einem Update **nicht löschen oder
überschreiben**:

- `db/`: Spielstände (eine Datenbank pro Tag)
- `uploads/`: hochgeladene Logos, Sponsoren und Hintergründe
- `config.json`: dauerhafte Einstellungen (Heimteam, Farben, Standard-Hintergrund, Spiegeln)

So geht's:

1. Scoreboard beenden (das schwarze Konsolenfenster bzw. das Terminal-Fenster schließen).
2. Neue Version herunterladen und entpacken.
3. Im bestehenden Ordner `freethrow-scoreboard.exe` (Linux/macOS: `freethrow-scoreboard`) und den Ordner `public/` durch
   die neuen ersetzen, ebenso `LICENSE` und `THIRD_PARTY_LICENSES.txt`. Den Ordner `public/` vorher löschen, damit keine
   alten Dateien liegen bleiben.
4. Scoreboard wie gewohnt starten. Windows und macOS fragen beim ersten Start einer neuen Version wieder nach, ob das
   Programm ausgeführt werden darf (es ist nicht mit einem Zertifikat signiert, jede Version gilt als neues Programm).
   Wie beim ersten Start bestätigen, siehe [Anleitung](docs/Anleitung.md#installation).

Alternativ die neue Version in einen frischen Ordner entpacken und `db/`, `uploads/` und `config.json` aus dem alten
Ordner hineinkopieren.

### Aus dem Quellcode

Der Start aus dem Quellcode ist für die Entwicklung gedacht; für den Einsatz in der Halle die fertige Version nutzen.

Voraussetzung: [Node.js](https://nodejs.org) 26 (mindestens 22.13 für `node:sqlite`; zum Bauen der portablen Version
mindestens 25.5).

```bash
git clone https://github.com/lukasberberich/freethrow-basketball-scoreboard.git
cd freethrow-basketball-scoreboard
npm install && npm install --prefix app

npm run build --prefix app      # Tests ausführen und Client bauen (app/dist)
node app/server/main.js         # http://localhost:3000/controller
```

| Option   | Wirkung                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `--host` | lauscht auf `0.0.0.0` statt `127.0.0.1`, damit andere Geräte (z.B. ein Streaming-PC) `/view` oder `/stream` öffnen können |
| `--open` | öffnet nach dem Start Controller und Anzeige im Standard-Browser                                                          |
| `--dev`  | ausführliches Logging, liefert `app/client/public` statt `app/dist` aus (für den Vite-Dev-Server)                         |

Der Server nutzt Port **3000** (HTTP) und **8080** (WebSocket).

Die Laufzeitdaten (`db/`, `uploads/`, `config.json`) liegen im Ordner `data/`. Er ist nicht im Repo (`.gitignore`) und
bleibt bei einem Update erhalten:

```bash
git pull
npm install && npm install --prefix app
npm run build --prefix app
```

Danach den Server neu starten. Den Ordner `data/` nicht löschen (z.B. nicht mit `git clean -x`).

### Start der portablen Version

Die portable Version (`freethrow-scoreboard.exe` bzw. `freethrow-scoreboard`) braucht kein Start-Skript: Sie verhält
sich immer wie mit `--host --open`, lauscht also im Netzwerk und öffnet Controller (`/controller`) und Anzeige (`/view`)
im Standard-Browser. Mit `--no-open` bleibt der Browser zu. Der Server läuft weiter, bis sein Konsolenfenster
geschlossen wird (Linux/macOS: `Strg+C` bzw. `ctrl+C` im Terminal). Die Windows-Version trägt das Favicon als Symbol und
eigene Versionsinfos (Eigenschaften → Details); unter Linux und macOS hat ein einzelnes Programm kein eingebettetes
Symbol. Die Mac-Version ist nur ad hoc signiert (ohne Apple-Entwickler-ID, nicht notarisiert), daher warnt macOS beim
ersten Start ([Anleitung](docs/Anleitung.md#installation)).

### Portable Version bauen

```bash
npm run package          # Windows und Linux, auf einem Mac zusätzlich macOS
npm run package:win      # nur eine Plattform; ebenso package:linux und package:mac (Apple Silicon und Intel)
```

Das Ergebnis liegt in `release/scoreboard-<plattform>/` (`win-x64`, `linux-x64`, `mac-arm64`, `mac-x64`): das Programm
als Node [Single Executable Application](https://nodejs.org/api/single-executable-applications.html), die gebaute
Oberfläche (`public/`), `LICENSE` und `THIRD_PARTY_LICENSES.txt`. Die Mac-Versionen lassen sich überall bauen, aber nur
auf einem Mac signieren (`codesign`); ohne Signatur startet macOS sie nicht.

Wird ein Versions-Tag gepusht, baut GitHub Actions alle Versionen (Windows und Linux unter Linux, macOS auf einem
Mac-Runner) und hängt sie an ein Release. Die Release-Notizen ([scripts/release-notes.sh](scripts/release-notes.sh))
bestehen aus der Nachricht des Tags und darunter der Liste der Commits seit dem letzten Tag:

```bash
git tag -a v1.2.0 --cleanup=verbatim -F notes.md   # notes.md: Markdown, z. B. "## Neu" mit Stichpunkten
git push --tags
```

`--cleanup=verbatim` ist nötig, weil Git sonst Zeilen mit `#` (Markdown-Überschriften) aus der Nachricht entfernt. Ohne
Nachricht (`git tag v1.2.0`) gibt es nur die Commit-Liste. Ein Test-Build ohne Release: _Actions_ → _Release_ → _Run
workflow_ (Dateien 30 Tage am Lauf verfügbar).

## Sicherheit

Das Scoreboard ist für den Betrieb in einem **vertrauenswürdigen lokalen Netzwerk** gedacht. Es gibt keine Anmeldung:
Wer den Server erreicht, kann den Spielstand ändern und Dateien hochladen. Ohne `--host` ist der Server nur auf dem
eigenen Rechner erreichbar. Die portable Version startet mit `--host` und ist damit im ganzen Netzwerk erreichbar. Sie
daher nicht in offenen WLANs (z.B. Gäste-WLAN der Halle) betreiben, oder die Ports 3000 und 8080 in der Firewall nur für
vertrauenswürdige Geräte freigeben.

## Technik

- **Server**: Node.js ohne Framework, [`ws`](https://github.com/websockets/ws) für WebSockets, `node:sqlite` zum
  Speichern. Keine nativen Abhängigkeiten, damit die portable Version als einzelne Datei funktioniert.
- **Client**: [SolidJS](https://www.solidjs.com) mit Vite, reines JavaScript. Die Anleitung (`docs/Anleitung.md`) wird
  beim Build mit [marked](https://marked.js.org) zu HTML und ist unter `/doc` Teil des Clients.
- **Kommunikation**: Alle Oberflächen sind per WebSocket mit dem Server verbunden. Der Controller enthält die Spiellogik
  (Uhren, Perioden, Buzzer) und schickt jede Änderung an den Server, der sie speichert und an Anzeige und Stream
  weitergibt.
- **Daten**: Pro Tag eine SQLite-Datenbank in `data/db/` (portabel: `db/` neben dem Programm). Uploads liegen in
  `data/uploads/`, dauerhafte Einstellungen (Heimteam, Farben, Standard-Hintergrund) in `data/config.json`.

### Projektstruktur

| Pfad          | Inhalt                                                             |
| ------------- | ------------------------------------------------------------------ |
| `app/server/` | Node-Server                                                        |
| `app/client/` | SolidJS-Client (Controller, Anzeige, Stream), Sounds und Schriften |
| `app/shared/` | Code für Server und Client (Namen der WebSocket-Actions)           |
| `docs/`       | [Anleitung](docs/Anleitung.md), Screenshots                        |
| `scripts/`    | Bau der portablen Version, Erzeugen des Buzzer-Sounds              |
| `data/`       | Laufzeitdaten (nicht im Repo)                                      |

### Entwicklung

```bash
node app/server/main.js --dev      # Server mit ausführlichem Logging
npm run dev --prefix app           # Vite-Dev-Server, dann http://localhost:4200/controller öffnen
npm test                           # Tests (Vitest)
```

Das Repo enthält eine Devcontainer-Konfiguration und VS-Code-Startkonfigurationen (`Launch Node + Front`). Hinweise für
KI-Agenten und eine ausführlichere Architekturbeschreibung stehen in [AGENTS.md](AGENTS.md).

## Lizenz

Copyright (C) 2026 Lukas Berberich

Das Scoreboard ist freie Software unter der [GNU General Public License v3.0](LICENSE) oder (nach Wahl) einer späteren
Version (`GPL-3.0-or-later`). Es darf genutzt, verändert und weitergegeben werden, auch kommerziell. Wer es (verändert
oder unverändert) weitergibt, muss den Quellcode mitliefern und es wieder unter derselben Lizenz stellen.

Die mitgelieferten Schriften haben eigene Lizenzen, die jeweils im Ordner der Schrift liegen
(`app/client/public/fonts/`). Die Lizenzen der übrigen fremden Software (Node.js, npm-Pakete) werden beim Bauen der
portablen Version in `THIRD_PARTY_LICENSES.txt` gesammelt.
