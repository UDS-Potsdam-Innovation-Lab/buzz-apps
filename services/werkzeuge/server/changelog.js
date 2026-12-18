// Änderungsprotokoll für /neu. Neueste Einträge oben. Bei jeder sichtbaren Änderung ergänzen.
// art: neu | besser | behoben
// medien (optional): Bilder (.webp) oder kurze Clips (.mp4, ohne Ton, Schleife) aus web/neu, je hell und dunkel.
// Wo ein Bild oder Clip etwas besser erklärt als Text, gehört eins dazu (Jans Wunsch).
export const CHANGELOG = [
  {
    datum: '2026-12-18', titel: 'Kacheln mit Vorschau',
    medien: [{ hell: 'kacheln-light.webp', dunkel: 'kacheln-dark.webp', alt: 'Vier Kacheln auf der Übersicht mit Vorschaubildern: eine App, die erste Folie eines Foliensatzes, ein Tabellenausschnitt und der Anfang eines Textes.' }],
    punkte: [
      ['neu', 'Jede Kachel auf der Übersicht zeigt jetzt eine Vorschau: bei Folien die erste Folie im Design des Satzes, bei Tabellen die ersten Zellen, bei Texten Überschriften und Anfang, bei Apps ein kleines Fenster mit dem Titel. Die Vorschau erneuert sich, sobald sich etwas ändert.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Beta mit Versionsnummer',
    punkte: [
      ['besser', 'Im Kopf steht jetzt „Beta“ statt „Prototyp“, dazu die Version (die ersten Zeichen des Commits). Bei einer Fehlermeldung hilft es, sie mit anzugeben.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Folien: Tabelle, Diagramm, Karten und Zeitstrahl',
    medien: [{ hell: 'layouts-light.webp', dunkel: 'layouts-dark.webp', alt: 'Vier neue Folien-Layouts: Säulendiagramm mit zwei Reihen, Tabelle, drei Karten nebeneinander und ein Zeitstrahl mit drei Schritten.' }],
    punkte: [
      ['neu', 'Vier neue Layouts: Tabelle, Diagramm (Balken, Linie, Torte), Karten und Zeitstrahl. Alles steht als einfacher Text im Feld: eine Markdown-Tabelle, Zeilen wie „März: 25“ oder eine Liste wie „- 2025: Pilot“. Beim Umstellen auf ein neues Layout erscheint ein Beispiel.'],
      ['neu', 'Diagramm und Tabelle lassen sich aus einer CollabHub-Tabelle füllen: Tabelle und Bereich wählen (z. B. A1:C5), „Übernehmen“. Ein zweiter Klick holt die aktuellen Werte.'],
      ['neu', 'Im PowerPoint-Export werden Diagramme echte PowerPoint-Diagramme mit eingebetteten Daten, die sich dort weiter bearbeiten lassen. Tabelle, Karten und Zeitstrahl kommen in den Farben des Designs mit.'],
      ['neu', 'Agenten nutzen die Layouts über slides_edit (table, chart, cards, timeline) und können ein Diagramm mit from_sheet direkt aus einer Tabelle füllen.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Text-Editor mit Formatierleiste',
    medien: [{ hell: 'toolbar-light.webp', dunkel: 'toolbar-dark.webp', alt: 'Text-Editor mit Leiste über dem Text: Absatzformat, fett, kursiv, durchgestrichen, Code, Link, Listen, Checkliste, Zitat, Tabelle, Trennlinie, Rückgängig.' }],
    punkte: [
      ['neu', 'Über dem Text steht jetzt eine Leiste zum Formatieren: Überschrift 1–3, fett, kursiv, durchgestrichen, Code, Link, Aufzählung, nummerierte Liste, Checkliste, Zitat, Tabelle und Trennlinie. Ein zweiter Klick nimmt das Format wieder weg.'],
      ['neu', 'Tastenkürzel: ⌘/Strg+B fett, +I kursiv, +K Link, +E Code; ⌘/Strg+⌥/Alt+1–3 Überschrift, +0 normaler Text. Die Kürzel stehen auch im Hinweis der Knöpfe.'],
      ['besser', 'Rückgängig und Wiederholen (Knöpfe und ⌘/Strg+Z) nehmen nur eigene Änderungen zurück, nicht die von anderen Personen oder Agenten im selben Text.'],
      ['besser', 'Markierter Text ist im dunklen Modus wieder gut lesbar; Checklisten zeigen in der Vorschau Kästchen statt Punkte.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Folien direkt auf der Folie bearbeiten',
    medien: [{ hell: 'direkt-light.webp', dunkel: 'direkt-dark.webp', alt: 'Text wird direkt auf der Folie bearbeitet, das Feld rechts zieht live mit.' }],
    punkte: [
      ['neu', 'Titel und Text lassen sich direkt auf der Folie bearbeiten: hineinklicken und tippen. Text bleibt Markdown (z. B. „- “ für Stichpunkte, **fett**); beim Verlassen erscheint er formatiert. Enter oder Esc beendet das Bearbeiten des Titels.'],
      ['besser', 'Das gilt auch für importierte PowerPoint-Folien. Die Felder rechts bleiben und ziehen live mit.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Folien: Designs wie eine Masterfolie',
    medien: [{ hell: 'design-light.webp', dunkel: 'design-dark.webp', alt: 'Foliensatz mit der Vorlage „Klassisch“: Reiter Design mit Vorlagen, Farben, Schrift, Logo, Fußzeile und Foliennummern.' }],
    punkte: [
      ['neu', 'Reiter „Design“ neben „Folie“: ein Design für alle Folien eines Satzes, wie eine Masterfolie. Fünf Vorlagen (Minze, Klassisch, Nacht, Papier, Kontrast) oder eigene Farben für Hintergrund, Text, Akzent, Titel- und Kapitelfolien, dazu Schrift, Logo, Fußzeile und Foliennummern.'],
      ['neu', 'Ist eine Farbkombination schwer lesbar, warnt der Design-Bereich mit dem Kontrastwert.'],
      ['neu', 'Beim PowerPoint-Export landen Farben und Schrift im Master der Datei; Logo, Fußzeile und Nummern stehen auf jeder Folie. Beim Import übernimmt CollabHub Farben und Schrift aus dem Master der pptx.'],
      ['neu', 'Agenten setzen das Design mit dem Werkzeug slides_theme und sehen es beim Lesen eines Foliensatzes.']
    ]
  },
  {
    datum: '2026-12-18', titel: '„Neu“ seitenweise, Kopfzeile durchscheinend, Feedback',
    punkte: [
      ['neu', 'Unten auf jeder Seite und in der Hilfe: „Fehler oder Idee melden“. Der Link öffnet ein neues Issue im öffentlichen Code-Verzeichnis.'],
      ['besser', 'Diese Seite zeigt zuerst die neuesten 10 Einträge; ältere kommen mit „Ältere laden“ dazu, auch ohne JavaScript.'],
      ['besser', 'Die feste Kopfzeile ist leicht durchscheinend; darunter vorbeiziehende Inhalte erscheinen weichgezeichnet.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Kopfzeile bleibt stehen',
    punkte: [
      ['besser', 'Auf der Übersicht, unter „Neu“ und in der Hilfe bleibt die Kopfzeile beim Scrollen oben stehen; Sprungmarken in der Hilfe landen nicht mehr darunter.'],
      ['behoben', 'In der Hilfe stand bei der Buzz-Anleitung statt der Server-Adresse ein Platzhalter.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Agenten: Tabellen in Ausschnitten, Listen seitenweise',
    punkte: [
      ['besser', 'Agenten sehen beim Lesen einer Tabelle auch die übergelaufenen Ergebnisse von FILTER, SORTIEREN und Co. und wissen, welche Zellen sie nicht beschreiben sollen.'],
      ['neu', 'Große Tabellen lesen Agenten jetzt in Ausschnitten (z. B. A1:F200), statt alles auf einmal zu laden.'],
      ['neu', 'Agenten blättern bei list und search seitenweise (Standard 50, höchstens 200 je Abruf), statt immer alles auf einmal zu bekommen.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Übersicht bleibt schnell, auch mit vielen Dokumenten',
    punkte: [
      ['besser', 'Die Übersicht zeigt die neuesten 24 Dokumente, weitere mit „Mehr laden“. Die Filter Meine, Mit mir geteilt und die Arten fragen dabei den Server und finden so auch ältere Dokumente.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Folien: Referentenansicht, PDF, Bilder hochladen',
    medien: [{ hell: 'referent-light.webp', dunkel: 'referent-dark.webp', alt: 'Referentenansicht: links die aktuelle Folie, rechts die nächste Folie und die Sprechernotizen, unten Weiter, Zeit und Uhr.' }],
    punkte: [
      ['neu', 'Referentenansicht (Pfeil neben „Präsentieren“): ein zweites Fenster, das die aktuelle und die nächste Folie, die Sprechernotizen, die Zeit seit Beginn und die Uhrzeit zeigt. Weiterschalten geht in beiden Fenstern.'],
      ['neu', 'Folien als PDF: Im Menü „↓“ öffnet „PDF (Drucken)“ alle Folien im Druckdialog, dort „Als PDF sichern“ wählen.'],
      ['neu', 'Bilder für Folien direkt hochladen (PNG, JPEG, GIF, WebP bis 8 MB), statt eine Adresse einzutragen. Sie kommen auch in den PowerPoint-Export mit.'],
      ['neu', 'Rückgängig und Wiederholen (↶ ↷ unter den Feldern oder Strg/⌘+Z) für die eigenen Änderungen an Folien; Änderungen anderer bleiben unberührt.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Filter: Meine und mit mir geteilt',
    medien: [{ hell: 'filter-light.webp', dunkel: 'filter-dark.webp', alt: 'Übersicht mit den Filtern Alle, Meine und Mit mir geteilt neben der Auswahl nach Art.' }],
    punkte: [
      ['neu', 'Auf der Übersicht lässt sich filtern: Alle, Meine (selbst angelegt) oder Mit mir geteilt (für alle freigegeben oder mich eingeladen). Die Zahlen zeigen, wie viele es jeweils sind.'],
      ['besser', 'Der Filter lässt sich mit der Auswahl nach Art kombinieren und bleibt beim nächsten Besuch eingestellt.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'XVERWEIS, FILTER, SORTIEREN und EINDEUTIG',
    medien: [{ hell: 'dynamisch-light.webp', dunkel: 'dynamisch-dark.webp', alt: 'Tabelle mit FILTER, SORTIEREN und EINDEUTIG: die Ergebnisse laufen kursiv in die Nachbarzellen über.' }],
    punkte: [
      ['neu', 'Tabellen kennen XVERWEIS (XLOOKUP), FILTER, SORTIEREN (SORT) und EINDEUTIG (UNIQUE) wie in Excel 365.'],
      ['neu', 'Ergebnisse mit mehreren Werten laufen in die Nachbarzellen über (kursiv dargestellt; die Formelzeile zeigt, woher sie kommen). Steht dort schon etwas, erscheint #SPILL!.'],
      ['besser', 'Beim Excel-Export bleiben diese Formeln echte Excel-Formeln.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Sicherer und stabiler',
    punkte: [
      ['behoben', 'Eine fehlerhafte Anfrage konnte den Server neu starten lassen. Das geht nicht mehr, und bei einem unerwarteten Fehler wird vorher alles gespeichert.'],
      ['besser', 'Ist ein Huddle voll (6 Personen), sagt der Server das jetzt selbst, statt weitere Teilnehmende anzunehmen.'],
      ['besser', 'Anmelde- und Zustimmungsseiten lassen sich nicht mehr in fremde Seiten einbetten. So kann niemand einen Klick auf „Erlauben“ unterschieben.'],
      ['besser', 'Microsoft-Anmeldung: nur Konten aus freigegebenen Organisationen, fest an das Microsoft-Konto gebunden statt an die E-Mail-Adresse.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'PowerPoint mit Bildern und Notizen',
    medien: [{ hell: 'pptx-bilder-light.webp', dunkel: 'pptx-bilder-dark.webp', alt: 'Aus PowerPoint importierte Folie mit Bild, Bildunterschrift und Sprechernotiz.' }],
    punkte: [
      ['neu', 'Beim PowerPoint-Import kommen Bilder mit: Eine Folie mit Bild und wenig Text wird zur Folie „Bild“, der Text zur Bildunterschrift.'],
      ['neu', 'Beim PowerPoint-Export stehen die Sprechernotizen jetzt in der Datei und erscheinen in PowerPoint und Keynote unter der Folie.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Diagramme und Pivot-Tabellen',
    medien: [{ hell: 'diagramme-light.mp4', dunkel: 'diagramme-dark.mp4', alt: 'Bereich markieren, „+ Diagramm“ wählen, speichern – ändert sich eine Zahl, wächst der Balken mit.' }],
    punkte: [
      ['neu', 'Tabellen: Bereich markieren (Shift+Klick, Ziehen oder Shift+Pfeile) und „+ Diagramm“ (Balken, Linie, Torte) oder „+ Pivot“ wählen. Die Auswertung erscheint neben der Tabelle und rechnet live mit, wenn sich Zahlen ändern.'],
      ['neu', 'Agenten legen Diagramme und Pivots mit dem Werkzeug sheet_view an; beim Lesen einer Tabelle sehen sie die Ergebnisse mit.'],
      ['besser', 'Markierte Bereiche lassen sich kopieren und auf einmal leeren. Beim Excel-Export kommt jede Pivot-Tabelle als eigenes Blatt mit.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Ältere Links funktionieren wieder',
    punkte: [
      ['behoben', 'Ältere Links auf Dokumente zeigten nur eine leere Seite. Sie führen jetzt automatisch zur aktuellen Adresse.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Audio-Huddles',
    medien: [{ hell: 'huddle-light.webp', alt: 'Huddle-Leiste über dem Dokument: wer spricht, Stummschalten, Verlassen.' }],
    punkte: [
      ['neu', 'In jedem Dokument „Huddle“: wer gerade im selben Dokument ist, kann mitsprechen. Bis zu 6 Personen, Stummschalten, Sprech-Anzeige an den Avataren.'],
      ['neu', 'Der Ton läuft direkt zwischen den Browsern (WebRTC); der Hub vermittelt nur die Verbindung und speichert nichts.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Bessere Apps',
    medien: [{ hell: 'apps-light.webp', dunkel: 'apps-dark.webp', alt: 'Neue App mit Grundgerüst: Code links, laufende App rechts.' }],
    punkte: [
      ['neu', 'Leitfaden für Agenten (Werkzeug app_guide): was in Apps geht, die Schnittstelle collabhub und Gestaltungsregeln. Nach dem Vorbild von nod.'],
      ['besser', 'Neue Apps starten mit einem Grundgerüst in hell und dunkel im Stil des Hubs, das auch schmal neben dem Chat funktioniert.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'PowerPoint',
    medien: [{ hell: 'powerpoint-light.webp', dunkel: 'powerpoint-dark.webp', alt: 'Importierter Foliensatz mit Knopf „↓ pptx“ zum Herunterladen.' }],
    punkte: [
      ['neu', 'Folien als PowerPoint herunterladen („↓ pptx“). Renderer aus Cloudflare OS.'],
      ['neu', 'PowerPoint importieren: Titel, Texte, Stichpunkte, zwei Spalten und Sprechernotizen werden zu Folien (Bilder noch nicht).'],
      ['neu', 'Für Agenten: Werkzeuge import_slides und export_slides.']
    ]
  },
  {
    datum: '2026-12-18', titel: 'Tabellen wie in Excel',
    medien: [{ hell: 'tabellen-light.webp', dunkel: 'tabellen-dark.webp', alt: 'Importierte Tabelle mit deutschen Formeln wie SUMME und SVERWEIS.' }],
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
