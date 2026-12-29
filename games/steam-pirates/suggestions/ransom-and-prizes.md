# Ransom and prizes

**Suggestion for Steam Pirates. Needs code.**

Pirates used to carry more than their holds could fit, and hunting them paid well. The fix was right, because a tiny ship should not drop a lighthouse. It also took away most of the late-game income. This brings the income back with loot that is small and valuable.

## Check first: is it already there?

This was compared with every quest, event and news item in 0.9.6. The next version may hold more, so **before building any of this, search the current source and plugins again.**

- **Similar is fine.** Two quests may share a place, a mood or a kind of mission.
- **A duplicate or a parallel is not.** If something already has the same plot, villain or mechanic, extend that and drop this part.
- If the overlap is only a name, a place or a joke, change ours.

What to look for:

- Goods that exist once, passengers, captives or rewards for a rescue. *0.9.6 has none. The nearest thing is the strongbox found after a survey.*
- Any newer change to what pirates carry. The table below is from 0.9.6.

## Prizes: one-off goods outside the market

A prize is a single thing with a name, a value and somewhere to take it. No market lists it, no telegraph prices it, and when it is delivered it is gone. It cannot be traded in a loop.

```js
ship.prizes = [{ id, kind: 'captive', name: 'Lady Ottoline Marsh', worth: 15000, home: 'town0', from: 'pirates', until }]
```

| Kind | Found on | Where it goes |
|---|---|---|
| Gems | Any pirate, now and then | Any capital, at a fixed price |
| Captive | Tougher pirates, liners, yachts | Home, or to a ransom broker |
| Treasure | Treasure fleets and flagships | A museum, a rightful owner, or a private buyer |

Prizes take no room in the hold.

## Captives: rescue or ransom

- **Rescue.** Pirates sometimes hold a captive. Take them home and the family pays **half the ransom**, their government thinks better of you, and a letter arrives.
- **Ransom.** If you took them yourself, from a liner or a yacht, a broker pays the **full ransom**. Their government thinks much worse of you.
- **A time limit.** If you wait too long, they escape at the next harbour, with your spoons.

Captives are never harmed. They complain about the cabins. The rich ones could be named in the newspaper before they sail, so a careful reader knows who is aboard.

## Better pay from pirates

Today a beaten pirate gives up half its money. `spawnPirate` gives it £160 to £260 × (tier + 1)^1.7. These are averages, without cargo:

| Tier | You get now | Whole purse | Gems, 25% chance | Captive, 10% chance (ransom) | New average |
|---|---|---|---|---|---|
| 0 | £105 | £210 | £150 | £1,000 | £298 |
| 1 | £341 | £682 | £400 | £2,500 | £907 |
| 2 | £680 | £1,359 | £1,000 | £6,000 | £1,909 |
| 3 | £1,109 | £2,217 | £2,500 | £15,000 | £3,592 |
| 4 | £1,619 | £3,239 | £6,000 | £40,000 | £6,739 |

The new average counts a captive at half the ransom. Early pirates stay modest. A dozen tier 3 pirates would pay about £43,000 instead of £13,300.

## Where it touches the code

- `spoils.js`: `shareLostBy` returns a half for pirates. Money could be the whole purse while cargo stays at half. Prizes move whole, to the winner.
- `ship.js`: `prizes: []` for new ships and old saves, and counted in `worthOf`.
- `fleet.js`: `spawnPirate` rolls for gems and captives.
- Harbour: a short list of the prizes you can deliver here.
- Plugins: an optional `prize` on a mission, so events can carry a named one.
- Between captains: does a beaten captain lose prizes? We suggest one, chosen by the winner.

## Balance check before release

Joseph tests the game's balance with simulations. **Please put this through the same tests before it goes in.** We do not know how they work, so these are only the numbers that we would look at:

- **Pay for each hour**, beside trading and ordinary missions for a captain at the same stage.
- **Strength of the enemies**, beside the ships that captains usually have when it opens.
- **How often a captain wins**, alone, with three escorts, and with friends.
- **Whether it can be repeated** for easy money.
- **Upkeep**: does a big fleet earn more than its wages, coal, shot and repairs?

Look hardest at the table of new averages. It would make tier 3 pirates pay about three times what they do now. The chances and values are guesses.
