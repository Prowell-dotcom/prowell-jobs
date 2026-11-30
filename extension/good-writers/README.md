# Good-Writers Standalone Watcher — v1.0.18

This is the **separate Good-Writers Chrome extension**. It does not modify the dual-platform bot. The popup has **START WATCH** and **STOP**.

## Monitoring

On an idle Good-Writers Available Orders listing, schedule a page refresh every **2 seconds**. The DOM observer detects new orders immediately between refreshes. Browser loading and throttling can extend wall-clock intervals.

## Automatic order taking

For a **new available order**, cancel refresh and request a sound, open **View**, verify the matching Order ID in the order information, scroll the verified **View details panel if needed to reach Take it**, click **Take it**, handle the expected **Are you sure?** confirmation, click **OK**, and persist **STOP**. When the unique visible **I understand** or **I understand the order** button appears, **do not scroll after OK**. Instead, wait **1 second**, verify the same button and safe page are still present, and click it exactly once. Remain stopped; a fresh START WATCH is manual.

If the site navigates within the same tab after OK, the pending one-use acknowledgement can resume on the new page. This is not an extra order-taking attempt; Chrome storage clears the one-time marker before the final click. If a control is missing or ambiguous or the website presents a warning, the bot stops rather than guessing. An apparent click is not proof that an order was assigned.

**Processing orders** are not taken: sound → STOP → View once → scroll the matching processing details. The final acknowledgment is never attempted on processing cards.

## Installation

Sign in at [Prowelljobs admin](https://prowelljobs.com/admin), select **Download Good-Writers Assistant ZIP**, extract, and use Chrome `chrome://extensions` → Developer mode → Load unpacked. Disable older Good-Writers watcher extensions to avoid duplicate controllers. This standalone package has Good-Writers host permissions only.

Automated tests simulate order pages and the handoff, but cannot guarantee live-site compatibility or actual assignment.
