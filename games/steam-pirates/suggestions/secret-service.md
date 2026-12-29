# The secret service, and earning the great ships

**Suggestion for Steam Pirates. The quests could begin as plugins. The gate is a small code change.**

## Check first: is it already there?

This was compared with every quest, event and news item in 0.9.6. The next version may hold more, so **before building any of this, search the current source and plugins again.**

- **Similar is fine.** Two quests may share a place, a mood or a kind of mission.
- **A duplicate or a parallel is not.** If something already has the same plot, villain or mechanic, extend that and drop this part.
- If the overlap is only a name, a place or a joke, change ours.

What to look for:

- The flag stories. ***They are already spy stories:*** *Britain has stolen drawings from Glasgow and Germany a stolen formula. This should be their second act, with the same people, and not a parallel set.*
- The new hidden tier of hard missions. If it is given by governments, put these chapters inside it.
- Any newer gate on the great ships. It has been suggested before.

## The problem

Each flag's five-chapter story asks for nothing but the flag. Chapter three gives a letter of marque and chapter five a naval commission, which opens cruisers and ironclads. A captain can hold those papers after a few early missions, and then only money is left.

## The gate

The great ships should be a government's thanks for something large.

`whyNotBuy` already checks `needs` on any airship, and the ships of other worlds use it. The Earth's do not. It needs one more thing, a story for each flag:

```js
battleship: { ..., needs: { story: 'service', byFlag: true, chapters: 5, until: 'Built only for those who have served in secret' } }
```

- A **cruiser** opens after chapter two of your flag's secret service, an **ironclad** after chapter five.
- The check runs only when a ship is bought, so nobody loses one they have.
- Six flags could later mean six different ironclads.

## The secret service

It opens after your flag's story and continues it, at a rating of Veteran and a standing of 8. Nobody announces it. One day the person who gave you your first mission is sitting at another table, and does not know you.

| Flag | The work |
|---|---|
| Britain | A dreadnought is building at Hamburg. Measure her, then see that her launch goes badly. |
| Germany | Somebody at Naples is selling the Triple Alliance's codes by the page. Buy the wrong page on purpose. |
| France | A clerk is selling plans from a waste-paper basket in Paris. Follow the basket. |
| Russia | Someone is mapping the passes above Tashkent and calling it botany. |
| Japan | A foreign yard has sold the same cruiser to two navies. Make sure it is delivered to one. |
| United States | A canal company in Colón has far more guns than shovels. |

It happened: in August 1893 two French naval officers were arrested at Kiel, posing as tourists on an English yacht. ([Schmidt, 2004](https://www.ssoar.info/ssoar/handle/document/55819)) The dreadnought is a little early, as everything here is.

## New kinds of mission

| Kind | What you do | Closest thing today |
|---|---|---|
| `shadow` | Stay in sight of a ship and out of its guns | None |
| `spy` | Fly slowly over a guarded yard without being seen | `survey`, unguarded |
| `sabotage` | Get in, hold still for some seconds, get out as the alarm goes | None |
| `exchange` | Meet a stranger at sea, and decide if they are the right one | `courier` |

Until those exist, `survey`, `courier`, `foe` and `warship` can carry a first version.

## Making it matter

- The rival you hurt has one ironclad fewer for a while, and its merchants pay for it.
- A captain who is caught is disowned. Your own government fines you in public and pays you in private.
- The last chapter offers a rival's better price. Changing sides keeps the ship and loses the flag.

## Balance check before release

Joseph tests the game's balance with simulations. **Please put this through the same tests before it goes in.** We do not know how they work, so these are only the numbers that we would look at:

- **Pay for each hour**, beside trading and ordinary missions for a captain at the same stage.
- **Strength of the enemies**, beside the ships that captains usually have when it opens.
- **How often a captain wins**, alone, with three escorts, and with friends.
- **Whether it can be repeated** for easy money.
- **Upkeep**: does a big fleet earn more than its wages, coal, shot and repairs?

Look hardest at how long it takes to earn an ironclad, and at whether the new gate holds captains back for too long.
