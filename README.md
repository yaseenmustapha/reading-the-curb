# Reading the Curb: final prototype

A web prototype of a maps app that helps a driver find and understand legal street
parking for a whole visit. Built for a CS6750 (Human-Computer Interaction) team project.

It has two halves that share one simulation state:

- **The phone app** (the graded prototype): a navigation app with parking rules built in.
- **A 3D scene** that plays out a scripted trip, so a viewer can watch the app respond to
  what happens at the curb. The same live app is also mounted on the car's dashboard.

Everything is made up and fixed in advance. There is no backend, no map service, no
geolocation, no analytics and no network request after the page loads.
This is a class concept prototype and is not affiliated with any maps product.

## Run it

```bash
npm install
npm run dev      # local development
npm test         # rule engine and story tests
npm run build    # static files in dist/
```

Deploying: `.github/workflows/pages.yml` builds and publishes `dist/` to GitHub Pages on
every push to `main`. In the repository, set Settings > Pages > Source to "GitHub Actions".
The build uses a relative base path, so it works under any repository name.

## Presenting and recording

The director bar along the bottom sits outside the phone and is not part of the design.

| Control | Key | What it does |
|---|---|---|
| Play / pause | Space | Plays the scripted story from the current step |
| Next / previous step | Right / Left arrow | Jumps to the start of a step |
| Restart | 0 | Back to step 1 |
| Step buttons 1 to 8 | | Jump to any step |
| Time slider | | Changes the clock and re-evaluates every street |
| Camera | 1, 2, 3 | Overview, behind the car, driver's view (dashboard phone in frame) |
| Free explore | E | Story off. Every tap in the phone works on its own |
| Recording view | R (Esc to leave) | Hides the director bar, keeps the caption line |

Tapping a driver action in the phone (Start, "No space here", and so on) switches to free
explore. Press Play or a step button to go back to the story.

URL parameters, for repeatable screenshots and re-takes:

| Parameter | Example | Meaning |
|---|---|---|
| `step` | `?step=5` | Open a story step (1 to 8) |
| `cam` | `?cam=driver` | `overview`, `behind` or `driver` |
| `rec` | `?rec=1` | Start in recording view |
| `explore` | `?explore=1` | Start in free explore |
| `play` | `?play=1` | Start playing |

Below 1100 px wide, only the phone and the director bar are shown.

## The story

| Step | Clock | Phone | What it shows |
|---|---|---|---|
| 1 | 4:23 PM | Plan | Destination, "Parked for", streets colored for the arrival time |
| 2 | 4:23 PM | Rule details, Oak St | The answer first, the full rule one tap further |
| 3 | 4:23 to 4:37 PM | Driving | Less on screen while driving (the drive is fast-forwarded) |
| 4 | 4:37 PM | At Oak St | Legal but full. "No space here" re-routes |
| 5 | 4:40 PM | Passing Elm St | Short stay: legal now, not for the whole visit |
| 6 | 4:43 PM | At Main St | "I've parked here". Nothing is detected automatically |
| 7 | 4:43 to 4:46 PM | Parked, then walking | The time left follows the driver |
| 8 | 6:13 PM | Ending soon | The warning with 30 minutes left |

## Where each requirement is

| ID | Requirement | Where to point |
|---|---|---|
| R1 | Colored streets, arrival-time label, route, walking handoff | Step 1 (map, "Arrive 4:37 PM"), step 3 (route), step 7 (walking) |
| R2 | Less per screen, details only on selection | Step 3 (banner, route, one chip). Rule details are never on the map |
| R3 | Status, "Leave by", time left | Any street summary: steps 1, 4, 5, 6 |
| R4 | Plain explanation, side and stretch, how to pay | Step 2, and "Rule details" at step 6 for pay by phone, "Copy zone", "Open parking app" |
| R5 | The driver confirms parking | Step 6: "I've parked here". Arriving alone starts nothing (covered by a test) |
| R6 | Time left stays on screen, warning at 30 minutes | Step 7 (pill while walking and at the destination), step 8 (warning with symbol and words) |
| R7 | Every color has a word or symbol | Map symbols (P, clock, barred P), line patterns, status chips with words |
| R8 | "Rules updated" and source | Top of Rule details: "Rules updated today, 6:00 AM. Source: city sign records (sample data)." |
| A1 | Planned parking time | Step 1: "Parked for" re-colors the streets and re-picks the street |
| A2 | Short stay (yellow) | Elm St, south side, steps 1 and 5 |
| A3 | "No space here" | Step 4 |

