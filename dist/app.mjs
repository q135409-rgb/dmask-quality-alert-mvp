import { calculateEnergyEstimate, calculateKpi, createAction, createInspection, getDemoData } from './domain.mjs';

const STORAGE_KEY = 'dmask-quality-alert-mvp-v1';
const fresh = getDemoData();
let state;
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  state = saved?.lots && saved?.alerts ? {
    ...fresh,
    ...saved,
    alerts: fresh.alerts.map((current) => ({
      ...current,
      state: saved.alerts.find((previous) => previous.id === current.id)?.state || current.state,
    })),
  } : fresh;
} catch { state = fresh; }

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const number = (value) => new Intl.NumberFormat('ko-KR').format(value);
const pct = (value) => `${Number(value).toFixed(2)}%`;
const monthLabel = (month) => `${Number(month.slice(5))}월`;
const inspectionLabel = (inspection) => inspection.kind === '최초검사' ? '첫 검사 완료' : '재검 완료';
const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
const firstInspection = (lotId) => state.inspections.find((item) => item.lotId === lotId && item.kind === '최초검사');
const getLotStats = (lot) => {
  const saved = firstInspection(lot.id);
  return { produced: saved?.produced ?? lot.produced, firstDefect: saved?.defect ?? lot.firstDefect, source: saved ? '직접 입력' : '교육용 예시' };
};
const selectedRows = () => {
  const period = $('#period-select')?.value || 'all';
  return state.lots.filter((lot) => period === 'all' || lot.month === period).map(getLotStats);
};
function toast(message, type = 'success') {
  const region = $('#toast-region');
  const el = document.createElement('div'); el.className = `toast ${type}`; el.textContent = message; region.append(el);
  setTimeout(() => el.remove(), 3300);
}
function renderDashboard() {
  const kpi = calculateKpi(selectedRows());
  $('#kpi-produced').innerHTML = `${number(kpi.produced)}<span>개</span>`;
  $('#kpi-rate').innerHTML = `${kpi.firstDefectRate.toFixed(2)}<span>%</span>`;
  $('#kpi-defect').textContent = `첫 검사 불량 ${number(kpi.firstDefect)}개`;
  const period = $('#period-select')?.value || 'all';
  const periodMonths = state.months.filter((row) => period === 'all' || row.month === period);
  const energy = calculateEnergyEstimate(periodMonths, kpi.produced);
  $('#kpi-energy').innerHTML = `${energy.intensity.toFixed(3)}<span>kWh/개</span>`;
  const pending = state.alerts.filter((a) => a.state === '조치 대기').length;
  $('#alert-banner-title').textContent = pending ? `확인할 경보가 ${pending}건 있어요` : '확인할 경보가 없습니다';
  const firstPending = state.alerts.find((a) => a.state === '조치 대기');
  $('#alert-banner-copy').textContent = firstPending
    ? `${firstPending.machineId.replace('FM-', '성형기 ')} · LOT ${firstPending.lotId}부터 살펴봐 주세요.`
    : '최근 경보에서 조치 내용을 다시 볼 수 있어요.';
  $('#kpi-alerts').innerHTML = `${state.alerts.length}<span>건</span>`;
  $('#kpi-pending').textContent = `${pending}건`;
  $('#pending-count').textContent = pending;
  const months = state.months.map((row) => {
    const lots = state.lots.filter((lot) => lot.month === row.month);
    const stats = calculateKpi(lots.map(getLotStats));
    return { month: row.month, rate: stats.firstDefectRate };
  });
  const maxRate = Math.max(6, ...months.map((m) => m.rate));
  $('#chart-wrap').innerHTML = months.map((m) => `<div class="chart-column"><div class="bar-value">${pct(m.rate)}</div><div class="bar-track"><div class="bar" style="height:${Math.max(12, m.rate / maxRate * 100)}%"></div></div><div class="bar-label">${monthLabel(m.month)}</div></div>`).join('');
  $('#recent-alerts').innerHTML = state.alerts.slice(0, 3).map(alertCard).join('') || '<div class="empty-state">아직 확인할 경보가 없어요.</div>';
  $('#machine-grid').innerHTML = state.machines.map((machine) => `<div class="machine-card"><span class="machine-symbol">${machine.process === '성형' ? '⌁' : '▱'}</span><div><strong>${escapeHtml(machine.name)}</strong><small>${escapeHtml(machine.process)} 공정</small></div><span class="machine-state ${machine.state === '가동 중' ? 'running' : 'check'}"><i></i>${escapeHtml(machine.state)}</span></div>`).join('');
}
function alertCard(alert, showAction = false) {
  const action = state.actions.find((item) => item.alertId === alert.id);
  return `<article class="alert-card"><div class="alert-card-top"><span class="severity ${alert.level === '높음' ? 'high' : 'medium'}"><i></i>위험 ${escapeHtml(alert.level)}</span><span class="alert-time">${new Date(alert.createdAt).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })}</span></div><h3>${escapeHtml(alert.machineId.replace('FM-', '성형기 '))} <span>·</span> LOT ${escapeHtml(alert.lotId)}</h3><p>${escapeHtml(alert.summary)}</p><div class="signal-list">${alert.inputs.map((input) => `<span><small>${escapeHtml(input.label)}</small><strong>${escapeHtml(input.value)}</strong></span>`).join('')}</div>${action ? `<div class="action-complete"><span>✓</span><div><strong>${escapeHtml(action.operator)} · ${escapeHtml(action.actionType)}</strong><small>${escapeHtml(action.note || '메모를 남기지 않았습니다')} · ${new Date(action.createdAt).toLocaleString('ko-KR')}</small></div></div>` : ''}<div class="alert-card-bottom"><span class="state-chip ${action ? 'done' : 'waiting'}">${action ? '조치 완료' : '아직 조치 전'}</span>${showAction && !action ? `<button class="primary-button small" data-action-alert="${escapeHtml(alert.id)}">조치 남기기</button>` : ''}</div></article>`;
}
function renderAlerts() {
  $('#alert-list').innerHTML = state.alerts.map((alert) => alertCard(alert, true)).join('') || '<div class="panel empty-state">지금 표시할 경보가 없어요.</div>';
  const history = state.actions.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  $('#action-history').innerHTML = history.length ? history.map((action) => {
    const alert = state.alerts.find((a) => a.id === action.alertId);
    return `<div class="history-row"><div class="history-icon">✓</div><div><strong>${escapeHtml(action.actionType)} <span>· ${escapeHtml(action.operator)}</span></strong><p>LOT ${escapeHtml(alert?.lotId || action.alertId)} — ${escapeHtml(action.note || '메모를 남기지 않았습니다')}</p></div><time>${new Date(action.createdAt).toLocaleString('ko-KR')}</time></div>`;
  }).join('') : '<div class="empty-state compact">아직 남긴 조치가 없어요. 경보를 확인한 뒤 내용을 적어 주세요.</div>';
}
function renderLots(filter = '') {
  const query = filter.trim().toLowerCase();
  const lots = state.lots.filter((lot) => `${lot.id} ${lot.machineId}`.toLowerCase().includes(query));
  $('#lot-rows').innerHTML = lots.map((lot) => {
    const stats = getLotStats(lot); const inspection = firstInspection(lot.id); const rate = stats.produced ? stats.firstDefect / stats.produced * 100 : 0;
    return `<tr><td><button class="lot-link" data-lot-detail="${escapeHtml(lot.id)}">${escapeHtml(lot.id)}</button><small class="cell-sub">${escapeHtml(lot.product)}</small></td><td>${monthLabel(lot.month)}<small class="cell-sub">2026년</small></td><td><span class="machine-tag">${escapeHtml(lot.machineId.replace('FM-', '성형 '))}</span></td><td>${number(stats.produced)}개</td><td>${number(stats.firstDefect)}개</td><td><span class="rate-value">${pct(rate)}</span></td><td><span class="table-status ${inspection ? 'recorded' : ''}"><i></i>${inspection ? inspectionLabel(inspection) : '예시 숫자'}</span><small class="cell-sub">${stats.source}</small></td><td><button class="row-action" data-lot-detail="${escapeHtml(lot.id)}">상세 보기</button></td></tr>`;
  }).join('') || '<tr><td colspan="8" class="empty-cell">검색 결과가 없습니다.</td></tr>';
  const select = $('#inspection-lot');
  const selected = select.value;
  select.innerHTML = state.lots.map((lot) => `<option value="${escapeHtml(lot.id)}">${escapeHtml(lot.id)} · ${escapeHtml(lot.machineId.replace('FM-', '성형 '))}</option>`).join('');
  if (state.lots.some((l) => l.id === selected)) select.value = selected;
}
function showView(name) {
  $$('.page').forEach((page) => page.classList.toggle('active', page.id === `view-${name}`));
  $$('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.view === name));
  const labels = { dashboard: '오늘 현황', alerts: '경보와 조치', lots: 'LOT 검사' };
  $('#crumb-current').textContent = labels[name];
  if (name === 'alerts') renderAlerts();
  if (name === 'lots') renderLots($('#lot-search').value);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function openAction(alertId) {
  const form = $('#action-form'); form.reset(); form.elements.alertId.value = alertId;
  $('#action-error').textContent = ''; $('#action-dialog').showModal();
}
function openLotDetail(lotId) {
  const lot = state.lots.find((item) => item.id === lotId); if (!lot) return;
  const stats = getLotStats(lot); const relatedAlerts = state.alerts.filter((a) => a.lotId === lotId);
  const records = state.inspections.filter((i) => i.lotId === lotId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  $('#lot-detail-content').innerHTML = `<div class="modal-header"><div><div class="eyebrow">LOT 이력</div><h2>${escapeHtml(lot.id)}</h2></div><button class="icon-button" type="button" data-close="lot-detail-dialog" aria-label="닫기">×</button></div><div class="detail-grid"><div><small>생산 월</small><strong>${monthLabel(lot.month)} 2026</strong></div><div><small>설비</small><strong>${escapeHtml(lot.machineId.replace('FM-', '성형 '))}</strong></div><div><small>생산량</small><strong>${number(stats.produced)}개</strong></div><div><small>첫 검사 불량</small><strong>${number(stats.firstDefect)}개</strong></div></div><div class="detail-section"><h3>경보와 조치</h3>${relatedAlerts.length ? relatedAlerts.map((a) => `<p class="detail-line">${escapeHtml(a.id)} · 위험 ${escapeHtml(a.level)} — ${escapeHtml(state.actions.find((x) => x.alertId === a.id)?.actionType || '아직 조치 전')}</p>`).join('') : '<p class="muted">이 LOT에 연결된 경보가 없어요.</p>'}</div><div class="detail-section"><h3>검사 이력</h3>${records.length ? records.map((i) => `<p class="detail-line"><b>${inspectionLabel(i)}</b> · ${number(i.good)} 양품 / ${number(i.defect)} 불량 · ${escapeHtml(i.inspector)} · ${new Date(i.createdAt).toLocaleString('ko-KR')}</p>`).join('') : '<p class="muted">직접 남긴 검사 결과가 없어요. 현재 기준 숫자는 교육용 예시입니다.</p>'}</div><div class="modal-actions"><button class="secondary-button" type="button" data-close="lot-detail-dialog">닫기</button><button class="primary-button" type="button" data-inspect-lot="${escapeHtml(lot.id)}">검사 결과 남기기</button></div>`;
  $('#lot-detail-dialog').showModal();
}

document.addEventListener('click', (event) => {
  const nav = event.target.closest('[data-view]'); if (nav) showView(nav.dataset.view);
  const go = event.target.closest('[data-go]'); if (go) showView(go.dataset.go);
  const action = event.target.closest('[data-action-alert]'); if (action) openAction(action.dataset.actionAlert);
  const detail = event.target.closest('[data-lot-detail]'); if (detail) openLotDetail(detail.dataset.lotDetail);
  const close = event.target.closest('[data-close]'); if (close) document.getElementById(close.dataset.close).close();
  const inspect = event.target.closest('[data-inspect-lot]'); if (inspect) { const id = inspect.dataset.inspectLot; $('#lot-detail-dialog').close(); $('#inspection-lot').value = id; $('#inspection-dialog').showModal(); }
});
$('#period-select').addEventListener('change', renderDashboard);
$('#lot-search').addEventListener('input', (event) => renderLots(event.target.value));
$('#open-inspection').addEventListener('click', () => { $('#inspection-error').textContent = ''; $('#inspection-dialog').showModal(); });
$('#reset-demo').addEventListener('click', () => {
  if (window.confirm('이 브라우저에 남긴 검사·조치 기록을 지우고 처음 화면으로 돌아갈까요?')) {
    localStorage.removeItem(STORAGE_KEY); window.location.reload();
  }
});
$('#inspection-form').addEventListener('submit', (event) => {
  event.preventDefault(); const form = event.currentTarget; const fields = new FormData(form); const lotId = $('#inspection-lot').value;
  try {
    const record = createInspection({ lotId, produced: fields.get('produced'), good: fields.get('good'), defect: fields.get('defect'), defectType: fields.get('defectType'), inspector: fields.get('inspector'), firstDecision: fields.has('firstDecision') }, state.inspections);
    state.inspections.push(record); save(); $('#inspection-dialog').close(); form.reset(); form.elements.firstDecision.checked = true; renderLots($('#lot-search').value); renderDashboard(); toast(`${record.kind} 결과를 남겼습니다.`);
  } catch (error) { $('#inspection-error').textContent = error.message; }
});
$('#action-form').addEventListener('submit', (event) => {
  event.preventDefault(); const fields = new FormData(event.currentTarget);
  try {
    const record = createAction({ alertId: fields.get('alertId'), operator: fields.get('operator'), actionType: fields.get('actionType'), note: fields.get('note') });
    state.actions.push(record); const alert = state.alerts.find((item) => item.id === record.alertId); if (alert) alert.state = '조치 완료'; save(); $('#action-dialog').close(); renderAlerts(); renderDashboard(); toast('조치 내용을 남겼습니다.');
  } catch (error) { $('#action-error').textContent = error.message; }
});

renderDashboard(); renderAlerts(); renderLots();

