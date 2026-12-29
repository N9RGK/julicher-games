# Tesla's stolen thunder

**Suggestion for Steam Pirates, with a quest that works in 0.9.6:** [`stolen-thunder.json`](stolen-thunder.json)

Tesla's story ends with a promise: *yours is the only ray left in the world*. This is what happens when that stops being true.

## Check first: is it already there?

This was compared with every quest, event and news item in 0.9.6. The next version may hold more, so **before building any of this, search the current source and plugins again.**

- **Similar is fine.** Two quests may share a place, a mood or a kind of mission.
- **A duplicate or a parallel is not.** If something already has the same plot, villain or mechanic, extend that and drop this part.
- If the overlap is only a name, a place or a joke, change ours.

What to look for:

- What Tesla's own story says. *This continues it: Null stole the notebook there, and Tesla says that yours is the only ray left.*
- Other stolen inventions. *The British and German flag stories have them too, so this one is about the race and the choice, not the theft.*
- Hunters that seek a captain out and grow. Part two should be one of those, not a second system.

## Part one: the copy (in the plugin)

It opens after Tesla's five chapters, at a worth of £250,000 and a rating of Ace.

1. **New York.** Something has melted a whaler. Find the glass it left on the sea.
2. **London.** Null had a pupil, Doctor One, who has only the stolen notebook. A ministry's agent is already looking for him.
3. **Hamburg.** Doctor One has auctioned the drawings. Stop the winner, who flies an ironclad.
4. **New York.** Doctor One waits inside a storm in the First Principles, a machine of strength 200. Leave nothing for the navies to find.

The game's own checker accepts it, and all four chapters were completed in order in a headless run with the fights decided by script. Nobody has fought them by hand. The First Principles borrows the Albatross, so it needs its own drawing.

**With code:**

- **Lightning.** Enemies cannot use the coil yet. A flying fortress that throws lightning would be a fine end to this.
- **A real race.** The powers' warships converge on the wreck. If they reach it first, that power's ironclads carry the ray until somebody deals with it.
- **A choice.** Destroy the last drawings, as Tesla asks, or sell them to one power for a fortune and its friendship. Tesla will know.

## Part two: the reckoning (needs code)

Tesla gave you the weapon for peace. If you turn to piracy with it, he comes to ask for it back.

It starts when a captain who carries one of his devices is hunted by two or more powers, or has robbed enough ships that are not pirates. A letter comes first: *I would be sorry to have to come and ask for it back.* Then his apprentice arrives in a ship built for one purpose, with a better coil than yours.

The captain can choose:

- **Give the device back.** It is taken out of the ship and the hunt ends. A captain who mends their ways may earn it again.
- **Keep it.** The apprentice comes back, a little stronger each time. Beating her wins time, not peace.
- **Make amends.** Bring your standing back above *Hunted* and she stops looking.

It should be a dilemma and a nuisance, not a wall: she comes seldom, never into a harbour, and she always lets a beaten captain go.

**If hunters are already on the way.** In 0.9.6 a navy attacks a captain it hunts when it sees them, and its fleet keeps the same size. Players report fleets that seek a captain out and grow, sent by pirates or by an angry power. She should be one more hunter in that system and not a system of her own. What she adds is the choice: she can be sent home by giving something up.

The rule could suit any inventor. Edison would send a bill.

## Balance check before release

Joseph tests the game's balance with simulations. **Please put this through the same tests before it goes in.** We do not know how they work, so these are only the numbers that we would look at:

- **Pay for each hour**, beside trading and ordinary missions for a captain at the same stage.
- **Strength of the enemies**, beside the ships that captains usually have when it opens.
- **How often a captain wins**, alone, with three escorts, and with friends.
- **Whether it can be repeated** for easy money.
- **Upkeep**: does a big fleet earn more than its wages, coal, shot and repairs?

Look hardest at the last chapter: a strength of 200 with four cruisers, against a captain who may have only just reached £250,000. It pays £220,000.
