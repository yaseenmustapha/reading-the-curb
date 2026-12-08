import { describe, expect, it } from 'vitest';
import { curbById, FRI, SAT, THU, TRIP, WED } from '../data/scenario';
import { at, evaluate, isEndingSoon, leaveBy, statusAt, streetState, timeLeft } from './engine';
import { explain, signPlates } from './describe';

const PLANNED = TRIP.plannedDefault; // 1 hr 30 min
const wed = (h: number, m = 0) => at(WED, h, m);

describe('rule engine, section 8 of the brief', () => {
  it('A at 4:37 PM: park, leave by 6:37 PM, decided by the 2-hour limit', () => {
    const e = evaluate(curbById('A'), wed(16, 37), PLANNED);
    expect(e.state).toBe('park');
    expect(e.leaveBy.time).toBe(wed(18, 37));
    expect(e.leaveBy.reason).toBe('limit');
  });

  it('B at 4:36 PM: short stay, leave by 5:00 PM, decided by no standing', () => {
    const e = evaluate(curbById('B'), wed(16, 36), PLANNED);
    expect(e.state).toBe('short-stay');
    expect(e.leaveBy.time).toBe(wed(17, 0));
    expect(e.leaveBy.rule?.kind).toBe('no-standing');
  });

  it('B at 4:40 PM: short stay, 20 min left, ending soon', () => {
    const e = evaluate(curbById('B'), wed(16, 40), PLANNED);
    expect(e.state).toBe('short-stay');
    expect(e.leaveBy.time).toBe(wed(17, 0));
    expect(timeLeft(e.leaveBy.time!, wed(16, 40))).toBe(20);
    expect(isEndingSoon(e.leaveBy.time, wed(16, 40))).toBe(true);
  });

  it('C at 4:38 PM: park, leave by 6:38 PM', () => {
    const e = evaluate(curbById('C'), wed(16, 38), PLANNED);
    expect(e.state).toBe('park');
    expect(e.leaveBy.time).toBe(wed(18, 38));
    expect(e.leaveBy.reason).toBe('limit');
  });

  it('C at 4:43 PM: park, leave by 6:43 PM', () => {
    const e = evaluate(curbById('C'), wed(16, 43), PLANNED);
    expect(e.state).toBe('park');
    expect(e.leaveBy.time).toBe(wed(18, 43));
  });

  it('D at 4:37 PM: no parking, no standing until 7:00 PM', () => {
    const e = evaluate(curbById('D'), wed(16, 37), PLANNED);
    expect(e.state).toBe('no-parking');
    expect(e.status.rule?.kind).toBe('no-standing');
    expect(e.status.until).toBe(wed(19, 0));
    expect(e.leaveBy.time).toBeNull();
  });

  it('E at 4:37 PM: no parking, commercial only until 6:00 PM', () => {
    const e = evaluate(curbById('E'), wed(16, 37), PLANNED);
    expect(e.state).toBe('no-parking');
    expect(e.status.rule?.kind).toBe('commercial');
    expect(e.status.until).toBe(wed(18, 0));
    expect(e.leaveBy.time).toBeNull();
  });

  it('F at 4:39 PM: park, leave by 7:39 PM, decided by the 3-hour limit', () => {
    const e = evaluate(curbById('F'), wed(16, 39), PLANNED);
    expect(e.state).toBe('park');
    expect(e.leaveBy.time).toBe(wed(19, 39));
    expect(e.leaveBy.reason).toBe('limit');
  });

  it('A at 6:45 PM: the limit stops at 7 PM and starts again at 9 AM, so leave by Thursday 11:00 AM', () => {
    const e = evaluate(curbById('A'), wed(18, 45), PLANNED);
    expect(e.state).toBe('park');
    expect(e.leaveBy.time).toBe(at(THU, 11, 0));
    expect(e.leaveBy.reason).toBe('limit');
  });

  it('D on Friday at 11:00 AM: short stay, ending soon, street cleaning starts at 11:30 AM', () => {
    const t = at(FRI, 11, 0);
    const e = evaluate(curbById('D'), t, PLANNED);
    expect(e.state).toBe('short-stay');
    expect(e.leaveBy.time).toBe(at(FRI, 11, 30));
    expect(e.leaveBy.rule?.kind).toBe('no-parking');
    expect(isEndingSoon(e.leaveBy.time, t)).toBe(true);
  });

  it('C at 4:43 PM with 2 hr 15 min planned: short stay, leave by 6:43 PM', () => {
    const e = evaluate(curbById('C'), wed(16, 43), 135);
    expect(e.state).toBe('short-stay');
    expect(e.leaveBy.time).toBe(wed(18, 43));
    expect(e.leaveBy.reason).toBe('limit');
  });
});

