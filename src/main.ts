import "./style.css";
import {QUESTIONS} from './questions';
import {
    ticketUrl,
    parseTicket,
    createGameID,
    getQuestionsForRound,
    type Ticket,
    type Game,
    type QuestionsForRound,
} from './game';

const app = document.querySelector<HTMLDivElement>("#app")!;

/** Helpers for rendering HTML **/
function escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (char) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]!);
}

namespace Dom {
    export function byId<T extends HTMLElement>(id: string, root: ParentNode = document): T {
        const element = root.querySelector<T>(`#${CSS.escape(id)}`);
        if (!element) {
            throw new Error(`Missing required element: #${id}`);
        }
        return element;
    }
}

function currentBaseUrl(): string {
    const url = new URL(location.href);
    url.search = '';
    url.hash = '';
    return url.toString();
}

async function copyText(text: string, button: HTMLButtonElement, success: string): Promise<void> {
    await navigator.clipboard.writeText(text);
    const old = button.innerHTML;
    button.textContent = success;
    window.setTimeout(() => button.innerHTML = old, 1800);
}

/** Render the home page **/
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
        const players = Number(app.querySelector<HTMLInputElement>("#players")!.value);
        const imposters = Number(app.querySelector<HTMLInputElement>("#imposters")!.value);

        if (!Number.isInteger(players) || players < 3 || players > 30) {
            showError("Bitte wähle zwischen 3 und 30 Spielern.");
            return;
        }
        if (!Number.isInteger(imposters) || imposters < 1 || imposters >= players) {
            showError("Die Imposter-Anzahl muss mindestens 1 und kleiner als die Spieleranzahl sein.");
            return;
        }
        createGame(players, imposters);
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

function createGame(players: number, imposters: number): void {
    const gameID = createGameID();
    const links: string[] = [];

    for (let player = 1; player <= players; player++) {
        const payload: Ticket = {
            game: {
                version: 1,
                gameID: gameID,
                players: players,
                imposters: imposters,
                round: 1
            },
            player: player,
        };
        links.push(ticketUrl(currentBaseUrl(), payload));
    }
    renderLinks(gameID, links, players, imposters);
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

const MIN_ROUND = 1;
const MAX_ROUND = 1_000;

function isValidRound(round: number): boolean {
    return Number.isInteger(round) && round >= MIN_ROUND && round <= MAX_ROUND;
}

function renderRoleCard(question: string, revealed: boolean): string {
    if (!revealed) {
        return `
            <div class="symbol">?</div>
            <h2>Deine Frage</h2>
            <p class="muted">Decke deine persönliche Frage auf.</p>
            <button type="button" id="reveal" class="primary-btn" >Aufdecken</button>
        `;
    }

    return `
        <div class="symbol">✳</div>
        <h2 class="word">${escapeHtml(question)}</h2>
        <button type="button" class="secondary-btn" id="hide">Verbergen</button>
    `;
}

function renderPlayerView(game: Game, player: number, questionForRound: QuestionsForRound): string {
    const isFirstRound = game.round <= MIN_ROUND;

    return `
        <section class="hero">
            <p class="eyebrow">SPIELER ${player} / ${game.players}</p>
            <h1>Runde <em>${game.round}</em></h1>
        </section>

        <section class="panel" id="role">
            ${renderRoleCard(questionForRound.given, false)}            
        </section>

        <section class="panel">
            <h2>Runden wechseln</h2>
            <p class="muted">Stimmt die Rundennummer miteinander ab.</p>
            <div class="nav">
                <button type="button" id="prev" class="secondary" ${isFirstRound ? 'disabled' : ''}>← Zurück</button>
                <button type="button" id="next">Weiter →</button>
            </div>
            <form id="jump">
                <label for="round">Direkt zu Runde</label>
                <div class="nav">
                    <input id="round" type="number" min="${MIN_ROUND}" max="${MAX_ROUND}" value="${game.round}" required>
                    <button type="submit" class="secondary">Wechseln</button>
                </div>
            </form>
        </section>

        <section class="panel">
            <h2>Frage anzeigen</h2>
            <p class="muted">Zum Anzeigen der offiziellen Frage.</p>
            <button type="button" class="secondary" id="resolve">Frage auflösen</button>
            <div id="solution" aria-live="polite"></div>
        </section>

      <div class="bottom-actions">
        <button type="button" class="secondary" id="copy-link">Aktuellen Link kopieren</button>
        <button class="text-btn" id="new-game" type="button">← Neues Spiel erstellen</button>
      </div>
    `;
}

function renderPlayer(ticket: Ticket): void {
    const game = ticket.game;
    const questions = getQuestionsForRound(ticket, QUESTIONS);

    app.innerHTML = app.innerHTML = `
        <main class="shell">
            ${renderPlayerView(
        game,
        ticket.player,
        questions
    )}
        </main>
    `;

    const roleSection = Dom.byId<HTMLElement>('role', app);
    const solutionContainer = Dom.byId<HTMLElement>('solution', app);
    const roundInput = Dom.byId<HTMLInputElement>('round', app);
    const jumpForm = Dom.byId<HTMLFormElement>('jump', app);
    const copyButton = Dom.byId<HTMLButtonElement>('copy-link', app);

    function bindRoleToggle(revealed: boolean): void {
        roleSection.innerHTML = renderRoleCard(questions.given, revealed);
        const buttonId = revealed ? 'hide' : 'reveal';
        Dom.byId<HTMLButtonElement>(buttonId, roleSection).onclick = () => bindRoleToggle(!revealed);
    }

    function navigateToRound(round: number): void {
        if (!isValidRound(round)) return;

        const nextTicket: Ticket = {...ticket, game: {...game, round}};
        history.pushState(null, '', ticketUrl(currentBaseUrl(), nextTicket));
        renderPlayer(nextTicket);
        window.scrollTo(0, 0);
    }

    bindRoleToggle(false);

    Dom.byId<HTMLButtonElement>('prev', app).onclick = () => navigateToRound(game.round - 1);
    Dom.byId<HTMLButtonElement>('next', app).onclick = () => navigateToRound(game.round + 1);

    jumpForm.onsubmit = event => {
        event.preventDefault();
        navigateToRound(Number(roundInput.value));
    };

    Dom.byId<HTMLButtonElement>('resolve', app).onclick = () => {
        solutionContainer.innerHTML = `
            <p class="eyebrow">AUFLÖSUNG · RUNDE ${game.round}</p>
            <h2 class="word">${escapeHtml(questions.expected)}</h2>
            <button type="button" class="secondary" id="hide-solution">Frage verbergen</button>
        `;
        Dom.byId<HTMLButtonElement>('hide-solution', solutionContainer).onclick = () => {
            solutionContainer.innerHTML = '';
        };
    };

    copyButton.onclick = () => {
        void copyText(location.href, copyButton, 'Link kopiert ✓');
    };

    app.querySelector<HTMLButtonElement>("#new-game")!.addEventListener("click", () => {
        window.history.replaceState({}, "", window.location.pathname);
        renderHome();
    });
}

function renderError(): void {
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

function route() {
    try {
        const ticket = parseTicket(new URLSearchParams(location.search));
        if (ticket) renderPlayer(ticket); else renderHome();
    } catch (e) {
        renderError()
    }
}

window.addEventListener('popstate', route);
route();
