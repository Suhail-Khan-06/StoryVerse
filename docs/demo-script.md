# Two-minute demo

Before you start, have the API running (`:8013`) and the app open at
`http://localhost:8093` on a desktop-width window, with a phone-width
DevTools view ready.

1. **Discover (0:00).** Point out the featured story, the "Every choice
   changes the story." brand line, the left rail on desktop and the bottom
   tabs on mobile. Hover a poster.
2. **Details (0:15).** Open *The Signal*. Show the runtime range
   (52–70 s), 5 scenes, 2 endings, both endings still locked, and add it to
   the watchlist.
3. **Play (0:25).** Show the custom controls, then press ←/→ to seek and
   *m* to mute. Mention that the controls auto-hide and that the position
   is saved every 5 s.
4. **Decide (0:45).** At the end of the scene the choice overlay slides
   up. Press *1* (or click) to investigate, then reply to the transmission
   to reach the **First Contact** ending.
5. **Ending (1:05).** The ending panel shows 1 of 2 endings found. Press
   *Play again*, leave the plateau, keep driving and reach **The Lost
   Transmission**, which completes the set.
6. **Persistence (1:30).** Reload the page. The Library shows it as
   completed, with both endings, the watchlist and the history.
7. **Resilience (1:45).** In DevTools, block `/api/v1/*` and reload. The
   labelled offline catalogue appears and playback still works. Unblock it
   and press Retry to go back to live data.
8. **Close (1:55).** The engine is pure TypeScript and validated by the
   same fixtures in Python. There are 53 pytest tests, 95 Jest tests and
   18 Playwright tests that drive real H.264 playback.
