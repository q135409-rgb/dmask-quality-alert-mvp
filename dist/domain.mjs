export const FORMING_KW = 100;

export function getDemoData() {
  const months = [
    { month: '2026-09', produced: 1_000_000, defects: 49_000, hours: 280 },
    { month: '2026-10', produced: 1_000_000, defects: 50_000, hours: 300 },
    { month: '2026-11', produced: 1_000_000, defects: 51_000, hours: 320 },
  ];
  const lots = months.flatMap((row, monthIndex) => [0, 1].map((part) => ({
    id: `D${String(monthIndex + 1).padStart(2, '0')}-LOT-${part + 1}`,
    month: row.month,
    machineId: `FM-${(monthIndex + part) % 3 + 1}`,
    product: 'KF94 마스크',
    produced: row.produced / 2,
    firstDefect: row.defects / 2,
    dataKind: '교육용 예시',
    status: '검사 완료',
  })));
  const machines = [
    ...[1, 2, 3].map((n) => ({ id: `FM-${n}`, name: `성형기 ${n}`, process: '성형', state: n === 2 ? '점검 필요' : '가동 중' })),
    ...[1, 2, 3, 4].map((n) => ({ id: `SL-${n}`, name: `실링기 ${n}`, process: '실링', state: '가동 중' })),
  ];
  const alerts = [
    { id: 'AL-2601', lotId: 'D03-LOT-2', machineId: 'FM-2', level: '높음', createdAt: '2026-11-28T09:42:00+09:00', summary: '온도와 압력 변화를 보여 주는 교육용 예시입니다. 실제 설비에 연결되지는 않았어요.', inputs: [{ label: '성형 온도 변화', value: '+3.2 °C' }, { label: '성형 압력 변화', value: '-4.1%' }, { label: '살펴본 시간', value: '직전 5분' }], state: '조치 대기' },
  ];
  return { months, lots, machines, alerts, actions: [], inspections: [] };
}

export function calculateKpi(rows) {
  const produced = rows.reduce((sum, row) => sum + Number(row.produced || 0), 0);
  const firstDefect = rows.reduce((sum, row) => sum + Number(row.firstDefect || 0), 0);
  return { produced, firstDefect, firstDefectRate: produced ? firstDefect / produced * 100 : 0 };
}

export function calculateEnergyEstimate(monthRows, produced) {
  const kwh = monthRows.reduce((sum, row) => sum + FORMING_KW * Number(row.hours || 0), 0);
  return { kwh, intensity: produced ? kwh / produced : 0, kind: '교육용 추정' };
}

export function validateInspection(input) {
  const produced = Number(input.produced);
  const good = Number(input.good);
  const defect = Number(input.defect);
  if (![produced, good, defect].every(Number.isFinite) || produced < 1 || good < 0 || defect < 0 || good + defect !== produced) {
    throw new Error('양품과 불량 수량을 더해 생산량과 맞춰 주세요.');
  }
  if (input.firstDecision !== true && input.firstDecision !== false) throw new Error('첫 검사인지 다시 검사인지 선택해 주세요.');
  return true;
}

export function createInspection(input, existing = []) {
  validateInspection(input);
  if (!input.inspector?.trim()) throw new Error('검사자를 입력해 주세요.');
  if (input.firstDecision && existing.some((item) => item.lotId === input.lotId && item.kind === '최초검사')) {
    throw new Error('이 LOT의 첫 검사 결과는 이미 있어요. 다시 검사한 결과는 재검으로 남겨 주세요.');
  }
  if (!input.firstDecision && !existing.some((item) => item.lotId === input.lotId && item.kind === '최초검사')) {
    throw new Error('재검 결과를 남기려면 첫 검사 결과부터 입력해 주세요.');
  }
  return {
    id: `IN-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
    lotId: input.lotId,
    produced: Number(input.produced),
    good: Number(input.good),
    defect: Number(input.defect),
    defectType: input.defectType || '미분류',
    inspector: input.inspector.trim(),
    createdAt: new Date().toISOString(),
    kind: input.firstDecision ? '최초검사' : '재검',
  };
}

export function createAction(input) {
  if (!input.alertId || !input.operator?.trim() || !input.actionType) throw new Error('조치한 사람과 대응 내용을 선택해 주세요.');
  return {
    id: `AC-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
    alertId: input.alertId,
    operator: input.operator.trim(),
    actionType: input.actionType,
    note: (input.note || '').trim(),
    createdAt: new Date().toISOString(),
  };
}

