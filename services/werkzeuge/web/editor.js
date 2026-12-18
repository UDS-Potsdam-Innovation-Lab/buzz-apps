// Browser: Konfiguration kommt aus der Seite, Anmeldung per Cookie.
import { start } from './main.js'
start(document.getElementById('root'), { ...window.WK, base: location.origin })
