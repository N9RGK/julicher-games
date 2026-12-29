# Quest lines for the wider world

**Suggestion for Steam Pirates. With six working plugins.**

**If you already have something for one of these places, keep yours** and take any parts of ours that you like. The files are plain data, so the two are easy to merge.

## How many there are now

We counted every story in 0.9.6. There are **86**: 80 that begin on Earth and 6 that begin on Mars or in the Lidenbrock Sea.

**Of the 80 on Earth, 64 are a single mission** for a notable person of 1895. **16 are quest lines with chapters.** This is where they begin:

| Region | Single missions | Quest lines |
|---|---|---|
| Britain and north-west Europe | 13 | 6 |
| United States and Canada | 0 | 5 |
| East Asia | 5 | 3 |
| Southern and eastern Europe | 14 | 2 |
| South America | 12 | **0** |
| Mexico, Central America and the Caribbean | 8 | **0** |
| South-east Asia | 4 | **0** |
| Australia, New Zealand and the Pacific | 4 | **0** |
| North Africa and the Middle East | 3 | **0** |
| South Asia | 1 | **0** |
| Africa south of the Sahara | **0** | **0** |
| Central Asia and Siberia | **0** | **0** |

Some lines pass through other regions on their way. Even so, 17 of the 63 ports on Earth have no chapter of any story, among them Cape Town, Zanzibar, Lagos, Timbuktu, Aden, Perth and Wellington.

**By stage of the game:** 11 of the 16 quest lines open early, to a captain worth £10,000 or less. The other 5 open late, at £300,000 or more, or follow one that does. **None opens in between.** The middle game has 41 single missions and no quest line at all.

So the best thing to add is a quest line with chapters, outside Europe and the United States, for a captain worth £20,000 to £150,000.

## Check first: is it already there?

- Search the current source and plugins again. The next version may have filled some of these gaps.
- **Similar is fine. A duplicate or a parallel is not.** Extend what is there, and drop this part.
- Nansen's wife Eva and several explorers have single missions already. The ideas here should follow from those.
- Our suggestion for the empty places has seven more. None is repeated here.

## Twenty-nine quest lines, ready to try

These would take the quest lines on Earth from 16 to 45. They are plugins, in the game's own format: [`africa.json`](africa.json), [`southamerica.json`](southamerica.json), [`himalaya.json`](himalaya.json), [`china.json`](china.json), [`siberia.json`](siberia.json) and [`isles.json`](isles.json). Each line has five to seven chapters and opens to a captain worth £25,000 to £100,000.

**If that is too many at once,** start with Africa, South America, the high country and China. They are furthest from the quest lines that the game has now, and most of them cross a whole region from one new place to the next. Each file works without the others.

