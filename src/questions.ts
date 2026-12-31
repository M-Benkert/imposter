export type QuestionPair = {
    forPlayers: string;
    forImposters: string;
};

export const QUESTIONS: readonly QuestionPair[] = [
    {
        forPlayers: "Was ist dein Lieblingsessen?",
        forImposters: "Für welches Gericht würdest du immer ins Restaurant gehen?"
    },
    {
        forPlayers: "Was ist dein Lieblingsfilm?",
        forImposters: "Welcher Film hat dich zuletzt zum Weinen gebracht?"
    },
    {
        forPlayers: "Welches Buch kannst du immer wieder lesen?",
        forImposters: "Welches Buch sollte jeder einmal gelesen haben?"
    }
]