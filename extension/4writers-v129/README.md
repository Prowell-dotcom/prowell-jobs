# Prowell 4Writers Watcher — v2.1.29.7

This is an **independent 4Writers-only** Chrome extension based on the **v2.1.29** four-site runtime, released separately from the live dual-platform bot. It has only two extension popup actions: **START WATCH** and **STOP**. It is packaged as `prowell-4writers-v2.1.29.7.zip` in the administrator-only Prowelljobs dashboard.

## Alternating refresh

The explicit cycle is **20 → 7 → 16 → 3 → 18 → 10 → 14 → 5 → 19 → 2 → 12 → 8 → 17 → 4 → 13 → 6 → 15 → 9 → 11 seconds**, then repeats. Every whole-second interval from **2 through 20 seconds appears exactly once** per cycle, and none exceeds 20 seconds. This is a fixed, testable operational sequence, not designed to evade website monitoring. The next delay is based on the stored refresh count, so page reloads do not restart the sequence. START WATCH resets it to 20 seconds.

The 4Writers account overview reloads its current URL after the chosen delay. On the Writings and Rewritings listings, the original v2.1.29 refresh controller switches between the website's own section links after the chosen delay and reloads only if a required section link cannot be found. When an order is present, the DOM observer stops the refresh immediately. Incomplete/blocked pages are never blindly reloaded. Delays are **scheduled waits**, not guarantees of wall-clock reload frequency; website page load and Chrome throttling add time. If a link-click fails, the controller schedules another ordinary interval instead of silently stopping; on browser pageshow it also rechecks whether the watcher remains armed. Security warnings still force STOP.

## Order workflow

Available orders: request existing sound, cancel refresh, open **View**, confirm the matching Order ID, click **Take it**, allow the narrowly scoped site's **Are you sure?** confirmation, click **OK** once, and persist **STOP**. After **OK**, a one-use, time-limited marker follows the acknowledgement handoff, including same-tab navigation. It **first scrolls the acknowledgement page to the bottom** (including a nested scrollable panel if present), **then** searches for the unique visible **I understand the order** button, **waits one second after locating it**, rechecks that the same button is still present, and clicks it exactly once. The one-second pause applies only to this final acknowledgement. This also handles a button that is rendered only after scrolling. DOM observation can react immediately; a 200-ms fallback retry runs only while the button has not appeared. To prevent duplicate final acknowledgements after navigation or repeated DOM changes, the bot clears the pending acknowledgement in Chrome storage **before the click**. The bot remains STOPPED; it does not restart automatically. If the acknowledgement is absent, ambiguous, blocked, or expired, it stops and leaves remaining actions manual. Clicking a browser control does not guarantee the website assigned the order.

Processing orders: original v2.1.29 behavior, sound → STOP → View once → scroll matching processing details to the bottom. It never takes a processing order.

Security warnings cause STOP without order actions. No challenge bypass or stealth features are included. A new START WATCH is required to resume after STOP. Simulated tests cannot guarantee assignment success or timing on the live website.

## Installation

Sign in to the [Prowelljobs admin dashboard](https://prowelljobs.com/admin) and click **Download 4Writers-only v2.1.29.7 ZIP**. Extract the ZIP and load the folder through `chrome://extensions` → Developer Mode → **Load unpacked**. Disable any other 4Writers automation extensions on the same browser tabs to avoid conflicting actions. This standalone extension uses its own `four_v129_` storage prefix and has **no Good-Writers host permission**.
