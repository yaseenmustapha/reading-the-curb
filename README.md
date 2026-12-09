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
npm test         # rule engine and trip tests
npm run build    # static files in dist/
```

Deploying: `.github/workflows/pages.yml` builds and publishes `dist/` to GitHub Pages on
every push to `main`. In the repository, set Settings > Pages > Source to "GitHub Actions".
The build uses a relative base path, so it works under any repository name.

## Using it

The prototype is always interactive. Nothing plays by itself: the trip moves forward only
when you tap the phone (Start, "No space here", "I've parked here", and so on), and you can
leave the prepared path at any point, for example by picking a different street.

The bar along the bottom sits outside the phone and is not part of the design. It shows
which stage of the trip you are in and offers shortcuts for presenting and re-takes.

| Control | Key | What it does |
|---|---|---|
| Start over | 0 | Back to the start of the trip |
| Stage buttons 1 to 8 | Left / Right arrow | The highlighted one is where you are. Selecting one jumps the prepared trip to that stage |
| Time slider | | Changes the clock and re-evaluates every street |
| Skip ahead | F | After parking: runs the clock forward to 30 minutes before the leave-by time |
| Camera | 1, 2, 3 | Overview, behind the car, driver's view (dashboard phone in frame) |

URL parameters, for repeatable screenshots and re-takes:

| Parameter | Example | Meaning |
|---|---|---|
| `step` | `?step=5` | Open the prepared trip at a stage (1 to 8) |
| `cam` | `?cam=driver` | `overview`, `behind` or `driver` |

Below 1100 px wide, only the phone and the bar are shown.

## The stages

The stage is worked out from what the driver has done, so it stays right off the prepared
path too (parking on a different street shows that street's name). On the prepared path:

| Stage | Clock | Phone | How you get there | What it shows |
|---|---|---|---|---|
| 1 Plan route | 4:23 PM | Plan | Open the page | Destination, "Parked for", streets colored for the arrival time |
| 2 Rule details | 4:23 PM | Rule details, Oak St | Tap "Rule details" | The answer first, the full rule one tap further |
| 3 Drive | 4:23 to 4:37 PM | Driving | Tap "Start" | Less on screen while driving (the drive is fast-forwarded) |
| 4 Oak St: full | 4:37 PM | At Oak St | Arrive | Legal but full. "No space here" re-routes |
| 5 Elm St: short stay | 4:40 PM | Passing Elm St | Tap "No space here" | Legal now, not for the whole visit |
| 6 Main St: park | 4:43 PM | At Main St | Tap "Keep going to Main St" | "I've parked here". Nothing is detected automatically |
| 7 Parked | 4:43 to 4:46 PM | Parked, then walking | Tap "I've parked here", then the walk button | The car location is saved and the time left follows the driver |
| 8 Ending soon | 6:13 PM | Warning | "Skip ahead" in the bar | The warning with 30 minutes left |

## Where each requirement is

| ID | Requirement | Where to point |
|---|---|---|
| R1 | Colored streets, arrival-time label, route, walking handoff | Stage 1 (map, "Arrive 4:37 PM"), stage 3 (route), stage 7 (walking) |
| R2 | Less per screen, details only on selection | Stage 3 (banner, route, one chip). Rule details are never on the map |
| R3 | Status, "Leave by", time left | Any street summary: stages 1, 4, 5, 6 |
| R4 | Plain explanation, side and stretch, how to pay | Stage 2, and "Rule details" at stage 6 for pay by phone, "Copy zone", "Open parking app" |
| R5 | The driver confirms parking | Stage 6: "I've parked here". Arriving alone starts nothing (covered by a test) |
| R6 | Time left stays on screen, warning at 30 minutes | Stage 7 (pill while walking and at the destination), stage 8 (warning with symbol and words) |
| R7 | Every color has a word or symbol | Map symbols (P, clock, barred P), line patterns, status chips with words |
| R8 | "Rules updated" and source | Top of Rule details: "Rules updated today, 6:00 AM. Source: city sign records (sample data)." |
| A1 | Planned parking time | Stage 1: "Parked for" re-colors the streets and re-picks the street |
| A2 | Short stay (yellow) | Elm St, south side, stages 1 and 5 |
| A3 | "No space here" | Stage 4 |

Comprehension tasks from the evaluation plan:

1. **When does the driver have to leave?** "Leave by" is the largest text on every summary, with the time left under it (stages 4 to 8).
2. **Which side and stretch, and how to pay?** Rule details: the block diagram, "West side, from 4th Ave to Elm St", and "Pay by phone, zone 104832" (stage 6 or 7, tap "Rule details").
3. **Is the car's location saved at the handoff?** "Parked on Main St, west side. Car location saved." and the "Your car" pin on the map (stage 7).

## How the code is laid out

```
src/
  data/scenario.ts      streets, curbs, rules, occupancy, trip (the single source of truth)
  rules/engine.ts       statusAt, leaveBy, coversVisit, streetState (pure, tested)
  rules/describe.ts     plain-language wording and posted-sign text, from the same rules
  sim/                  geometry and routing on the street grid
  store/sim.ts          the one store: clock, car, selection, parking session
  director/             stage of the trip, presenter shortcuts, caption line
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
- **There is no scripted playback.** The brief's director controls included play and pause
  for a story and a separate "free explore" mode. The prototype is now always interactive:
  the trip moves only when the driver taps the phone. The bar shows the stage the driver is
  in, worked out from what they have done, and its stage buttons jump the prepared trip to
  that point. "Skip ahead" replaces the story's jump to 6:13 PM. So the brief's check that
  "the story plays start to finish" is now "the prepared path can be tapped through start to
  finish", which a test covers.
- **There is no recording toggle.** The brief asked for one that hides the bar while
  recording. It was removed along with the playback: the bar is always visible, so crop it
  out when recording if it should not appear.
- **Extras beyond the brief**: "Walk to my car" leads to a walk back and "End trip"; a
  "Time is up" state once the leave-by time passes; street-name signs and parking meters in
  the scene.
- **Signs**: meter payment is not printed on the sign plates (the meters stand at the curb),
  and pay by phone gets its own plate with the zone.
- **Oak St and Main St (west side) carry more posted rules than the brief's table**, to show
  how much the app boils down. Oak St adds street cleaning (Tuesday and Friday, 8 to 10 AM)
  and a farmers market closure (Saturday, 6 AM to 2 PM). Main St, west side adds street
  cleaning (Monday and Thursday, 11:30 AM to 1 PM) and commercial vehicles only (weekdays,
  6 to 9 AM). None of them applies during the prepared trip, so every time on the prepared path and
  every case in the brief's test table is unchanged.
- **Overview camera markers**: a pin above the car or the driver on foot, a ring on the ground
  under them, and a smaller pin over the parked car once the driver is walking.
- **Dashboard phone**: it is the live app (real HTML placed in the scene) in the driver's
  view. From the other cameras it is too small to read and is drawn as a blank screen.
- Nothing in sections 4 or 5 of the brief was cut.
