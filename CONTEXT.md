# slopdex — domain glossary

## Concepts

### Pokémon

A species from the Pokémon universe. Identified by a numeric id and a name.

### PokeAPI

The external HTTP API that serves Pokémon data. The `pokeApi` facade is the sole adapter between the app and this external system — no other module constructs PokeAPI URLs or calls `fetch` directly.

### Facade

A deep module whose interface names domain operations (`listAll`, `getPokemon`, `getSpecies`) and whose implementation encapsulates transport concerns (base URL, retry policy, response parsing). The facade is the app's only seam against the PokeAPI.

### Evolution chain

A tree of species linked by evolution. Flattened into a linear `EvolutionStep[]` by `flattenEvolutionChain`, a pure function with no side effects.

### Filter

A predicate applied to the full Pokémon list. Three filter dimensions exist: search term (text match on name), generation (numeric range of ids), and type (membership in a type's pokemon set).

### Move

An attack or technique a Pokémon can learn, sourced from `pokemon.moves[].move`. Displayed as a flat, alphabetized, deduplicated-by-name list — the app does not track which game/version group a move's learn method or level applies to, so per-move learn detail (level-up level, TM, egg, tutor) is intentionally not surfaced.

### Game

An individual game title a Pokémon appears in (e.g. `red`, `gold`, `scarlet`), sourced from `pokemon.game_indices[].version`. Distinct from a **version group** (a paired release sharing move-learn data, e.g. `red-blue`) — the app uses `game_indices`, not `moves[].version_group_details`, as the source of truth for "games this Pokémon appears in," since that's the field PokeAPI purpose-built for dex presence. Never used for the app's own player-facing activity — see **Who's That Pokémon?** and **Memory Match**.

### Round

In **Who's That Pokémon?**, one draw→reveal cycle: a random Pokémon is drawn, shown obscured, revealed when the player continues, then replaced when they continue again. Rounds are independent — the pool is always all 1025 Pokémon, unaffected by the sidebar's filters, and a round never scores a guess.

### Who's That Pokémon?

A round-based activity in the app. Each **Round** shows a random Pokémon's full card with its **identity obscured** — the name rendered as `???` and the artwork as a silhouette — while the rest of the card's information (stats, types, height, weight, base XP, abilities, moves, games, generation, genus, flavour text) and an auto-played cry remain visible as clues. Clicking the card flips it to **reveal** the identity (name + official artwork). Guessing happens among people in the real world: the app never accepts a guess input nor scores one. In a **Room**, every device shows the same card and any of them can flip it.

### Memory Match

A timed matching activity in the app, separate from **Who's That Pokémon?**, for one to four players. Players flip cards two at a time to find every **Pair** on a **Board**. There is no time limit: play continues until every Pair is matched. A single player's only score is the elapsed time, from the end of the **Deal** to the final match. Several players take turns, scoring the Pairs they match: a mismatch passes the turn, and the most Pairs wins. No score is kept after the Board ends. The card size and player count can be changed until the **First move**. Cards show only a Pokémon's artwork, never its name or types. In a **Room**, the host may have several players on its own device and each **Guest** adds one, up to four in all; cards are disabled on a device when it isn't the turn of one of its players.

### Higher or Lower

An activity in the app. Each question shows two Pokémon and one stat (weight, height or speed), with only the first one's value showing: is the second's higher or lower? Equal values make either answer right. The second Pokémon becomes the first of the next question. Alone, the score is a streak that ends at the first mistake, and the best is remembered on the device. In a **Room**, it's a match of 10 questions with one player per device: everyone answers before the reveal, and the most right answers wins.

### Guess Who?

An activity in the app for exactly two devices in a **Room**. Both show the same 24 Pokémon, and each player holds a secret one. Players take turns asking a question out loud (the app never sees it) and ruling out Pokémon. Guessing the other's secret Pokémon wins; a wrong guess ends the turn. Ruling out and guessing are disabled when it isn't the device's turn.

### Type Showdown

An activity in the app for two to four devices in a **Room**, one player each. Everyone is dealt five Pokémon, face up to all. Each round, every player secretly picks one they haven't used; once all have picked, they're revealed. A player scores a point for each opponent whose types theirs hit harder than they hit back, going by the better of its own types. The most points after five rounds wins. Not to be confused with **Showdown**, the animation that ends a match.

### Room

Several devices staying together to play the activities. The **host** device drives: it runs each game, and opening another takes every **Guest** there too. Between games, guests wait on the home page. Works between any devices that can reach each other, usually on the same Wi-Fi. See `docs/adr/0002-peer-to-peer-rooms.md`.

### Room code

The three different Pokémon, in order, that identify a **Room**. The host is given them at random from a fixed group of 12, and a guest joins by picking the same three in the same order. There is no further approval. An invite link carries the code, and opens the app ready to join.

### Player's Pokémon

The Pokémon a player goes by, shown in the menu bar on their own device and beside their name in the scores. It starts out random; a player can switch to any of six. In the menu bar it lights up when it's that player's turn. A player can also set a name, remembered on the device, which replaces "Player 1" and so on for everyone.

### Guest

A device that has joined a **Room**. It shows whatever the host has open and asks the host to act; it can't go anywhere else until it disconnects. One that arrives mid-game, or that the game has no place for, stays in the room and waits. In **Memory Match** it's one player, whose place is fixed at the **First move**: no new guest can join after that until the next Board. In **Higher or Lower** and **Type Showdown**, no one can join between the start of a match and its end. A guest that drops out is **away**, its turns skipped, and gets its place back if the same browser tab rejoins.

### First move

In **Memory Match**, the first card flipped on a **Board**. It locks the card size and player count until the next Board. Pressing Start is not a move.

### Board

In **Memory Match**, one deal of shuffled face-down cards. Each Pokémon on a Board appears exactly twice, as one **Pair**. Its Pokémon are drawn at random from all 1025, unaffected by the sidebar's filters. Playing again deals a new Board.

### Deal

In **Memory Match**, the animation that follows pressing Start. Before Start, a **Board** shows only an outline of each card's spot, previewing the card size, while its cards wait face down in a deck on the top-left spot. On Start they fly one at a time from the deck, in reading order, to their spots. No card can be flipped and the timer stays at 0:00 until the last card lands. A Board that replaces another because the card size changed after Start has no Deal: its cards appear in their spots, in play at once, with the timer back at 0:00. Under reduced motion the cards start in their spots and play begins at once. Not to be confused with dealing a Board, which means drawing and shuffling its cards.

### Showdown

In multiplayer **Memory Match**, the short animation after the final match. Each player's team (the Pokémon of the **Pairs** they matched) charges the centre and they clash three times. Then the winner's team leaps and the others fall and grey out; teams sharing the lead bounce instead. Other games use the same animation when a match ends, with each player's own Pokémon joined by any it played, and for each round of **Type Showdown**. The result (the winner or tie, and the final score) is declared a few seconds after the final match. Skipped under reduced motion.

### Selected card

In **Memory Match**, the one card on a **Board** currently marked by the keyboard or mouse: the card that would be flipped next. There is never more than one, and it may be a matched card, which cannot be flipped.

### Pair

Two cards on a **Board** showing the same Pokémon. A Pair flipped together is matched and stays face up. Two flipped cards that are not a Pair are a mismatch, and both flip back face down.

## Architecture vocabulary

When describing modules, interfaces, and their relationships, use the terms from the `/codebase-design` skill: module, interface, implementation, depth, shallow, seam, adapter, leverage, locality.
