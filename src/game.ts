import type {QuestionPair} from "./questions.ts";

export type Game = {
    version: 1;
    gameID: string;
    players: number;
    imposters: number;
    round: number
};

export type Ticket = {
    game: Game;
    player: number;
};

export type QuestionsForRound = {
    given: string;
    expected: string;
}

export type WordForRound = {
    word: string;
    imposters: Set<number>;
};

/** Deterministic 32-bit hash and PRNG **/
function hash32(input: string): number {
    let hash = 0x811c9dc5; // FNV-1a offset basis
    for (let i = 0; i < input.length; i++) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193); // FNV-1a prime
    }
    return hash >>> 0;
}

function mulberry32(seed: number): () => number {
    return () => {
        let t = seed += 0x6D2B79F5;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Random game ID generation **/
export function createGameID(): string {
    const [seed] = crypto.getRandomValues(new Uint32Array(1));
    return seed.toString(36).toUpperCase().padStart(7, "0");
}

function roundSeed(gameID: string, round: number, purpose: string): number {
    const base = gameID.trim().toUpperCase();
    return hash32(`${base}:${round}:${purpose}`);
}

/** Random selection of words and questions **/
function selectWord(words: readonly string[], seed: number): string {
    if (!words.length)
        throw new Error('Die Wortliste ist leer.');

    const random = mulberry32(seed);
    const selectedIndex = Math.floor(random() * words.length);
    return words[selectedIndex];
}

export function selectQuestion(questions: readonly QuestionPair[], seed: number): QuestionPair {
    if (!questions.length)
        throw new Error('Die Fragenliste ist leer.');

    const random = mulberry32(seed);
    const selectedIndex = Math.floor(random() * questions.length);
    return questions[selectedIndex];
}

/** Random selection of imposters **/
function pickImposters(players: number, imposters: number, seed: number): Set<number> {
  const random = mulberry32(seed);

  const count = Math.max(0, Math.min(imposters, players));
  const chosen = new Set<number>();

  while (chosen.size < count) {
    const id = Math.floor(random() * players) + 1;
    chosen.add(id);
  }

  return chosen;
}

function randomnessCheck(game: Game): void {
    let statistics: Record<number, number> = {};
    for (let player = 1; player <= game.players; player++) {
        statistics[player] = 0;
    }
    for (let round = 1; round <= 1000000; round++) {
        const imposters = pickImposters(game.players, game.imposters, roundSeed(game.gameID, round, 'roles'));
        for (const player of imposters) {
            statistics[player]++;
        }
    }
    console.log(`Randomness check for game ${game.gameID}:`, statistics);
}

/** Get word and questions for a round **/
export function getWordForRound(game: Game, words: readonly string[]): WordForRound {
    const word = selectWord(words, roundSeed(game.gameID, game.round, 'word'));
    const imposters = pickImposters(game.players, game.imposters, roundSeed(game.gameID, game.round, 'roles'));

    return {word, imposters};
}

export function getQuestionsForRound(ticket: Ticket, questions: readonly QuestionPair[]): QuestionsForRound {
    const question = selectQuestion(questions, roundSeed(ticket.game.gameID, ticket.game.round, 'question'));
    const imposters = pickImposters(ticket.game.players, ticket.game.imposters, roundSeed(ticket.game.gameID, ticket.game.round, 'roles'));

    const givenQuestion = imposters.has(ticket.player) ? question.forImposters : question.forPlayers;

    return {
        given: givenQuestion,
        expected: question.forPlayers,
    };
}

/** Generate a URL for a ticket **/
export function ticketUrl(base: string, ticket: Ticket): string {
    const url = new URL(base);
    url.search = '';
    url.hash = '';

    const {game: g, player} = ticket;
    for (const [k, v] of Object.entries({
        v: g.version,
        game: g.gameID,
        player: player,
        players: g.players,
        imposters: g.imposters,
        round: g.round
    }))
        url.searchParams.set(k, String(v));

    return url.toString();
}

/** Parse a ticket from URL parameters **/
export function parseTicket(p: URLSearchParams): Ticket | null {
    if (!p.has('game'))
        return null;

    const integer = (key: string, min: number, max: number): number => {
        const s = p.get(key) ?? '';
        if (!/^\d+$/.test(s)) {
            throw new Error('Ungültiger Link.');
        }
        const n = Number(s);
        if (!Number.isSafeInteger(n) || n < min || n > max) {
            throw new Error('Ungültiger Link.');
        }
        return n;
    };

    const gameID = p.get('game') ?? '';
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(gameID) || p.get('v') !== '1') {
        throw new Error('Ungültiger Spielcode oder unbekannte Version.');
    }

    const players = integer('players', 3, 100);
    const imposters = integer('imposters', 1, players - 1);

    return {
        player: integer('player', 1, players),
        game: {
            version: 1,
            gameID: gameID,
            players: players,
            imposters: imposters,
            round: integer('round', 1, 1000),
        }
    };
}
