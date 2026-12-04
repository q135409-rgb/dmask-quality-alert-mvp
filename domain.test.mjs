import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateKpi,
  calculateEnergyEstimate,
  createAction,
  createInspection,
  getDemoData,
  validateInspection,
} from './domain.mjs';

test('demo data has three forming machines, four sealing machines and clear example labels', () => {
  const demo = getDemoData();
  assert.equal(demo.machines.filter((machine) => machine.process === '성형').length, 3);
  assert.equal(demo.machines.filter((machine) => machine.process === '실링').length, 4);
  assert.ok(demo.lots.every((lot) => lot.dataKind === '교육용 예시'));
});

test('energy intensity is calculated from 100 kW and selected equivalent operating hours', () => {
  const demo = getDemoData();
  const all = calculateEnergyEstimate(demo.months, 3_000_000);
  const september = calculateEnergyEstimate([demo.months[0]], 1_000_000);
  assert.equal(all.kwh, 90_000);
  assert.equal(all.intensity, 0.03);
  assert.equal(september.intensity, 0.028);
  assert.equal(all.kind, '교육용 추정');
});

test('KPI uses first inspection quantities and weighted production denominator', () => {
  const kpi = calculateKpi([
    { produced: 1_000_000, firstDefect: 49_000 },
    { produced: 1_000_000, firstDefect: 50_000 },
    { produced: 1_000_000, firstDefect: 51_000 },
  ]);
  assert.equal(kpi.produced, 3_000_000);
  assert.equal(kpi.firstDefect, 150_000);
  assert.equal(kpi.firstDefectRate, 5);
});

test('inspection rejects impossible counts and requires a first decision', () => {
  assert.throws(() => validateInspection({ produced: 100, good: 60, defect: 50, firstDecision: true }), /생산량/);
  assert.throws(() => validateInspection({ produced: 100, good: 95, defect: 5 }), /첫 검사/);
});

test('first inspection can be created once per lot; reinspection stays separate', () => {
  const first = createInspection({ lotId: 'LOT-1', produced: 100, good: 95, defect: 5, firstDecision: true, inspector: '김검사' });
  assert.equal(first.kind, '최초검사');
  assert.throws(() => createInspection({ lotId: 'LOT-1', produced: 100, good: 95, defect: 5, firstDecision: true, inspector: '김검사' }, [first]), /첫 검사 결과는 이미 있어요/);
  const retest = createInspection({ lotId: 'LOT-1', produced: 100, good: 98, defect: 2, firstDecision: false, inspector: '김검사' }, [first]);
  assert.equal(retest.kind, '재검');
  assert.throws(() => createInspection({ lotId: 'LOT-2', produced: 100, good: 98, defect: 2, firstDecision: false, inspector: '김검사' }, []), /첫 검사 결과부터/);
});

test('inspection requires a named inspector', () => {
  assert.throws(() => createInspection({ lotId: 'LOT-1', produced: 100, good: 95, defect: 5, firstDecision: true }), /검사자/);
});

test('action record keeps alert linkage, person, action and timestamp', () => {
  const action = createAction({ alertId: 'AL-1', operator: '홍길동', actionType: '설비 점검', note: '필터 상태 확인' });
  assert.equal(action.alertId, 'AL-1');
  assert.equal(action.operator, '홍길동');
  assert.equal(action.actionType, '설비 점검');
  assert.ok(Number.isFinite(Date.parse(action.createdAt)));
});

