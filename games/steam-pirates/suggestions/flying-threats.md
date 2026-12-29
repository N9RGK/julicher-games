# Tougher flying threats

**Suggestion for Steam Pirates. The first part is only data. The rest needs code.**

Late-game captains run out of things that can fight back. We measured it with the game's own `fightingStrength` in 0.9.6:

| Ship | Strength |
|---|---|
| **A captain's ironclad, fully improved** | **242** |
| Toughest ordinary pirate (tier 4 cruiser) | 28 |
| Tier 3 pirate gunboat | 11 |
| Mission `foe` flying an ironclad | 31 |
| Mission `foe` flying a leviathan | 2 |
| Robur's Albatross | 200 |
| Robur's Terror | 388 |
| The Black Aerie | 451 |

Between a tier 4 pirate and Robur there is almost nothing, and roaming pirates stop at tier 3. The Black Aerie is stronger, but a captain may bring three escorts, and three navy gunboats help too.

## Check first: is it already there?

This was compared with every quest, event and news item in 0.9.6. The next version may hold more, so **before building any of this, search the current source and plugins again.**

- **Similar is fine.** Two quests may share a place, a mood or a kind of mission.
- **A duplicate or a parallel is not.** If something already has the same plot, villain or mechanic, extend that and drop this part.
- If the overlap is only a name, a place or a joke, change ours.

What to look for:

- Flagships. *0.9.6 has the Black Aerie and Zheng Yi Sao's Red Autumn, besides Robur's machines and the Martian flagship.*
- Hunters. *In 0.9.6 a navy attacks a captain it hunts on sight, and its fleet keeps the same size. Players report fleets, from pirates and from angry powers, that seek a captain out and grow. If those are in, build section 3 on them.*
- The new hidden tier of hard missions, and any pirate fortresses.

## 1. The fight after the Black Aerie (data only)

The notes for 0.9.0 call the Black Aerie the first great fight, for a middling airship beside three warships. It does that well. What is missing is the second and the third.

A later flagship can be made with a plugin today. `might` may go up to 6 for gas and for shot, and the Black Aerie uses 1.2 and 1.9:

- **For one great ship:** gas 2.5 and shot 2.5, a strength of about 1,240, with one navy gunboat beside you.
- **For several captains:** gas 4 and shot 3, about 2,370, and no navy at all.

It could follow the Black Aerie in the same series, so that the Crow Queen's own answer to losing her fortress is a bigger one.

## 2. Threats that come back stronger

Each event already counts its `rounds`, but only to keep a series in order. `launchBoss` could use it: each return adds a quarter to `might`, up to double. The newspaper can say what she learned from last time.

Strength could also follow the captains who attack, so that one ship and a fleet of eight both get a fight.

## 3. Named captains who roam

A few famous pirates with their own ships, always somewhere in the world. Bars pass on rumours of where they were last seen.

- **Mother Carey**, who only flies in storms.
- **The Magistrate**, who fines you before he fires.
- **Two Bells and Eight Bells**, twins who fight as a pair and avenge each other.
- **The Quiet Mr Pym**, a privateer who sells his services to whichever power likes you least.

They would sit between 60 and 200, flee when badly hurt, and return with a repair and a grudge.

## 4. What this needs

- `foe` accepts `upgrades`, `might` and `devices`, as a boss accepts `might` today. **This one change would make every quest and event able to be hard.**
- `spawnRoamingPirate` limits `boldest` to 3. Let it rise with the best combat rating nearby.
- `PIRATE_SHIPS` gets tiers 5 and 6: an improved cruiser and an improved ironclad.
- `workApparatus` runs only for captains. If enemies could use it too, a fortress could throw lightning.

Pay should rise with it: see `ransom-and-prizes.md`.

## Balance check before release

Joseph tests the game's balance with simulations. **Please put this through the same tests before it goes in.** We do not know how they work, so these are only the numbers that we would look at:

- **Pay for each hour**, beside trading and ordinary missions for a captain at the same stage.
- **Strength of the enemies**, beside the ships that captains usually have when it opens.
- **How often a captain wins**, alone, with three escorts, and with friends.
- **Whether it can be repeated** for easy money.
- **Upkeep**: does a big fleet earn more than its wages, coal, shot and repairs?

Look hardest at the two bigger flagships. Their strengths, about 1,240 and 2,370, come from a formula and not from a fight.
