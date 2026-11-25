# Landing page research

Reference research for the MyPrepstock marketing site (`site/`), done on Mobbin
(website sections) on 24 Nov 2026. Each link opens the section on Mobbin. Only
structure and interaction ideas were borrowed; no assets, copy or code.

| # | Reference | What it does well | What we borrowed |
|---|-----------|-------------------|------------------|
| 1 | [Superpower, hero](https://mobbin.com/sites/sections/a66c7229-39c5-4f24-b34c-c09db551575d) | One calm headline, a single phone centred on a soft ground, nothing else competing. | The restraint: one sentence, one device, one soft glow. Health-brand calm rather than product-launch noise. |
| 2 | [Jeton, hero](https://mobbin.com/sites/sections/091299d9-899c-4a1b-9759-4892aadd2a99) | A phone set inside a 3D scene, so the product feels like an object in a place. | The hero pairing of a 3D scene with a real UI phone. Ours is a quiet shelf instead of abstract shapes, and it is interactive. |
| 3 | [Headspace, hero](https://mobbin.com/sites/sections/5b44d3ff-891d-4add-9f5f-53b903bb1800) | Friendly, rounded geometric shapes around the device; warm without being childish. | The soft, rounded, toy-like modelling of the shelf items and the warm secondary colours. |
| 4 | [Revolut, "How does it work?"](https://mobbin.com/sites/sections/92d79ba4-e15d-42f7-a937-7ec940d6a696) | A device that stays put while the story around it changes. | The pinned phone in "How it works": the text scrolls, the screen swaps (scan, expiry, quantity). |
| 5 | [Runway, numbered onboarding steps](https://mobbin.com/sites/sections/bcbe23c6-95ea-467d-abc5-d913d2bc3667) | Three numbered steps with one short promise each. | Numbered step chips and the one-line note under each step. |
| 6 | [Coda, single large statistic](https://mobbin.com/sites/sections/1b8a5274-5924-4198-a962-4482aeebc06f) | One enormous number alone on a quiet field. | The readiness section: "Covered for 5 days" as a huge serif numeral that counts up with scroll. Ours is a product output, not a vanity metric. |
| 7 | [mymind, privacy promises](https://mobbin.com/sites/sections/e6583aed-2cb5-4cc3-82c2-ce637e125675) | Privacy stated as a plain list of "no"s in a human voice. | The tone of the privacy section and the plain-language privacy page. |
| 8 | [Grain, "Designed for your privacy"](https://mobbin.com/sites/sections/68dc4f4e-2d13-4a81-9060-f9195553706f) | Privacy shown with a small piece of real UI (switches), not a padlock illustration. | The "What leaves your device" ledger with a working product-lookup switch. |
| 9 | [Craft, "Do it offline"](https://mobbin.com/sites/sections/8c9bd91c-6ec1-48cd-aeaa-d6a482c41e28) | Offline presented as a headline feature card. | "Works offline" as the first of the three privacy cards. |
| 10 | [Railway, open-source feature list](https://mobbin.com/sites/sections/ed1a00a0-f20f-4ca2-bd33-c444c7b858be) | A dark band with a hairline list of short, factual points. | The open-source band: hairline list on deep pine, next to the platform cards. |

## Second pass: the prepper audience (24 Nov 2026)

The owner redirected the page at people who already store supplies seriously. These
references, also from Mobbin, shaped the more utilitarian, gear-led look.

| # | Reference | What it does well | What we borrowed |
|---|-----------|-------------------|------------------|
| 11 | [Shopify Supply, catalogue](https://mobbin.com/sites/sections/624560b8-c82d-4320-8715-e1488be22fd9) | Gear laid out as objects you can pick, with a small monospace filter panel. | Gear as the hero subject, and the monospace record card that shows how each item is tracked (qty, place, date, counts as). |
| 12 | [Fauna Robotics, technical specifications](https://mobbin.com/sites/sections/30698000-885e-4983-af51-e8a1fa72a043) | A 3D object beside a hairline spec table. | The pairing of a 3D rack with a ledger-style record, and hairline tables instead of soft cards. |
| 13 | [Daylight, product specs](https://mobbin.com/sites/sections/5d57fbff-5355-4f3d-91b4-eff403615a2d) | Plain spec lists with dotted rules; calm but technical. | The dashed-rule "back of the shelf" ledger and the "what leaves your device" list. |
| 14 | [Shupatto, line-up cards](https://mobbin.com/sites/sections/bfb22eca-a772-4cdf-bdaa-dfe0bdee0f56) | Catalogue cards with small capital labels and one clean product shot each. | Small uppercase labels on cards and platform rows; studio-clean objects on a quiet ground. |
| 15 | [Oura Ring, tech specifications](https://mobbin.com/sites/sections/9db806a4-abfc-4190-acc1-bc23cea12a01) | Short factual spec groups under uppercase headings. | Numbered, monospace section labels (01 / THE PROBLEM) in the manner of a field manual. |
| 16 | [Rains, travel bags](https://mobbin.com/sites/sections/06ace72d-6feb-4f02-be09-5fd9ca6bb689) | Rugged gear presented with restraint: muted palette, no drama. | The tone for gear: capable and tidy, never tactical. |

## What we deliberately did not borrow

- App Store / Google Play badges (Jeton, Partiful, Aave): the app is not released, so the page says "Coming soon to the App Store and Zapstore" and links to GitHub.
- Press logos, ratings, user counts and testimonials (Monarch, Headspace, Craft): we have none, and will not invent any.
- Urgent or fear-based framing. The references that fit best were health, finance and gear brands that sell calm competence.
- Tactical or military styling, weapons, disaster imagery, political or conspiracy cues.

## Design direction that came out of it

"Quiet Ledger, field edition": the app's pine accent (#0F5C4D light, #6FCDB5 dark), cool
neutral ground and status ladder, plus two marketing extensions: a serif display
face (Fraunces) for headlines, and the ladder's warm cream and amber as secondary
surfaces. After the second pass: monospace labels (the system monospace stack, so no extra
font), numbered sections, tighter radii, hairline rules and a steel storage rack of
everyday gear as the hero. App screens on the page are HTML ports of the approved canvas files in
`docs/design/canvas/`, using the same tokens.

## Third pass: the go-bag version (25 Nov 2026)

Branch `site/landing-backpack` is an alternative hero for the owner to compare with the
storage rack: one backpack the visitor can turn, open and unpack. No new Mobbin
research was done for it and no reference site was copied. It draws on two things:

- **How real packs are built.** A top-loading rucksack: a lid (the "brain") with its own
  zipped pocket, held down by two side-release buckles over a drawcord throat; a zipped
  front pocket laced with shock cord; a flap pocket on each side; padded shoulder straps
  with ladder-lock adjusters, a sternum strap and compression straps; ripstop fabric with
  a darker reinforced base. Each pocket opens the way it would in the hand, so there are
  four different mechanisms rather than one generic "open" animation.
- **Product viewers.** The familiar pattern of an object you drag to turn, with inertia,
  a little zoom and a view that eases round to whatever you opened. We kept that and
  dropped the usual costs: plain wheel scrolling is never captured (zoom is pinch, or
  ctrl+wheel, or the buttons), vertical touch movement always scrolls the page, and
  every pocket and item is also an ordinary button.

Decisions that follow from the project's rules:

- The bag is a household go-bag, not tactical kit: pine green, amber cord, no camouflage,
  no MOLLE, nothing weapon-shaped.
- The record shown for each item uses the same four fields as before (quantity, place,
  date, what it counts as). Several items are honestly "not counted": a water filter
  stores no water, and documents add no days.
- Logging everything in the bag does not change "Covered for 5 days": the bag adds 1 L of
  water and 8,000 kcal to the approved sample (52.5 L, 32,480 kcal), so food reaches its
  target and water stays the limit. That is what the app would show, so the page shows it.
- The rule against decorative labels still holds: the stage has a row of view buttons, a
  short hint that fades, and the record tag. No badges, no numbered labels.