Comprehension tasks from the evaluation plan:

1. **When does the driver have to leave?** "Leave by" is the largest text on every summary, with the time left under it (steps 4 to 8).
2. **Which side and stretch, and how to pay?** Rule details: the block diagram, "West side, from 4th Ave to Elm St", and "Pay by phone, zone 104832" (step 6 or 7, tap "Rule details").
3. **Is the car's location saved at the handoff?** "Parked on Main St, west side. Car location saved." and the "Your car" pin on the map (step 7).

## How the code is laid out

```
src/
  data/scenario.ts      streets, curbs, rules, occupancy, trip (the single source of truth)
  rules/engine.ts       statusAt, leaveBy, coversVisit, streetState (pure, tested)
  rules/describe.ts     plain-language wording and posted-sign text, from the same rules
  sim/                  geometry and routing on the street grid
  store/sim.ts          the one store: clock, car, selection, parking session, story playback
  director/             story steps, director bar, caption line
  phone/                the phone app: map, summary, rule details, driving, parked, walking
  scene/                the 3D scene: world, signs, car, dashboard phone, cameras
```

The clock is simulated and deterministic. Frame time is measured only to pace animation.

## What differs from the build brief

For the paper, these are the places the build departs from or adds to the brief.

- **"Nearest street" is defined as the lowest drive time plus walk time**, with ties going to
  the shorter drive. That is why Oak St (14 + 4 min) is preselected and Elm St (13 + 2 min,
  short stay) is skipped with a note.
- **The arrival-time label sits with the legend** ("Arrive 4:37 PM" beside Park, Short stay,
  No parking), because the colors are for that time.
- **Streets also differ by line pattern** (solid, dashed, dotted), on top of the symbol and
  word that R7 asks for.
- **"Rules updated" is at the top of Rule details**, under the explanation, so it is visible
  without scrolling.
- **Rule details is the one screen after parking without the time-left pill**, to keep the
  page about the rule. In the last 30 minutes the warning still appears there. This narrows
  R6's "every screen after parking".
- **Rule details puts each section on its own card** (the answer, where it applies, how to
  pay, posted signs).
- **A street where parking is not allowed** shows the reason in place of "Leave by"
  ("No standing until 7:00 PM"), and its button becomes "Pick a street for me".
- **Sub-line wording**: "2 hr from arrival" when planning, "2 hr left" at the curb and after parking.
- **The grid is compact** (blocks of about 70 m) and the road from home is a short stand-in
  that is fast-forwarded. Drive and walk times are prepared values, not measured from the geometry.
- **Milestone 3's 2D top-down scene was skipped** in favor of going straight to the 3D scene.
- **Extras beyond the brief**: "Walk to my car" leads to a walk back and "End trip"; a
  "Time is up" state once the leave-by time passes; step 1 of the story demonstrates
  "Parked for" by itself; street-name signs and parking meters in the scene.
- **Signs**: meter payment is not printed on the sign plates (the meters stand at the curb),
  and pay by phone gets its own plate with the zone.
- **Oak St and Main St (west side) carry more posted rules than the brief's table**, to show
  how much the app boils down. Oak St adds street cleaning (Tuesday and Friday, 8 to 10 AM)
  and a farmers market closure (Saturday, 6 AM to 2 PM). Main St, west side adds street
  cleaning (Monday and Thursday, 11:30 AM to 1 PM) and commercial vehicles only (weekdays,
  6 to 9 AM). None of them applies during the scripted trip, so every time in the story and
  every case in the brief's test table is unchanged.
- **Overview camera markers**: a pin above the car or the driver on foot, a ring on the ground
  under them, and a smaller pin over the parked car once the driver is walking.
- **Dashboard phone**: it is the live app (real HTML placed in the scene) in the driver's
  view. From the other cameras it is too small to read and is drawn as a blank screen.
- Nothing in sections 4 or 5 of the brief was cut.
