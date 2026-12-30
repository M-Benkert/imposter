# Imposter – statische Partyspiel-Website

Eine kleine, vollständig clientseitige Website. Kein Backend, keine Datenbank, keine Anmeldung.

## Lokal starten

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install
npm run dev
```

## Produktionsversion bauen

```bash
npm run build
```

Vite legt die fertige Website in `dist/` ab.

## Auf GitHub Pages veröffentlichen

1. Dieses Projekt in ein GitHub-Repository hochladen.
2. In GitHub unter **Settings → Pages → Build and deployment** die Quelle **GitHub Actions** wählen.
3. Workflow-Datei `.github/workflows/deploy.yml` aus diesem Projekt übernehmen.
4. Bei jedem Push auf `main` wird die Website gebaut und veröffentlicht.

Die Vite-Konfiguration verwendet `base: "./"`, damit die Website auch unter einer GitHub-Pages-Projektadresse funktioniert.

## Wie die Links funktionieren

Die URL enthält einen kompakten, Base64URL-kodierten JSON-Payload im Parameter `p`. Das Schema ist versioniert:

```ts
const payload: any = {
  v: 1,
  game: "GAME_ID",
  player: 2,
  total: 6,
  role: "imposter",
  word: "Sonnenbrille",
  config: {
    imposters: 1,
    round: 1
  }
}
```

Neue Spieleinstellungen können später in `config` ergänzt werden. Beim Einlesen wird die Version geprüft.

## Zufall und Privatsphäre

Der Ersteller erzeugt einen Seed und verwendet einen deterministischen PRNG (Mulberry32) sowie Fisher-Yates-Shuffle, um die Imposter auszuwählen. Die individuellen Links enthalten nur die Rolle und die für den jeweiligen Spieler benötigten Daten, **nicht den Seed**.

Das ist eine bewusste Abweichung von der Idee, den identischen Seed in alle Links zu schreiben: Wenn jeder Spieler den Seed und den Algorithmus kennt, kann er alle Rollen rekonstruieren. Bei einer rein statischen Website gibt es keinen geheimen Server-Schlüssel. Die aktuelle Lösung schützt vor dem versehentlichen Aufdecken über den Link eines anderen Spielers, ist aber keine kryptografische Sicherheitsgarantie. Wer seinen Link manipuliert oder den Payload dekodiert, kann die enthaltenen Daten verändern bzw. lesen.

Für ein Partyspiel ist das normalerweise ausreichend. Wenn Rollen auch gegen technisch versierte Mitspieler zuverlässig geheim bleiben sollen, braucht man eine vertrauenswürdige Instanz oder ein kryptografisches Protokoll mit zusätzlichem Austausch zwischen den Spielern.

## Hinweise

- Links sind individuell und sollten einzeln verteilt werden.
- Spielerzahl: 3–30.
- Imposter: 1–5, weniger als die Spielerzahl.
- Die Website speichert keine Spielstände. Ein Neuladen des individuellen Links zeigt wieder die verdeckte Ansicht.
