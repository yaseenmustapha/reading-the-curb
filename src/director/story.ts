// Where the driver is in the trip. Nothing here drives the phone: the stage is
// worked out from what the driver has done, so it stays right when they go off
// the prepared path.

import { curbById } from '../data/scenario';
import { stopFor } from '../sim/route';
import { evalCurb, parkedStatus, type Sim } from '../store/sim';

export interface Stage {
  /** 1 to 8. */
  n: number;
  title: string;
  /** The design point this stage shows. */
  caption: string;
}

/** The prepared trip, as the stage buttons jump to it. */
export const PREPARED: { title: string; lands: string }[] = [
  { title: 'Plan route', lands: 'Before the trip, at home' },
  { title: 'Rule details', lands: 'Rule details for Oak St' },
  { title: 'Drive', lands: 'Leaving for Oak St' },
  { title: 'Oak St: full', lands: 'At Oak St, where every space is taken' },
  { title: 'Elm St: short stay', lands: 'Passing Elm St, where parking ends at 5:00 PM' },
  { title: 'Main St: park', lands: 'At Main St, where there is space' },
  { title: 'Parked', lands: 'Parked on Main St' },
  { title: 'Ending soon', lands: 'At the coffee shop with 30 minutes left' },
];

const CAPTIONS = {
  plan: 'Setting the destination and how long you will be parked',
  details: 'The answer first, the full rule one tap further',
  drive: 'Less on screen while driving',
  full: 'Legal, but full. The app knows the rules, not the spaces',
  short: 'Legal now, but not for the whole visit',
  park: 'The driver confirms. Nothing is detected automatically',
  parked: 'The car location is saved and the time left stays on screen',
  walking: 'Time left follows you',
  arrived: 'Time left follows you. Use "Skip ahead" to see the warning',
  soon: 'A warning with 30 minutes left',
  over: 'The time is up',
};

/** What kind of stop a curb is: too short, full, or somewhere to park. */
function stopStage(s: Sim, curbId: string): Stage {
  const curb = curbById(curbId);
  if (evalCurb(s, curb).state === 'short-stay') {
    return { n: 5, title: `${curb.street}: short stay`, caption: CAPTIONS.short };
  }
  if (stopFor(curb).space === null) return { n: 4, title: `${curb.street}: full`, caption: CAPTIONS.full };
  return { n: 6, title: `${curb.street}: park`, caption: CAPTIONS.park };
}

export function stageOf(s: Sim): Stage {
  const parked = parkedStatus(s);
  if (parked && (parked.soon || parked.over)) {
    return { n: 8, title: parked.over ? 'Time is up' : 'Ending soon', caption: parked.over ? CAPTIONS.over : CAPTIONS.soon };
  }
  switch (s.phase) {
    case 'plan':
      return s.ui.details
        ? { n: 2, title: 'Rule details', caption: CAPTIONS.details }
        : { n: 1, title: 'Plan route', caption: CAPTIONS.plan };
    case 'driving':
    case 'finding': {
      // After "No space here", the drive onward still belongs to the street just left.
      const left = s.rejected[s.rejected.length - 1];
      return left ? stopStage(s, left) : { n: 3, title: 'Drive', caption: CAPTIONS.drive };
    }
    case 'arriving':
    case 'passing':
      return stopStage(s, s.target ?? s.selected);
    case 'parked':
      return { n: 7, title: 'Parked', caption: CAPTIONS.parked };
    case 'atDestination':
      return { n: 7, title: 'Parked', caption: parked?.leaveBy == null ? CAPTIONS.walking : CAPTIONS.arrived };
    default:
      return { n: 7, title: 'Parked', caption: CAPTIONS.walking };
  }
}
