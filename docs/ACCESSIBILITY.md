# WAX Block accessibility audit

27 December 2026 · Web 1.7.0 · Base commit `337683f` with the local navigation and footer changes

## Follow-up on 28 December 2026

All nine findings below have local fixes. The original findings and route matrix are retained as the baseline. The same 52 states were sampled again in both Chromium profiles. Each rendered one main heading and a nonempty page title. The follow-up found no heading-order, contrast, inline-link, target-size or label/name flags and no document overflow at 320 CSS pixels.

| Finding | Change and verification |
| --- | --- |
| 1. Orientation | Promoted primary headings, corrected filter and voting heading levels and named the desktop wallet navigation. The browser tests check account, transfer and staking headings. |
| 2. Titles | Added route-specific titles and rendered the multisig identifier, proposer and page name as one title string. The browser test checks the proposal title after navigation and reload. |
| 3. Contrast | Set explicit multisig text colors and darkened the purple and destructive control backgrounds. The automated checks cover staking and multisig. |
| 4. Wallet recovery | Remember the initiating control before the form is disabled. On explicit dismissal, restore focus to it or fall back to main if unavailable. A simulated rejection returns keyboard focus to the transfer button. |
| 5. Stake controls | Each percentage includes the resource in its accessible name. Tests locate all eight buttons by name. |
| 6. Label matching | Copy controls display their complete action. Sort direction, MAX and compact amounts retain the displayed name, with extra information in the accessible description. |
| 7. Inline links | Creator, activity and authorization links remain underlined without hover. |
| 8. Token targets | Symbol and contract links each have a minimum 28 by 28 CSS pixel target. The browser test checks a populated balance. |
| 9. Live updates | Pause freezes displayed network activity while the socket continues receiving data. Resume shows the latest snapshot. Focused block links stay stable, and price and account polling pause. A socket test exercises focus, two updates while paused and resumption. |

**Table and scrolling follow-up.** Wallet now names the Actions column. Tokens keeps column names available when mobile sort buttons are hidden. Horizontally overflowing tables have named, keyboard-focusable containers that leave the tab order when the table fits. Rechecking Wallet, Tokens and all seven previously flagged scrolling states in both Chromium profiles found no empty-header or scrollable-region violations. The transaction test also verifies Tab, Right Arrow and resizing. Cross-browser and live screen reader testing remain outstanding.

## Scope and evidence

