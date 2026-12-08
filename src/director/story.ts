// The scripted trip. Each step lists what happens on entering it and what plays
// out during it. The same beats run with timing when the story plays, and
// instantly when the presenter jumps to a step, so both end in the same state.

export interface StoryActions {
  changePlanned(delta: number): void;
  openDetails(): void;
  closeDetails(): void;
  start(): void;
  noSpace(): void;
  keepGoing(): void;
  confirmParked(): void;
  startWalk(): void;
  skipToWarning(): void;
}

export type Beat =
  | { do: (a: StoryActions) => void }
  /** Hold for a number of real seconds. */
  | { wait: number }
  /** Hold until the car, the walker and the clock have stopped moving. */
  | { idle: true };

export interface StoryStep {
  title: string;
  caption: string;
  /** Leave whatever the entry beats started still running when jumping here. */
  enterMoving?: boolean;
  enter: Beat[];
  play: Beat[];
}

export const STEPS: StoryStep[] = [
  {
    title: 'Plan',
    caption: 'Setting the destination and how long you will be parked',
    enter: [],
    play: [
      { wait: 3.5 },
      { do: (a) => a.changePlanned(1) },
      { wait: 0.8 },
      { do: (a) => a.changePlanned(1) },
      { wait: 0.8 },
      { do: (a) => a.changePlanned(1) },
      { wait: 2.6 },
      { do: (a) => a.changePlanned(-1) },
      { wait: 0.6 },
      { do: (a) => a.changePlanned(-1) },
      { wait: 0.6 },
      { do: (a) => a.changePlanned(-1) },
      { wait: 2.5 },
    ],
  },
  {
    title: 'Rule details',
    caption: 'The answer first, the full rule one tap further',
    enter: [{ do: (a) => a.openDetails() }],
    play: [{ wait: 7 }],
  },
  {
    title: 'Drive',
    caption: 'Less on screen while driving',
    enterMoving: true,
    enter: [{ do: (a) => a.closeDetails() }, { do: (a) => a.start() }],
    play: [{ idle: true }, { wait: 0.6 }],
  },
  {
    title: 'Oak St: full',
    caption: 'Legal, but full. The app knows the rules, not the spaces',
    enter: [],
    play: [{ wait: 5 }, { do: (a) => a.noSpace() }, { idle: true }, { wait: 0.4 }],
  },
  {
    title: 'Elm St: short stay',
    caption: 'Legal now, but not for the whole visit',
    enter: [],
    play: [{ wait: 6 }, { do: (a) => a.keepGoing() }, { idle: true }, { wait: 0.4 }],
  },
  {
    title: 'Main St: park',
    caption: 'The driver confirms. Nothing is detected automatically',
    enter: [],
    play: [{ wait: 4.5 }, { do: (a) => a.confirmParked() }, { idle: true }, { wait: 0.6 }],
  },
  {
    title: 'Walk',
    caption: 'Time left follows you',
    enter: [],
    play: [{ wait: 5 }, { do: (a) => a.startWalk() }, { idle: true }, { wait: 3.5 }],
  },
  {
    title: 'Ending soon',
    caption: 'A warning with 30 minutes left',
    enter: [{ do: (a) => a.skipToWarning() }],
    play: [{ idle: true }, { wait: 6 }],
  },
];
