# Stories for the empty places

**Suggestion for Steam Pirates. Most of these could be plugins.**

We measured the distance from many places to the nearest port and to the nearest spot used by a story on Earth. These are the emptiest that also have a good reason to go there. Distances are in sea miles.

| Place | Nearest port | Nearest story | Idea |
|---|---|---|---|
| Lincoln Island, South Pacific | 1,670 | 2,351 | Captain Nemo's island |
| Kerguelen, Southern Ocean | 2,307 | 2,844 | A weather station that reports weather from next week |
| New Guinea and the Torres Strait | 1,483 | 1,645 | Pearl fleets and the raiders who follow them |
| Bering Sea | 1,721 | 1,394 | Seal poachers, and three navies chasing them |
| Eastern Carolines | 1,812 | 1,457 | The heirs of Bully Hayes |
| Franz Josef Land | 1,283 | 659 | An explorer who does not wish to be rescued |
| Horn of Africa | 436 | 1,032 | Rifles for the Emperor Menelik |

## Check first: is it already there?

This was compared with every quest, event and news item in 0.9.6. The next version may hold more, so **before building any of this, search the current source and plugins again.**

- **Similar is fine.** Two quests may share a place, a mood or a kind of mission.
- **A duplicate or a parallel is not.** If something already has the same plot, villain or mechanic, extend that and drop this part.
- If the overlap is only a name, a place or a joke, change ours.

What to look for:

- Captain Nemo. *0.9.6 has one newspaper item about the Nautilus and no quest.*
- Secret islands. *Robur has one west of Hawaii. Nemo's should feel different: a refuge, not a lair.*
- Places that newer quests have filled since the table below was made.

## The one to start with: Nemo's island

In Verne's *The Mysterious Island*, Nemo's last harbour is Lincoln Island, in the emptiest part of the game's map. Verne has Nemo die there and the island blow apart. By 1895 only a rock should be left. So who is lighting the lamps?

1. **Wellington.** A whaler has seen electric light under the sea, where the chart shows nothing.
2. **The reef.** Hold still over it in fog. Something surfaces, looks at you, and goes down.
3. **Honolulu.** An old man named Ayrton will talk about the island if you bring him tobacco and no questions.
4. **Calcutta.** Prince Dakkar, who became Nemo, had a family. His granddaughter has the drawings of the *Nautilus*.
5. **The island.** Three empires have followed you. She is ready for them, and wants to know which side you are on.

**Finishing** opens a hidden harbour with a yard and no flag: the only port in the South Pacific, and a home for captains whom nobody else will let in. That last part needs code, since a plugin cannot add a town on Earth yet.

## Shorter ones

- **Bering Sea.** An 1893 tribunal upheld the right to hunt seals on the open sea, with limits. ([Canadian Encyclopedia](https://thecanadianencyclopedia.ca/en/article/bering-sea-dispute)) The poachers have airships now. Work for the patrol, or for a naturalist who is counting the seals and does not like the answer.
- **Carolines.** Bully Hayes, "the last of the buccaneers", was killed off Kosrae in 1877. ([Wikipedia](https://en.wikipedia.org/wiki/Bully_Hayes)) Four people say that they are his heir. All four have the same map, with different islands torn off.
- **Horn of Africa.** In 1895 Ethiopia was bringing in modern arms through Djibouti while Italy prepared for war. ([South African Military History Society](https://samilitaryhistory.org/lectures/adowa.html)) Run convoys through the blockade. An Italian captain should be offered the other side of it.

A `towns` list for the Earth in plugins, as realms already have, would let Manaus, Circle City or Thursday Island open when their stories do.

## Balance check before release

Joseph tests the game's balance with simulations. **Please put this through the same tests before it goes in.** We do not know how they work, so these are only the numbers that we would look at:

- **Pay for each hour**, beside trading and ordinary missions for a captain at the same stage.
- **Strength of the enemies**, beside the ships that captains usually have when it opens.
- **How often a captain wins**, alone, with three escorts, and with friends.
- **Whether it can be repeated** for easy money.
- **Upkeep**: does a big fleet earn more than its wages, coal, shot and repairs?

These are ideas without numbers yet. Each needs this check once it has rewards and enemies.
