# Defend the Wall

A tiny pixel game: choose one of Daenerys's three dragons, burn the ice walkers, and keep the Wall standing.

**Play it:** https://urviiigupta.github.io/defend-the-wall/ · Volume I of [The Library](https://urviiigupta.github.io/the-library/)

| Dragon | Colours | Strength |
| --- | --- | --- |
| Drogon | black and scarlet | hottest fire, slower flight |
| Rhaegal | green and bronze | fastest flight |
| Viserion | cream and gold | Inferno charges sooner |

| | Mouse or touch | Keyboard |
| --- | --- | --- |
| Fly and breathe fire | point where the fire should land, and hold | arrows or WASD, Space |
| Inferno (when the gold bar is full) | tap the button | X |
| Pause | | P |

Giants throw ice spears; burn them before they land. Catch a raven for a few seconds of wildfire.

Plain HTML canvas and JavaScript, with no dependencies. The art is drawn in Python:

```bash
pip install pillow
python tools/make_sprites.py
```
