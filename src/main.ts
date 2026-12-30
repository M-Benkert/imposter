import "./style.css";

type Role = "imposter" | "player";

type GameConfig = {
  imposters: number;
  round: number;
  [key: string]: unknown;
};

type PlayerPayloadV1 = {
  v: 1;
  game: string;
  player: number;
  total: number;
  config: GameConfig;
};

const app = document.querySelector<HTMLDivElement>("#app")!;
const params = new URLSearchParams(window.location.search);
const encodedPayload = params.get("p");

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]!);
}

function encodePayload(payload: PlayerPayloadV1): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = "";
  bytes.forEach((byte) => binary += String.fromCharCode(byte));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodePayload(encoded: string): PlayerPayloadV1 | null {
  try {
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));

    if (!parsed || typeof parsed !== "object")
      return null;

    const p = parsed as Partial<PlayerPayloadV1>;
    if (
      p.v !== 1 ||
        typeof p.game !== "string" ||
        !Number.isInteger(p.player) ||
        !Number.isInteger(p.total) ||
        !p.config ||
        typeof p.config !== "object"
    ) return null;


    if (p.total! < 3 || p.player! < 1 || p.player! > p.total!)
      return null;

    return p as PlayerPayloadV1;
  } catch {
    return null;
  }
}

// Deterministic PRNG
function mulberry32(seed: number): () => number {
  return () => {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFromText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pickImposters(total: number, imposters: number, seed: number): Set<number> {
  const count = Math.max(0, Math.min(imposters, total));
  const random = mulberry32(seed);
  const chosen = new Set<number>();

  while (chosen.size < count) {
    const id = Math.floor(random() * total) + 1;
    chosen.add(id);
  }
  return chosen;
}

function renderHome(): void {
  app.innerHTML = `
    <main class="shell">
      <section class="hero">
        <h1><span>Imposter</span></h1>
      </section>

      <section class="panel setup-panel">
        <div class="section-heading">
          <div>
            <div class="step-label">01 / SPIEL EINRICHTEN</div>
            <h2>Eine neue Runde starten</h2>
          </div>
          <div class="round-icon">✳</div>
        </div>

        <form id="create-form">
          <div class="field-grid">
            <div>
              <label for="players">Anzahl Spieler</label>
              <div class="number-control">
                <button type="button" class="stepper" data-target="players" data-delta="-1" aria-label="Spieler verringern">−</button>
                <input id="players" name="players" type="number" min="3" max="30" value="6" required />
                <button type="button" class="stepper" data-target="players" data-delta="1" aria-label="Spieler erhöhen">+</button>
              </div>
            </div>
            <div>
              <label for="imposters">Anzahl Imposter</label>
              <div class="number-control">
                <button type="button" class="stepper" data-target="imposters" data-delta="-1" aria-label="Imposter verringern">−</button>
                <input id="imposters" name="imposters" type="number" min="1" max="5" value="1" required />
                <button type="button" class="stepper" data-target="imposters" data-delta="1" aria-label="Imposter erhöhen">+</button>
              </div>
            </div>
          </div>

          <div class="hint"><span>ⓘ</span> Mindestens 3 Spieler. Die Anzahl der Imposter muss kleiner als die Spieleranzahl sein.</div>
          <button class="primary-btn" type="submit">Spiel erstellen <span>→</span></button>
        </form>
      </section>
    </main>`;

  app.querySelector<HTMLFormElement>("#create-form")!.addEventListener("submit", (event) => {
    event.preventDefault();
    const total = Number(app.querySelector<HTMLInputElement>("#players")!.value);
    const imposters = Number(app.querySelector<HTMLInputElement>("#imposters")!.value);

    if (!Number.isInteger(total) || total < 3 || total > 30) {
      showError("Bitte wähle zwischen 3 und 30 Spielern.");
      return;
    }
    if (!Number.isInteger(imposters) || imposters < 1 || imposters >= total || imposters > 5) {
      showError("Die Imposter-Anzahl muss mindestens 1 und kleiner als die Spieleranzahl sein (maximal 5).");
      return;
    }
    createGame(total, imposters);
  });

  app.querySelectorAll<HTMLButtonElement>(".stepper").forEach((button) => {
    button.addEventListener("click", () => {
      const input = app.querySelector<HTMLInputElement>(`#${button.dataset.target}`)!;
      const min = Number(input.min);
      const max = Number(input.max);
      input.value = String(Math.max(min, Math.min(max, Number(input.value) + Number(button.dataset.delta))));
    });
  });
}

function showError(message: string): void {
  const existing = app.querySelector(".inline-error");
  existing?.remove();
  const error = document.createElement("div");
  error.className = "inline-error";
  error.textContent = message;
  app.querySelector("#create-form")?.append(error);
}

function createMatchCode(): string {
  const [seed] = crypto.getRandomValues(new Uint32Array(1));
  return seed.toString(36).toUpperCase().padStart(7, "0");
}

function createGame(total: number, imposters: number): void {
  const gameId = createMatchCode();
  const links: string[] = [];

  for (let player = 1; player <= total; player++) {
    const payload: PlayerPayloadV1 = {
      v: 1,
      game: gameId,
      player,
      total,
      config: {
        imposters,
        round: 1
      }
    };
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("p", encodePayload(payload));
    links.push(url.toString());
  }
  renderLinks(gameId, links, total, imposters);
}

function renderLinks(gameId: string, links: string[], total: number, imposters: number): void {
  app.innerHTML = `
    <main class="shell">
      <section class="hero compact-hero">
        <h1>Die Runde steht<span class="accent">.</span></h1>
      </section>
      <section class="panel">
        <div class="game-meta">
          <div><span class="meta-label">SPIEL-CODE</span><strong>${escapeHtml(gameId)}</strong></div>
          <div><span class="meta-label">SPIELER</span><strong>${total}</strong></div>
          <div><span class="meta-label">IMPOSTER</span><strong>${imposters}</strong></div>
        </div>
        <div class="link-heading"><div><div class="step-label">02 / LINKS VERTEILEN</div><h2>Ein Link pro Person</h2></div><span class="lock">♢</span></div>
        <div class="link-list">
          ${links.map((link, index) => `
            <div class="link-row">
              <div class="player-avatar">${String(index + 1).padStart(2, "0")}</div>
              <div class="link-info"><strong>Spieler ${index + 1}</strong><span>Persönlicher Spiellink</span></div>
              <button class="copy-btn" data-index="${index}" type="button"><span>↗</span> Kopieren</button>
            </div>`).join("")}
        </div>
        <button class="secondary-btn" id="copy-all" type="button">Alle Links kopieren <span>▤</span></button>
      </section>
      <div class="bottom-actions">
        <button class="text-btn" id="new-game" type="button">← Neues Spiel erstellen</button>
      </div>
    </main>`;

  app.querySelectorAll<HTMLButtonElement>(".copy-btn").forEach((button) => {
    button.addEventListener("click", async () => {
      const index = Number(button.dataset.index);
      await copyText(links[index], button, "Kopiert ✓");
    });
  });

  app.querySelector<HTMLButtonElement>("#copy-all")!.addEventListener("click", async (event) => {
    const text = links.map((link, index) => `Spieler ${index + 1}: ${link}`).join("\n\n");
    const button = event.currentTarget as HTMLButtonElement;
    await copyText(text, button, "Alle Links kopiert ✓");
  });

  app.querySelector<HTMLButtonElement>("#new-game")!.addEventListener("click", () => {
    window.history.replaceState({}, "", window.location.pathname);
    renderHome();
  });
}

async function copyText(text: string, button: HTMLButtonElement, success: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    const old = button.innerHTML;
    button.textContent = success;
    window.setTimeout(() => button.innerHTML = old, 1800);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    document.body.append(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
    button.textContent = success;
  }
}

function renderPlayer(payload: PlayerPayloadV1): void {
  const seed = Number.parseInt(payload.game, 36) >>> 0;
  const imposters = pickImposters(payload.total, payload.config.imposters, seed);
  const isImposter = imposters.has(payload.player);

  app.innerHTML = `
    <main class="shell">
      
      <section class="hero">
        <div class="player-number">SPIELER ${String(payload.player).padStart(2, "0")} <span>/ ${String(payload.total).padStart(2, "0")}</span></div>
        <h1>Imposter</h1>
      </section>
        
      <div class="reveal-card" id="reveal-card">
        <div class="card-symbol">?</div>
        <div class="card-title">Bereit für dein Geheimnis?</div>
        <p>Deine Rolle wird nur auf diesem Gerät angezeigt.</p>
        <button class="primary-btn reveal-btn" id="reveal" type="button">Geheimnis aufdecken <span>↗</span></button>
      </div>
      <div class="player-footnote">Runde ${Number(payload.config.round) || 1} <span>•</span> ${payload.total} Spieler <span>•</span> ${Number(payload.config.imposters) || 1} Imposter</div>
    </main>`;

  app.querySelector<HTMLButtonElement>("#reveal")!.addEventListener("click", () => {
    const card = app.querySelector<HTMLDivElement>("#reveal-card")!;
    card.classList.add("revealed", isImposter ? "is-imposter" : "has-word");
    card.innerHTML = isImposter
      ? `<div class="result-icon imposter-icon">!</div><div class="result-kicker">DEINE GEHEIME ROLLE</div><div class="result-title">Du bist der<br><span>Imposter.</span></div><p>Du kennst das geheime Wort nicht. Hör gut zu und versuche, nicht aufzufliegen.</p><button class="secondary-btn" id="hide" type="button">Information wieder verbergen</button>`
      : `<div class="result-icon">✳</div><div class="result-kicker">DAS GEHEIME WORT</div><div class="secret-word">${escapeHtml("secret word")}</div><p>Merke dir das Wort. Gib Hinweise, ohne es direkt auszusprechen.</p><button class="secondary-btn" id="hide" type="button">Information wieder verbergen</button>`;
    app.querySelector<HTMLButtonElement>("#hide")!.addEventListener("click", () => renderPlayer(payload));
  });
}

if (encodedPayload) {
  const payload = decodePayload(encodedPayload);

  if (payload)
    renderPlayer(payload);
  else {
    app.innerHTML = `
      <main class="shell">
        <section class="panel error-panel">
          <div class="result-icon imposter-icon" aria-hidden="true">!</div>
          <h1>Ungültiger Link</h1>
          <p>Dieser Spiellink ist beschädigt oder unvollständig.</p>
          <a class="primary-btn link-button" href="./">
            Zur Startseite <span aria-hidden="true">→</span>
          </a>
        </section>
      </main>
    `;

  }
} else {
  renderHome();
}
