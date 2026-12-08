import { beforeEach, describe, expect, it } from 'vitest';
import { curbById, WED } from '../data/scenario';
import { at } from '../rules/engine';
import { evalCurb, parkedStatus, useSim } from './sim';

const wed = (h: number, m = 0) => at(WED, h, m);
const sim = () => useSim.getState();

/** Let real time pass until nothing is moving. */
function run(seconds: number) {
  for (let i = 0; i < seconds * 30; i++) sim().tick(1 / 30);
}

describe('story steps open in the state the brief describes', () => {
  beforeEach(() => sim().restart());

  it('step 1: plan at 4:23 PM with curb A preselected and curb B explained', () => {
    expect(sim().clock).toBe(wed(16, 23));
    expect(sim().phase).toBe('plan');
    expect(sim().selected).toBe('A');
    expect(sim().note).toBe('Elm St is closer, but parking ends at 5:00 PM.');
  });

  it('step 2: rule details for curb A', () => {
    sim().jumpTo(2);
    expect(sim().ui.details).toBe('A');
  });

  it('step 4: at curb A at 4:37 PM', () => {
    sim().jumpTo(4);
    expect(sim().clock).toBe(wed(16, 37));
    expect(sim().phase).toBe('arriving');
    expect(sim().target).toBe('A');
  });

  it('step 5: passing curb B at 4:40 PM, short stay, on the way to curb C', () => {
    sim().jumpTo(5);
    const s = sim();
    expect(s.clock).toBe(wed(16, 40));
    expect(s.phase).toBe('passing');
    expect(s.target).toBe('B');
    expect(s.finalTarget).toBe('C');
    const e = evalCurb(s, curbById('B'));
    expect(e.state).toBe('short-stay');
    expect(e.leaveBy.time).toBe(wed(17, 0));
    expect(e.visitEnds).toBe(wed(18, 10));
  });

  it('step 6: at curb C at 4:43 PM, leave by 6:43 PM', () => {
    sim().jumpTo(6);
    const s = sim();
    expect(s.clock).toBe(wed(16, 43));
    expect(s.phase).toBe('arriving');
    expect(s.target).toBe('C');
    expect(evalCurb(s, curbById('C')).leaveBy.time).toBe(wed(18, 43));
    expect(s.parked).toBeNull();
  });

  it('step 7: parked on curb C, nothing started before the driver confirmed', () => {
    sim().jumpTo(7);
    const s = sim();
    expect(s.phase).toBe('parked');
    expect(s.parked).toMatchObject({ curb: 'C', at: wed(16, 43), leaveBy: wed(18, 43) });
  });

  it('step 8: 6:13 PM at the destination with 30 minutes left', () => {
    sim().jumpTo(8);
    const s = sim();
    expect(s.clock).toBe(wed(18, 13));
    expect(s.phase).toBe('atDestination');
    expect(parkedStatus(s)).toMatchObject({ left: 30, soon: true, over: false });
  });
});

describe('playing the story', () => {
  it('runs start to finish and ends in the same state as jumping to the last step', () => {
    sim().restart();
    sim().play();
    run(140);
    const s = sim();
    expect(s.ended).toBe(true);
    expect(s.step).toBe(8);
    expect(s.clock).toBe(wed(18, 13));
    expect(s.phase).toBe('atDestination');
    expect(s.parked).toMatchObject({ curb: 'C', at: wed(16, 43), leaveBy: wed(18, 43) });
    expect(s.planned).toBe(90);
  });
});

describe('free explore', () => {
  beforeEach(() => {
    sim().restart();
    sim().setExplore(true);
  });

  it('changing "Parked for" re-colors the streets and re-picks the street', () => {
    sim().changePlanned(3); // 2 hr 15 min
    const s = sim();
    expect(s.planned).toBe(135);
    expect(evalCurb(s, curbById('A')).state).toBe('short-stay');
    expect(evalCurb(s, curbById('C')).state).toBe('short-stay');
    expect(evalCurb(s, curbById('F')).state).toBe('park');
    expect(s.selected).toBe('F');
  });

  it('ending navigation alone starts no parking session', () => {
    sim().start();
    run(30);
    expect(sim().phase).toBe('arriving');
    expect(sim().parked).toBeNull();
  });

  it('"No space here" re-routes to the next street that covers the visit', () => {
    sim().start();
    run(30);
    sim().noSpace();
    run(30);
    expect(sim().phase).toBe('passing');
    expect(sim().finalTarget).toBe('C');
    sim().keepGoing();
    run(30);
    expect(sim().phase).toBe('arriving');
    expect(sim().target).toBe('C');
  });

  it('"Park here anyway" on curb B shows the warning at once', () => {
    sim().start();
    run(30);
    sim().noSpace();
    run(30);
    sim().confirmParked();
    run(5);
    expect(parkedStatus(sim())).toMatchObject({ left: 20, soon: true });
  });

  it('the scrubber re-evaluates every curb', () => {
    sim().setClock(wed(14, 30));
    expect(evalCurb(sim(), curbById('B')).state).toBe('park');
    expect(evalCurb(sim(), curbById('D')).state).toBe('short-stay');
  });
});