describe('rule engine, edges', () => {
  it('a limit that ends exactly when its hours end does not force a move', () => {
    // 2 hours from 5:00 PM is 7:00 PM, the moment the rule stops applying.
    expect(leaveBy(curbById('A'), wed(17, 0)).time).toBe(at(THU, 11, 0));
  });

  it('a visit that ends exactly at the leave-by time is covered', () => {
    expect(streetState(curbById('A'), wed(16, 37), 120)).toBe('park');
    expect(streetState(curbById('A'), wed(16, 37), 121)).toBe('short-stay');
  });

  it('nothing in the next 24 hours means no leave-by time', () => {
    const e = evaluate(curbById('E'), at(FRI, 18, 30), PLANNED);
    expect(e.state).toBe('park');
    expect(e.leaveBy.time).toBeNull();
  });

  it('parking opens again on D after the no-standing hours', () => {
    expect(statusAt(curbById('D'), wed(19, 0)).allowed).toBe(true);
    expect(statusAt(curbById('D'), wed(18, 59)).allowed).toBe(false);
  });

  it('ending soon starts at exactly 30 minutes', () => {
    expect(isEndingSoon(wed(18, 43), wed(18, 12))).toBe(false);
    expect(isEndingSoon(wed(18, 43), wed(18, 13))).toBe(true);
  });
});

describe('plain-language explanations', () => {
  it('matches the wording in the brief for curbs A and B', () => {
    expect(explain(curbById('A'), evaluate(curbById('A'), wed(16, 37), PLANNED))).toBe(
      'You can park here for up to 2 hours. The meter runs until 7 PM.',
    );
    expect(explain(curbById('B'), evaluate(curbById('B'), wed(16, 36), PLANNED))).toBe(
      'You can park here until 5:00 PM. After that it is a no-standing zone until 7 PM, so the car would be towed.',
    );
  });
});

describe('extra posted signs on Oak St and Main St', () => {
  it('do not change any answer in the scripted trip', () => {
    expect(evaluate(curbById('A'), wed(16, 37), PLANNED).leaveBy.time).toBe(wed(18, 37));
    expect(evaluate(curbById('C'), wed(16, 43), PLANNED).leaveBy.time).toBe(wed(18, 43));
  });

  it('Oak St has three signs and Main St, west side has four', () => {
    expect(signPlates(curbById('A')).map((p) => p.lines[0])).toEqual(['NO PARKING', '2 HOUR PARKING', 'NO PARKING']);
    expect(signPlates(curbById('C')).map((p) => p.lines[0])).toEqual([
      'NO PARKING', '2 HOUR PARKING', 'COMMERCIAL', 'PAY BY PHONE',
    ]);
  });

  it('A on Saturday at 10:00 AM: no parking until 2:00 PM for the farmers market', () => {
    const e = evaluate(curbById('A'), at(SAT, 10, 0), PLANNED);
    expect(e.state).toBe('no-parking');
    expect(e.status.until).toBe(at(SAT, 14, 0));
  });

  it('A on Friday at 7:00 AM: short stay, street cleaning starts at 8:00 AM', () => {
    const e = evaluate(curbById('A'), at(FRI, 7, 0), PLANNED);
    expect(e.state).toBe('short-stay');
    expect(e.leaveBy.time).toBe(at(FRI, 8, 0));
  });

  it('C on Wednesday at 8:00 AM: commercial vehicles only until 9:00 AM', () => {
    const e = evaluate(curbById('C'), wed(8, 0), PLANNED);
    expect(e.state).toBe('no-parking');
    expect(e.status.rule?.kind).toBe('commercial');
    expect(e.status.until).toBe(wed(9, 0));
  });

  it('C on Thursday at 10:30 AM: short stay, street cleaning starts at 11:30 AM', () => {
    const e = evaluate(curbById('C'), at(THU, 10, 30), PLANNED);
    expect(e.state).toBe('short-stay');
    expect(e.leaveBy.time).toBe(at(THU, 11, 30));
    expect(explain(curbById('C'), e)).toBe(
      'You can park here until 11:30 AM. After that there is no parking until 1 PM for street cleaning.',
    );
  });
});
