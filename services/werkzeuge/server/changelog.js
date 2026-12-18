// Änderungsprotokoll für /neu. Neueste Einträge oben. Bei jeder sichtbaren Änderung ergänzen.
// art: neu | besser | behoben
export const CHANGELOG = [
  {
    datum: '2026-12-18', titel: 'Diagramme und Pivot-Tabellen',
    punkte: [
      ['neu', 'Tabellen: Bereich markieren (Shift+Klick, Ziehen oder Shift+Pfeile) und „+ Diagramm“ (Balken, Linie, Torte) oder „+ Pivot“ wählen. Die Auswertung erscheint neben der Tabelle und rechnet live mit, wenn sich Zahlen ändern.'],
      ['neu', 'Agenten legen Diagramme und Pivots mit dem Werkzeug sheet_view an; beim Lesen einer Tabelle sehen sie die Ergebnisse mit.'],
      ['besser', 'Markierte Bereiche lassen sich kopieren und auf einmal leeren. Beim Excel-Export kommt jede Pivot-Tabelle als eigenes Blatt mit.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Alte Adresse leitet um',
    punkte: [
      ['behoben', 'Links auf die alte Adresse collabhub.uds.university zeigten leere Dokumente. Sie führen jetzt automatisch zu collabhub.pansophia.de, wo Anmeldung und Live-Verbindung funktionieren.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Audio-Huddles',
    punkte: [
      ['neu', 'In jedem Dokument „Huddle“: wer gerade im selben Dokument ist, kann mitsprechen. Bis zu 6 Personen, Stummschalten, Sprech-Anzeige an den Avataren.'],
      ['neu', 'Der Ton läuft direkt zwischen den Browsern (WebRTC); der Hub vermittelt nur die Verbindung und speichert nichts.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Bessere Apps',
    punkte: [
      ['neu', 'Leitfaden für Agenten (Werkzeug app_guide): was in Apps geht, die Schnittstelle collabhub und Gestaltungsregeln. Nach dem Vorbild von nod.'],
      ['besser', 'Neue Apps starten mit einem Grundgerüst in hell und dunkel im Stil des Hubs, das auch schmal neben dem Chat funktioniert.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'PowerPoint',
    punkte: [
      ['neu', 'Folien als PowerPoint herunterladen („↓ pptx“). Renderer aus Cloudflare OS.'],
      ['neu', 'PowerPoint importieren: Titel, Texte, Stichpunkte, zwei Spalten und Sprechernotizen werden zu Folien (Bilder noch nicht).'],
      ['neu', 'Für Agenten: Werkzeuge import_slides und export_slides.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Tabellen wie in Excel',
    punkte: [
      ['neu', 'Rund 140 Excel-Funktionen (SVERWEIS, SUMMEWENNS, WENNFEHLER, INDEX/VERGLEICH, Datum, Text …), deutsch mit „;“ oder englisch mit „,“. Rechenkern aus Cloudflare OS.'],
      ['neu', 'Importieren auf der Startseite: xlsx, xls, ods und csv werden zur Tabelle, Formeln bleiben erhalten.'],
      ['neu', 'In jeder Tabelle „↓ xlsx“ (mit Formeln) und „↓ csv“.'],
      ['neu', 'Für Agenten: Werkzeuge import_table und export_table.'],
      ['behoben', 'CSV-Dateien mit „;“ zerreißen deutsche Formeln nicht mehr.'],
      ['neu', 'Diese Seite: was sich geändert hat.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Eigene Adresse und App-Rechte',
    punkte: [
      ['neu', 'Neue Adresse collabhub.pansophia.de.'],
      ['neu', 'App-Rechte: Besitzer:innen legen fest, was eine App darf (Werkzeuge, KI, Speicher); wer die App nutzt, erlaubt Werkzeuge einzeln.'],
      ['besser', 'Anmeldeseite: Login-Link einfügen, danach geht es direkt weiter (z. B. zur Freigabe für Claude).'],
      ['besser', 'App-Schnittstelle heißt jetzt collabhub (werkzeuge geht weiter).'],
      ['neu', 'Protokoll zeigt, ob ein Mensch, ein Agent oder beide etwas geändert haben.'],
      ['besser', 'Markenneutral; neues Werkzeug rename.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'KI-CollabHub',
    punkte: [
      ['neu', 'Neuer Name und neue Gestaltung mit Dunkelmodus und Papierfalt-Bildern.'],
      ['neu', 'Hilfeseite zum Einbinden in Claude, Claude Code, Nod, Buzz-Agenten und die Kommandozeile; Kommandozeilen-Werkzeug collabhub.'],
      ['neu', 'Suche über alles, „Als Vorlage kopieren“, Protokoll der Agenten-Änderungen.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Erster Prototyp',
    punkte: [
      ['neu', 'Texte, Tabellen, Folien und Apps, live gemeinsam für Menschen und Agenten.'],
      ['neu', 'MCP-Server mit Anmeldung (OAuth oder Schlüssel), MCP App für die Anzeige im Chat.'],
      ['neu', 'Kommentare, Versionen und Wiederherstellen.']
    ]
  }
]
