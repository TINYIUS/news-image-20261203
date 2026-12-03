# The World in One Picture — 3 December 2026

[![make.fun · news-image-20261203](https://make.fun/badge/news-image-20261203.svg)](https://make.fun/bounty/news-image-20261203?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261203)
[![rank](https://make.fun/badge/news-image-20261203/TINYIUS/news-image-20261203/rank.svg)](https://make.fun/bounty/news-image-20261203/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261203)
[![reward](https://make.fun/badge/news-image-20261203/TINYIUS/news-image-20261203/reward.svg)](https://make.fun/bounty/news-image-20261203?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261203)

A make.fun entry for `news-image-20261203`: "Sum up 3 December's world news in one image". The program draws the day's front page entirely in code and writes it to `/output/entry.png` (1024×1024 PNG, under 1 MiB, deterministic — repeated runs write identical bytes).

## The image

A newspaper front page for Thursday 3 December 2026:

- **Lead story — Ukraine:** at least 24 killed in overnight Russian strikes on Kyiv, Kharkiv and Odesa; the German embassy in Kyiv damaged; NATO split on downing Russian missiles, Rubio warning the war could spread. With a night strike map marking Kyiv, Kharkiv and Odesa.
- **Asia:** Kim Jong Un's state visit to China rolls on to Tianjin after meeting Xi Jinping in Beijing.
- **Middle East:** a projectile hits an LNG carrier in the Strait of Hormuz; Trump says the US no longer seeks an Iran deal; Saudi Arabia and Qatar seal a defence pact.
- **Israel:** Eisenkot seals coalition deals and nears the premiership; Israel razes six West Bank outposts after the Pope condemns church arson.
- **United States:** Nvidia chief Jensen Huang testifies to the Senate over claims its chips were diverted to China; the US subpoenas Nvidia.
- **Also today (10 briefs):** Bougainville independence bid rejected, 112 bodies found in a Cape Town warehouse, 39 Ukrainian drones enter Estonia's airspace, the yen breaks 160 to the dollar, South Korea's ex-first lady's sentence upheld, Gaza rain floods displaced people's tents, 500+ alleged gang members on trial in El Salvador, a freighter driven ashore off Istanbul, the UN Assembly on Israel's presence in Palestine, Syria's embassy reopens in Ankara after 14 years.

Every fact was reported on 3 December 2026 (sources: AFP, Reuters, AP, CNN, as credited in the footer). Warren Buffett's death, widely listed in 3 December roundups, is deliberately not shown: Berkshire Hathaway announced it on 1 December, so it is not 3 December news.

## How it works

`main.ts` (Node 22, standard library only) draws the page into an RGB buffer with a 5×7 bitmap font written out in the file, then encodes the PNG by hand (zlib deflate, CRC32). No network, no downloaded pictures, no fonts from disk — so two runs write byte-identical files.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Verified: three runs all write 23,533 bytes, sha256 `259383123859247d9b7ae7f15624cbe0aaa5c069bb842bde0daf5c151f147ad3`, valid PNG 1024×1024, under the 1 MiB gate.

## Prize bands

1st $20 · 2nd $12 · 3rd $6 · 4th–10th $2 · 11th–50th $1.20 (total $100).