| Quest line | Begins | Opens at | What it is about |
|---|---|---|---|
| **Africa** | | | |
| The buried books | Timbuktu | £25,000 | Forty chests of manuscripts, thirty-nine aunts and a collector |
| The ledger of the Congo | Lagos | £60,000 | A clerk who notices that rubber comes out and only rifles go in |
| Mama Lokwa's drums | Lagos | £50,000 | Somebody has stopped the river. From the coast to Stanley Falls, the Mountains of the Moon and a round lake |
| The king who sailed away | Timbuktu | £40,000 | A king of Mali sailed west with two thousand boats. Follow him to Brazil |
| Miss Roos's wires | Cape Town | £80,000 | A telegraphist, a private invasion and eleven miles of fence |
| The republic of Libertalia | Zanzibar | £100,000 | Pirates with a constitution, and the navies who want their bay |
| **South America** | | | |
| El Dorado is not a city | Colón | £30,000 | A company that is draining a sacred lake |
| The six knots | Callao | £60,000 | An Inca string in six pieces: Titicaca, the Atacama, Tierra del Fuego, Iguazú, the Amazon and Paititi |
| Manuscript 512 | Rio de Janeiro | £70,000 | A lost city that ants have eaten, and the real ones under the Amazon forest |
| A letter in your own hand | Punta Arenas | £30,000 | The City of the Caesars, which you have visited and forgotten. No fighting |
| The Prince of Trindade | Rio de Janeiro | £40,000 | A man who declared himself prince of a desert island |
| The ship on the hill | Callao | £60,000 | A rubber baron who has a steamship dragged over a mountain |
| **The high country: Nepal and Tibet** | | | |
| The valley behind the snow | Calcutta | £50,000 | Shangri-La. A woman of seventy went out to post a letter when she was nine, and cannot find the way back |
| Four thousand paces | Calcutta | £40,000 | A secret surveyor who told one lie on a map, to protect a village |
| Straight Back | Shanghai | £60,000 | The women who carry tea over the mountains buy an airship |
| Pasang and the yeti | Calcutta | £30,000 | Somebody borrows the butter at night, and washes the bowl |
| **China** | | | |
| The clay ear | Shanghai | £90,000 | The First Emperor's tomb, and a tonic for living for ever |
| The lake that left | Tashkent | £40,000 | A ferryman looks for his lake across the Taklamakan |
| Madame Qiu's river | Shanghai | £50,000 | The Yangtze, from the gorges to the first drop in Tibet |
| Dragon bones | Hong Kong | £70,000 | An apothecary finds writing on his medicine. Anyang, the Amur and the Gobi |
| **Siberia and Russia** | | | |
| The grave with no mark | Irkutsk | £40,000 | Genghis Khan's grave, and how to see that nobody finds it |
| The warm island | St Petersburg | £60,000 | Sannikov Land, mammoths and buttercups |
| White Waters | Tashkent | £25,000 | Sixty pilgrims and a goat look for a perfect country |
| Dr Veresova | Vladivostok | £60,000 | A very good doctor on a prison island. Mind your watch |
| **The islands** | | | |
| The Governor of a Hole | Colón | £25,000 | The treasure of Lima, and a man who does not quite want to find it |
| The stones that flew | Manila | £100,000 | Nan Madol, and an engineer who should have asked why they stopped |
| The wooden words | Valparaíso | £40,000 | The last person who remembers how Easter Island's writing begins |
| The Queen of the Coconuts | Perth | £30,000 | A family that owns some islands for ever, if the damp has not got in |
| The erased islands | Wellington | £60,000 | 123 islands were crossed off the charts, and three were real |

The people are invented. These are not:

- **The erased islands.** Sir Frederick Evans, hydrographer to the Royal Navy, took 123 islands off the Pacific charts in the 1870s, three of them by mistake. ([Newser](https://amp.newser.com/story/214423/the-man-who-erased-islands-from-our-maps.html))
- **The Congo.** In the 1890s a shipping clerk, E. D. Morel, saw that ivory and rubber came out and guns went in. ([LitCharts, on *King Leopold's Ghost*](https://litcharts.com/lit/king-leopold-s-ghost/chapter-11)) A photographer from Lagos, Herzekiah Shanu, worked against the abuses. ([Wikipedia](https://en.wikipedia.org/wiki/Herzekiah_Andrew_Shanu))
- **The king who sailed away.** Mansa Musa told people in Cairo that the king before him had sailed into the Atlantic and had not come back. That he arrived is our invention.
- **Manuscript 512** is real, and is in Brazil's National Library. ([National Geographic](https://www.nationalgeographic.com/history/article/percy-fawcett-search-lost-city-of-z?linkId=472178733))
- **The hidden valley.** Tibetan Buddhists tell of hidden lands called *beyul*. One of them, Pemako, is said to be behind the waterfalls of the Tsangpo gorge. ([Sacred Land](https://sacredland.org/beyul-of-the-himalaya-nepal-tibet-india/)) The name Shangri-La comes from a novel of 1933, so our valley has no name.
- **The secret surveyors.** The pundits mapped Tibet in disguise and counted their steps on prayer beads. Nain Singh counted two and a half million. ([Whipple Museum](https://www.whipplemuseum.cam.ac.uk/explore-whipple-collections/astronomy-and-empire/local-knowledge/pundits-and-great-game))
- **The tea porters** carried bricks of tea from Ya'an up to Kangding, for Lhasa. ([National Geographic](https://www.nationalgeographic.com/magazine/2010/05/tea-horse/))
- **The rivers of mercury** in the First Emperor's tomb are in Sima Qian's history. ([Chemistry World](https://www.chemistryworld.com/features/flowing-rivers-of-mercury/8122.article)) The clay army was found in 1974, so our heroine covers it up again.
- **The Yangtze.** The first steamer reached Chongqing in March 1898, so ours is three years early. ([Made in China Journal](https://madeinchinajournal.com/download/24016)) Old coffins hang on the cliffs of the gorges. ([Travel China Guide](https://www.travelchinaguide.com/river/yangtze_attraction/little_gorge/suspended_coffins.htm)) That they are pilots is our invention.
- **Not looked up again for this suggestion:** the wandering lake of Lop Nor, the writing on dragon bones, the talking drums, the dark earth and ditches of the Amazon, and the king's voyage. They come from general knowledge, so check them before you rely on them.
- **Trindade.** James Harden-Hickey declared himself its prince in 1893. Britain landed there in 1895 for a telegraph station, and it went to Brazil. ([Wikipedia](https://en.wikipedia.org/wiki/Principality_of_Trinidad))
- **The ship on the hill.** Carlos Fitzcarrald had a steamship carried over an isthmus in Peru by forced labour. ([Wikipedia](https://en.wikipedia.org/wiki/Isthmus_of_Fitzcarrald))
- **Sannikov Land** was reported in 1811 and again by Baron Toll in 1886, and is not there. ([Wikipedia](https://en.wikipedia.org/wiki/Sannikov_Land))
- **White Waters**, or Belovodye, was a legend of the Old Believers, and people did set out to find it. ([Russia Beyond](https://www.gw2ru.com/history/2758-belovodye-promised-land-old-believers))
- **Sakhalin** was a prison island. Its most famous thief, Sonya Golden Hand, met Chekhov there in 1890. ([Wikipedia](https://en.wikipedia.org/wiki/Sonya_Golden_Hand))
- **The coconuts.** Queen Victoria gave the Cocos (Keeling) Islands to one family for ever in 1886. ([National Archives of Australia](https://www.naa.gov.au/node/3188))
- **Timbuktu** hid its libraries in walls and in the desert. ([National Geographic](https://www.nationalgeographic.com/history/history-magazine/article/timbuktu-true-treasure-is-its-libraries))
- **The treasure of Lima.** August Gissler lived on Cocos Island until 1908 and found six gold coins. ([Wikipedia](https://en.wikipedia.org/wiki/August_Gissler))

**Tested:** the game's checker finds no faults, and no clashes with the twelve plugins of 0.9.6 or with our others. A script accepted and finished all 163 chapters in order in the game's engine. It decided the fights and flew no long voyages, so **difficulty, time limits and pay have not been tested by a player.** The rewards of a line come to between £51,500 and £148,000.

**Three things to look at closely:** the Congo line is serious, and should stay so. White Waters, Nan Madol, the hidden valley, Mount Kailash and the Congo creature belong to living traditions, and are written to respect them. We also have a draft about lost cities, not submitted yet. It has shorter ideas for Libertalia, El Dorado, the City of the Caesars, Nan Madol and Shambhala, and these quest lines would replace them.

## Six more ideas, not written yet

- **The yellow tiger flag** (Hong Kong). On 23 May 1895, three weeks after the game begins, Formosa declared itself a republic. It lasted until October. ([Wikipedia](https://en.wikipedia.org/wiki/Republic_of_Formosa))
- **The garden of the Old Man** (Teheran). The Mongols burned the library of Alamut in 1256. Three books from it have come up for sale, and the ink is not old.
- **The gun-runners** (Havana or New Orleans). Cuba rose against Spain in February 1895, and ships slipped out of Florida with rifles.
- **The ship in the dunes** (Sydney, then Lisbon). A wreck that would make a good many maps wrong.
- **The Money Pit** (Halifax). A company was formed in 1893 to dig up Oak Island. You are paid in shares.
- **Two men on the ice** (Stockholm). Nansen and Johansen are walking home from the furthest north that anybody has been. Eva Nansen's mission is in the game: this is what she asks next.

The Middle East would still have no quest line, so it should come next.

## Shape of a middle game quest line

- Five to seven chapters, opening at a worth of £20,000 to £150,000 and a combat rating of 1 to 3.
- At least one choice of side, and one chapter without a fight.
- An ending that changes something on the map: a friend in a port, a route, a device, a flag.
- The people of the place are its heroes. Collectors, companies and empires make good villains.

## Balance check before release

Joseph tests the game's balance with simulations. **Please put this through the same tests before it goes in.** We do not know how they work, so these are only the numbers that we would look at:

- **Pay for each hour**, beside trading and ordinary missions for a captain at the same stage.
- **Strength of the enemies**, beside the ships that captains usually have when it opens.
- **How often a captain wins**, alone, with three escorts, and with friends.
- **Whether it can be repeated** for easy money.
- **Upkeep**: does a big fleet earn more than its wages, coal, shot and repairs?

Look hardest at the last chapters, which pay from £24,000 to £85,000, and at the two that open at £100,000: an ironclad with four cruisers, and an ironclad with three in a storm.