The review used [WCAG 2.2 Level A and AA](https://www.w3.org/TR/WCAG22/) as the target. It combines axe-core 4.14.1, Playwright keyboard interactions, Chromium accessibility snapshots and source inspection. It is not a conformance certification. The original user did not specify a task, device or screen reader, so these findings cannot establish what caused their difficulty.

- The main survey covered 52 distinct route and tab states in each of two Chromium profiles (1280 × 720 and emulated Pixel 7 at 412 × 839). Each was also resized to 320 × 640 for a document overflow check. No page-level horizontal overflow was measured. That check does not establish that all content reflows or stays visible.
- The survey used English, mainnet configuration, synthetic chain data, a test wallet and local builds. Initial fixtures that caused render exceptions were corrected and the full matrix rerun. The final scan used short post-render samples. Some asynchronous content was still loading, including transfer balances. A separate interaction pass waited for search results, login, validation and rejection.
- The API health and rich list requests, historical action usage, NFT valuations and token holder endpoints had no successful fixture in the survey. Their fallback states count in the matrix. The key lookup used the no-result state. No live wallet was connected and no transaction was broadcast.
- The matrix includes best-practice rules as well as WCAG rules. A flag is a review prompt. Repeated flags from a shared component are counted once per sampled state. Some contrast calculations remained indeterminate, including on every desktop page. No clean scan constitutes a pass for all criteria.
- No NVDA, JAWS, VoiceOver or TalkBack session was performed. Real speech output, touch exploration, third-party signing dialogs, other languages, alternative networks, forced colors, text spacing and 200–400% browser zoom remain unverified.

## Original findings and acceptance checks

### High priority

**1. Page orientation is inconsistent.** Both profiles lacked an exposed level-one heading on 38 of 52 states, including every sampled wallet route and account tab. Account history goes from Recent Activity at level two to Category Action Filter at level four on desktop. The desktop wallet sidebar is a list without a named navigation landmark. The mobile drawer already has one. A missing H1 alone is a usability finding, not an automatic WCAG failure.

- Start in `views/account/account.tsx`, `views/account/components/transactions.tsx` and `views/wallet/wallet.tsx` under `apps/web/src`. Use the account name or current wallet task as the primary heading. Preserve the visual size. Group filters beneath their parent and give desktop wallet navigation the same name as mobile.
- Verify that heading navigation reaches the current task, the landmark list identifies wallet tools, and the selected link is announced. Check both direct loads and client-side routes. Relevant criteria include 1.3.1 and 2.4.6.

**2. Browser titles lose page identity (2.4.2).** Both successful and missing multisig proposal detail views had an empty document title. Tokens, WAX token detail, Name Bids, network settings and the key no-result view all used the same generic “WAX Block Explorer and Wallet” title. Logged-out Wallet also used it. This matters when moving between tabs or reviewing history.

- Check `views/msig/msig.tsx` and the route title owners. Render one localized title string containing the task and identifier. Test loading, success, missing data, direct links, and back/forward navigation. Assert the actual browser title after rendering.

**3. Wallet messages and controls lack contrast (1.4.3).** In Wallet → MSIG, “No Actions Found” and “Request Approvals” rendered black on `#0c0c2d` at approximately 1.1:1. Small white text on the purple `#7d70f6` controls measured 3.8:1. The red removal control measured 3.99:1. Contrast flags affected 12 desktop and 11 mobile states. The separate logged-out Login button also failed.

- Start with `views/wallet/msig/components/actions.tsx`, the approval fields and shared button styles in `apps/web/public/common/css/style.css`. Set an explicit readable text color and adjust control backgrounds. Verify at least 4.5:1 for normal text on enabled controls, including hover and focus. Inspect the computed foreground and background again after changing shared styles.

**4. Dismissing a wallet error loses focus (2.4.3 review).** On both profiles, log in with the fixture, transfer 1.25 WAX to bob, let the test wallet decline, then activate Dismiss wallet message with Enter. Focus moves from the dismiss button to the document body. The previous form context is no longer focused. This does not by itself prove where each browser will send the next Tab.

- In `app/components/wallet-transaction-alert.tsx`, restore focus to the initiating control when the user dismisses the message, with a stable fallback if it is unavailable. Avoid moving focus on passive status updates. Verify that retrying does not require finding the form again.

### Medium priority

**5. Similar controls are hard to distinguish.** Under Stake, the same four percentage names appear twice, once for CPU and once for NET. The controls are siblings of the labeled inputs without a named group. In a list of buttons, “25%” does not identify which resource will change. Add resource-specific accessible names that start with the visible percentage or use clearly labeled groups. Verify both sets in `views/wallet/resources/stake/stake.tsx` (1.3.1, 2.4.6).

**6. Visible and accessible names diverge.** In contract tables, “Ascending” is exposed as “Reverse order” with pressed state. On block and transaction details “Copy ID” becomes “Copy block ID” or “Copy transaction ID”. Keep the displayed words together in the accessible name, then add context. Verify voice activation by the visible label and the announced sort direction. See `views/account/components/contract-tables.tsx`, `app/components/blockchain/detail-summary.tsx` and [2.5.3 Label in Name](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html). The automated rule is a best-practice heuristic. Review numeric precision, MAX versus maximum and the mobile Wallet tools label individually before changing them.

**7. Inline account links rely on color (1.4.1).** The creator link on account pages differed from surrounding text by only 1.03:1, and the authorization link on transaction detail by 1.14:1. History also flagged sender and receiver names. Add a persistent underline or equivalent visible cue. Verify without hover and in grayscale.

**8. Token and contract targets are crowded (2.5.8).** On Account → Tokens and Wallet overview the stacked WAX and eosio.token links are separate destinations. The symbol link measured about 72 × 14 CSS pixels with only 12 pixels of safe spacing. Give both links sufficient height or spacing in `views/account/components/tokens.tsx`. Check each target against the 24 CSS pixel minimum or its spacing exception at phone and desktop sizes.

**9. The home feed changes underneath the user.** Latest Activity automatically replaces the head block number and link destination. Unlike Live Transactions and Network analytics, the homepage has no pause control. Check the [2.2.2 auto-update requirement and essential exception](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html). Offer a pause or snapshot mode and preserve the focused link destination until the user resumes. Avoid announcing every block. Test across two fixture heartbeats with focus on the block link.

## Checks that need human confirmation

- **Search.** With an option highlighted, desktop axe flagged focusable content beneath `aria-hidden` including the skip links, navigation and footer. Tab closed the suggestions and moved to visible Settings with no hidden ancestor. This did not demonstrate a trap. Check browse mode, Escape and Shift+Tab with NVDA before modifying Base UI.
- **Scrollable tables.** Seven mobile states flagged scrollable containers. With keyboard input Chromium did focus the live transactions scroller and ArrowRight moved it 40 pixels. Test each region in Firefox and Safari with and without rows. Add named focusable scroll regions where keyboard access fails.
- **Table headers.** Axe reported empty headers in Wallet and mobile Tokens. Chromium exposed “Actions”, “Rank”, “Market cap” and the other column names. Check table navigation with real speech before changing these headers.
- **Sticky controls and dialogs.** Verify focus visibility under the fixed header, long translated labels, text scaling and forced colors. Repeat the task with reduced motion enabled. On a physical phone, use swipe navigation through all drawer sections, filters and wallet dialogs.

## What worked

- Both skip links moved focus without changing the active hash tab. More and the mobile drawer opened from the keyboard and Escape returned focus. Guilds moved focus to its heading. The footer directory stayed available without opening a menu.
- Typing “ali”, then ArrowDown and Enter, reached alice and focused main. Escape from the mobile account filters restored the trigger. The mobile wallet tools dialog exposed its close button.
- The price chart accepted ArrowRight and exposed a status with a timestamp and price. This establishes the accessibility-tree output for the tested price point only.
- Excess transfer precision focused Quantity with its error description. Signing and a simulated rejection appeared in status and alert regions. The error dismissal issue above occurs after that feedback.

## Regression coverage and follow-up

Run `npm run test:browser` for both profiles or `npx playwright test browser/accessibility.spec.ts` for the accessibility checks. The tests run axe with WCAG A/AA rules plus `empty-table-header` and `scrollable-region-focusable` on the homepage, open navigation, account history, account tokens, staking, wallet multisig, Tokens and Wallet. They also check Escape, focus restoration and keyboard scrolling. The broader matrix below records a one-time diagnostic run using additional temporary fixtures and best-practice checks.

For each fix, add one focused assertion at its stable boundary. Prioritize actual document titles, heading levels, keyboard error recovery, and accessible names. Repeat the tasks with NVDA and Firefox or Chrome, then iOS VoiceOver and Android TalkBack. Record the exact spoken label, where focus lands, and whether the user can finish without sighted help. Ask the original reporters which task changed, their device, browser and screen reader, and the last step they could complete.

## Original route evidence

Each row represents one sampled state. D and M stand for desktop and mobile. A dash means no flag in the listed categories. H means missing H1, O heading order, T empty document title, C contrast, L links in text, N label/name mismatch, S scrollable region, B empty table header and P pointer target size. Generic titles and manual findings are described above. Identifiers in the table are fixtures.

| Route or tab | D | M |
| --- | --- | --- |
| `/` | - | - |
| `/#proxies` | - | S |
| `/#namebids` | - | - |
| `/#richlist` | - | - |
| `/transactions` | - | S |
| `/analytics` | - | - |
| `/api-health` | - | - |
| `/block/12345` | N | N |
| `/transaction/:id` | L N | L N |
| `/key` | H | H |
| `/account/alice` | H L O | H L |
| `/account/alice#analytics` | H L N | H L N |
| `/account/alice#nft-assets` | H L | H L |
| `/account/alice#tokens` | H L P | H L P |
| `/account/alice#votes` | C H L | C H L |
| `/account/alice#keys` | H L | H L |
| `/account/alice#staked-from` | H L | H L S |
| `/account/alice#contract-tables` | H L N | H L N |
| `/account/alice#contract-actions` | H L | H L |
| `/account/alice#contract-abi` | H L | H L |
| `/nft/atomicassets/12345` | - | - |
| `/portfolio` | - | - |
| `/msig` | - | - |
| `/msig/examplea.wam/wwwwwwwwwwww` | T | T |
| `/tokens` | H | B H |
| `/tokens/WAX-wax-eosio.token` | H | H |
| `/resources` | - | - |
| `/chain` | H | H |
| `/protocol-features` | H | H S |
| `/namebids` | C H | C H S |
| `/settings/network` | H | H |
| `/wallet` | B C H P | B H N P |
| `/wallet/transfer` | H N | H N |
| `/wallet/resources/stake` | C H | C H N |
| `/wallet/resources/unstake` | H | H N |
| `/wallet/resources/refund` | H | H N |
| `/wallet/vote/producers` | C H | C H N S |
| `/wallet/vote/proxies` | C H | C H N S |
| `/wallet/ram/buy` | H | H N |
| `/wallet/ram/sell` | H | H N |
| `/wallet/permissions/basic` | H | H N |
| `/wallet/permissions/advanced` | C H | C H N |
| `/wallet/permissions/link-auth` | C H | C H N |
| `/wallet/msig` | C H | C H N |
| `/wallet/bidnames` | H | H N |
| `/wallet/gbm-rewards` | H | H N |
| `/wallet/utilities/keys` | C H | C H N |
| `/wallet/utilities/cancel-deferred` | H | H N |
| `/wallet/utilities/format-keys` | C H | C H N |
| `/wallet/utilities/upload-contract` | C H | C H N |
| `/wallet/create-account/advanced` | H | H N |
| `/wallet/powerup` | H | H N |
