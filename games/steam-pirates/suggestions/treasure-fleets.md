# Treasure fleets

**Suggestion for Steam Pirates, with a plugin that works in 0.9.6:** [`treasure-fleets.json`](treasure-fleets.json)

Wherever there was a mining bonanza in 1895, treasure has to fly home. The newspapers announce it, the bars offer work, and captains go and get it. This gives the middle and late game something worth chasing on Earth.

## Check first: is it already there?

This was compared with every quest, event and news item in 0.9.6. The next version may hold more, so **before building any of this, search the current source and plugins again.**

- **Similar is fine.** Two quests may share a place, a mood or a kind of mission.
- **A duplicate or a parallel is not.** If something already has the same plot, villain or mechanic, extend that and drop this part.
- If the overlap is only a name, a place or a joke, change ours.

What to look for:

- Events with treasure, bullion, liners or yachts. *0.9.6 has none.*
- Work around Pará. *Emílio Goeldi has one short survey over the Amazon.*
- The new hidden tier of hard missions. If it sends captains after rich convoys, these fleets should be some of its targets.

## What is in the plugin

| Event | Where | What happens |
|---|---|---|
| The treasure fleet sails | Amazon | A syndicate loots a drowned city. Flagship: the Golden Raft, a flying fortress. £120,000 shared. |
| The Coolgardie gold race | Perth to London | Three fast racers, one leg after another. |
| The Sun's Share | Peru | Gold from a reopened Inca mine comes down to Callao. |
| The Yukon strongbox | Gulf of Alaska | A thief flies the season's gold out through a storm. |
| The Tsar's ninth crate | Lena goldfields | A corrupt governor guards his theft with an ironclad and four cruisers. |
| The Halcyon Empress sails | London to New York | The richest passenger list in history. Guard the liner, or rob the tender with the jewels. |
| A millionaire's holiday | Mediterranean | A rich man tells the newspapers where his yacht will be. |

There are also two stories at Pará: a five-chapter quest about the syndicate, and a repeating three-chapter hunt that opens after it, so there is always work for a big ship.

Our favourite is the Coolgardie race. The company's president is asked about pirates and laughs: no pirate alive could possibly fly fast enough to catch his fleet. He then gives the reporter the date and the route.

## Why these places

The game opens on 1 May 1895. These are real:

- **Amazon:** French troops entered disputed Amapá on 15 May 1895, a year after gold was found on the Calçoene. ([Amapá Question](https://en.wikipedia.org/wiki/Amap%C3%A1_Question))
- **Western Australia:** gold at Coolgardie in 1892 and Kalgoorlie in 1893. ([Gold rushes](https://en.wikipedia.org/wiki/Western_Australian_gold_rushes))
- **Alaska:** Circle City grew from the 1893 Birch Creek strike, before the Klondike. ([National Park Service](https://www.nps.gov/yuch/learn/historyculture/circle-city.htm))
- **Siberia:** the Lena fields led Russian gold after 1876. ([Library of Congress](https://www.loc.gov/collections/meeting-of-frontiers/articles-and-essays/development/siberian-mining/))
- **Peru:** Vilcabamba was the last Inca capital, until 1572. ([Vilcabamba](https://en.wikipedia.org/wiki/Vilcabamba,_Peru))

The people, companies and plots are invented.

## What was tested

- `faultsIn` and `clashesBetween` find no problem beside the twelve current plugins.
- In a headless 240-day voyage, seven event series ran and their missions could be accepted. The yacht was added later and its peak was tested on its own.
- Fights were **not** played by hand, so rewards and difficulty need tuning.

## What a small code change would add

1. **Ships that travel.** A `foe` stays near its spot, so the race is three separate ships. A `route` (a list of towns) would make it a real chase.
2. **Speed.** The racers fly at 66. A fully improved ironclad with a master engineer reaches 83. A `speed` field would let the president be nearly right.
3. **A flag.** A `foe` counts as a pirate, so robbing one near a town *improves* your standing there. A `power` field would make robbing British gold cost you with Britain.
4. **Once per event.** Event missions can be taken again while the peak lasts. That is good for farming, but may pay too much.

## Balance check before release

Joseph tests the game's balance with simulations. **Please put this through the same tests before it goes in.** We do not know how they work, so these are only the numbers that we would look at:

- **Pay for each hour**, beside trading and ordinary missions for a captain at the same stage.
- **Strength of the enemies**, beside the ships that captains usually have when it opens.
- **How often a captain wins**, alone, with three escorts, and with friends.
- **Whether it can be repeated** for easy money.
- **Upkeep**: does a big fleet earn more than its wages, coal, shot and repairs?

Look hardest at missions that can be taken again while an event lasts, and at the repeating hunt from Pará, which pays £22,000, £30,000 and £48,000. The treasure ships themselves are weak (strength 1 or 2), so the guards are the fight.
