// ============================================================
// relatorios.js — consumo semanal, mensal e personalizado
// ============================================================
import { collection, query, orderBy, where, onSnapshot, Timestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { app, esc, localISO, toDate, emptyState } from './comum.js';
import { categoryOptions, categoryColor, matchesCategory, refreshSelect, NONE } from './categorias.js';
import { buildXlsx } from './xlsx.js';

let periodType = 'mensal';
let records = [];       // movimentações carregadas para os relatórios
let loadedFrom = null;
let unsubscribe = null;
let fromCache = false;
let charts = {};

const $ = id => document.getElementById(id);
const DAY = 86400000;
const midnight = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const br = d => d.toLocaleDateString('pt-BR');
const num = n => n.toLocaleString('pt-BR');
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

// Intervalo [start, end) e o período anterior equivalente
export function getPeriod() {
  const today = midnight(new Date());
  let start, end, prevStart;
  if (periodType === 'semanal') {
    const ref = $('report-week').value ? parseDay($('report-week').value) : today;
    start = addDays(ref, -((ref.getDay() + 6) % 7)); // segunda-feira
    end = addDays(start, 7);
    prevStart = addDays(start, -7);
  } else if (periodType === 'mensal') {
    const [y, m] = ($('report-month-filter').value || localISO(today).slice(0, 7)).split('-').map(Number);
    start = new Date(y, m - 1, 1);
    end = new Date(y, m, 1);
    prevStart = new Date(y, m - 2, 1);
  } else {
    start = $('report-date-start').value ? parseDay($('report-date-start').value) : addDays(today, -29);
    end = addDays($('report-date-end').value ? parseDay($('report-date-end').value) : today, 1);
    if (end <= start) end = addDays(start, 1);
    prevStart = addDays(start, -Math.round((end - start) / DAY));
  }
  const names = { semanal: 'Semanal', mensal: 'Mensal', personalizado: 'Personalizado' };
  return { start, end, prevStart, type: names[periodType], label: `${br(start)} a ${br(addDays(end, -1))}` };
}

function ensureData(from) {
  if (unsubscribe && loadedFrom <= from) return;
  unsubscribe?.();
  loadedFrom = from;
  const q = query(collection(app.db, 'movements'), where('timestamp', '>=', Timestamp.fromDate(from)), orderBy('timestamp', 'desc'));
  unsubscribe = onSnapshot(q, { includeMetadataChanges: true }, snapshot => {
    fromCache = snapshot.metadata?.fromCache || false;
    records = snapshot.docs.map(d => ({ id: d.id, ...d.data(), timestamp: toDate(d.data().timestamp) || new Date() }));
    if (!$('section-relatorios').classList.contains('hidden')) renderReports();
  }, error => {
    console.error('Erro ao carregar relatórios:', error);
    unsubscribe = null;
    app.showToast('Não foi possível carregar os dados do relatório.', 'error');
  });
}

const signed = m => m.type === 'saida' ? -m.quantity : m.quantity; // "ajuste" já tem sinal

// Cada movimentação com estoque antes/depois. Registros antigos não guardam
// esses campos: são reconstruídos de trás para frente a partir do estoque atual.
export function buildTimeline(movs, items) {
  const byItem = new Map();
  [...movs].sort((a, b) => b.timestamp - a.timestamp).forEach(m => {
    if (!byItem.has(m.itemId)) byItem.set(m.itemId, []);
    byItem.get(m.itemId).push(m);
  });
  byItem.forEach((list, id) => {
    let after = items.find(i => i.id === id)?.currentStock ?? null;
    byItem.set(id, list.map(m => {
      const hasStored = Number.isFinite(m.stockBefore) && Number.isFinite(m.stockAfter);
      const stockAfter = hasStored ? m.stockAfter : after;
      const stockBefore = hasStored ? m.stockBefore : (stockAfter === null ? null : stockAfter - signed(m));
      after = stockBefore;
      return { ...m, stockBefore, stockAfter, estimated: !hasStored };
    }).reverse());
  });
  return byItem;
}

function totals(list) {
  const sum = type => list.filter(m => m.type === type).reduce((s, m) => s + (m.quantity || 0), 0);
  return { in: sum('entrada'), out: sum('saida'), adjust: sum('ajuste') };
}

export function buildReport() {
  const period = getPeriod();
  const categoryFilter = $('report-category-filter').value;
  const itemFilter = $('report-item-filter').value;
  const since = app.historyStart;
  const valid = records.filter(m => !since || m.timestamp >= since);
  const timeline = buildTimeline(valid, app.items);

  const ids = new Set([...app.items.map(i => i.id), ...timeline.keys()]);
  const rows = [];
  const daily = [];
  const movements = [];
  let previousOut = 0;
  ids.forEach(id => {
    const item = app.items.find(i => i.id === id);
    const list = timeline.get(id) || [];
    const last = list[list.length - 1];
    const name = item?.name || `${last?.itemName} (excluído)`;
    const category = item ? item.category || '' : last?.category || '';
    const unit = item?.unit || last?.unit || '';
    if (!matchesCategory(category, categoryFilter) || (itemFilter && itemFilter !== id)) return;

    previousOut += totals(list.filter(m => m.timestamp >= period.prevStart && m.timestamp < period.start)).out;
    const inPeriod = list.filter(m => m.timestamp >= period.start && m.timestamp < period.end);

    // Sem estoque inicial/final para períodos anteriores ao reinício ou ao cadastro
    const created = toDate(item?.createdAt);
    const noData = (since && period.end <= since) || (created && period.end <= created);
    let initial = null, final = null;
    if (!noData) {
      const next = list.find(m => m.timestamp >= period.end);
      if (inPeriod.length) {
        initial = inPeriod[0].stockBefore;
        final = inPeriod[inPeriod.length - 1].stockAfter;
      } else {
        final = next ? next.stockBefore : item?.currentStock ?? null;
        initial = final;
      }
    }
    if (!inPeriod.length && (!item || noData)) return;
    const t = totals(inPeriod);
    rows.push({ id, name, category, unit, initial, final, ...t, moved: inPeriod.length > 0 });

    const days = new Map();
    inPeriod.forEach(m => {
      const key = localISO(m.timestamp);
      if (!days.has(key)) days.set(key, []);
      days.get(key).push(m);
      movements.push({ ...m, name, category, unit });
    });
    days.forEach((ms, key) => daily.push({
      date: parseDay(key), name, category, unit,
      initial: ms[0].stockBefore, final: ms[ms.length - 1].stockAfter, ...totals(ms)
    }));
  });

  rows.sort((a, b) => b.out - a.out || a.name.localeCompare(b.name, 'pt-BR'));
  daily.sort((a, b) => a.date - b.date || a.name.localeCompare(b.name, 'pt-BR'));
  movements.sort((a, b) => a.timestamp - b.timestamp);
  const byCategory = {};
  rows.forEach(r => { if (r.out) byCategory[r.category || 'Sem categoria'] = (byCategory[r.category || 'Sem categoria'] || 0) + r.out; });
  const topCategory = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0] || null;
  const consumed = rows.reduce((s, r) => s + r.out, 0);
  const comparable = !since || period.prevStart >= since;
  return {
    period, rows, daily, movements, consumed, previousOut, comparable, topCategory,
    topItem: rows[0]?.out ? rows[0] : null,
    estimated: movements.some(m => m.estimated),
    categoryFilter, itemName: itemFilter ? rows[0]?.name || '' : ''
  };
}

function comparisonText(r) {
  if (!r.comparable) return 'Sem base de comparação (anterior ao reinício)';
  if (!r.previousOut) return `Período anterior: 0`;
  const pct = Math.round((r.consumed - r.previousOut) / r.previousOut * 100);
  return `Período anterior: ${num(r.previousOut)} (${pct >= 0 ? '+' : ''}${pct}%)`;
}

export function renderReports() {
  refreshSelect($('report-category-filter'), { all: categoryOptions('', { all: true }) });
  const known = new Map(records.map(m => [m.itemId, `${m.itemName} (excluído)`]));
  app.items.forEach(i => known.set(i.id, i.name));
  refreshSelect($('report-item-filter'), {
    all: '<option value="">Todos os itens</option>' + [...known].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
      .map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join('')
  });
  document.querySelectorAll('[data-period]').forEach(b => {
    const on = b.dataset.period === periodType;
    b.className = `flex-1 py-2 rounded-xl text-sm font-semibold ${on ? 'bg-hospital-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}`;
  });
  $('report-week').classList.toggle('hidden', periodType !== 'semanal');
  $('report-month-filter').classList.toggle('hidden', periodType !== 'mensal');
  $('report-custom').classList.toggle('hidden', periodType !== 'personalizado');

  const period = getPeriod();
  const sixMonths = new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1);
  ensureData(new Date(Math.min(period.prevStart, sixMonths)));
  const r = buildReport();

  const since = app.historyStart ? ` · histórico reiniciado em ${br(app.historyStart)}` : '';
  $('report-period-label').textContent = `${r.period.label}${since}${fromCache ? ' · dados locais (podem estar incompletos)' : ''}`;
  const card = (value, label) => `<div class="stat-card"><span class="font-bold text-hospital-700 break-words">${esc(value)}</span><span class="stat-label">${esc(label)}</span></div>`;
  $('report-summary').innerHTML =
    card(num(r.consumed), 'Total consumido') +
    card(comparisonText(r), 'Comparação') +
    card(r.topItem ? `${r.topItem.name} (${num(r.topItem.out)})` : '-', 'Item mais consumido') +
    card(r.topCategory ? `${r.topCategory[0]} (${num(r.topCategory[1])})` : '-', 'Categoria mais consumida');

  const consumedRows = r.rows.filter(x => x.out > 0);
  $('report-table').innerHTML = consumedRows.length ? `
    <table class="w-full text-sm">
      <thead><tr class="text-xs text-slate-400 text-left"><th class="py-1 font-medium">Item</th><th class="py-1 font-medium text-right">Quantidade consumida</th></tr></thead>
      <tbody>${consumedRows.map(x => `<tr class="border-t border-slate-100"><td class="py-1.5 pr-2">${esc(x.name)}</td><td class="py-1.5 text-right font-semibold whitespace-nowrap">${num(x.out)} <span class="text-slate-400 font-normal">${esc(x.unit)}</span></td></tr>`).join('')}</tbody>
    </table>` : emptyState('Nenhum consumo no período');

  if (typeof Chart !== 'undefined') {
    renderEvolution(r);
    renderABC(consumedRows);
    renderMonthly();
  }
}

function draw(key, canvasId, config) {
  charts[key]?.destroy();
  charts[key] = config ? new Chart($(canvasId), config) : null;
}

const baseOptions = extra => ({ responsive: true, maintainAspectRatio: false, ...extra });

function renderEvolution(r) {
  const days = Math.round((r.period.end - r.period.start) / DAY);
  const byMonth = days > 92;
  const buckets = new Map();
  const key = d => byMonth ? `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` : br(d).slice(0, 5);
  for (let d = r.period.start; d < r.period.end; d = addDays(d, 1)) if (!buckets.has(key(d))) buckets.set(key(d), 0);
  r.movements.filter(m => m.type === 'saida').forEach(m => buckets.set(key(m.timestamp), buckets.get(key(m.timestamp)) + m.quantity));
  draw('evolution', 'chart-evolution', {
    type: 'line',
    data: { labels: [...buckets.keys()], datasets: [{ label: 'Consumo', data: [...buckets.values()], borderColor: '#0891B2', backgroundColor: 'rgba(8,145,178,0.15)', fill: true, tension: 0.2 }] },
    options: baseOptions({ scales: { y: { beginAtZero: true } }, plugins: { legend: { display: false } } })
  });
}

function renderABC(rows) {
  const total = rows.reduce((s, x) => s + x.out, 0);
  let cumulative = 0;
  const pct = rows.map(x => { cumulative += x.out; return Math.round(cumulative / total * 1000) / 10; });
  draw('abc', 'chart-abc', rows.length ? {
    type: 'bar',
    data: {
      labels: rows.map(x => x.name.length > 15 ? x.name.substring(0, 15) + '...' : x.name),
      datasets: [
        { label: 'Quantidade', data: rows.map(x => x.out), backgroundColor: pct.map(p => p <= 80 ? '#059669' : p <= 95 ? '#D97706' : '#DC2626'), borderRadius: 6, order: 2 },
        { label: '% Acumulada', data: pct, type: 'line', borderColor: '#0891B2', borderWidth: 2, pointRadius: 3, yAxisID: 'y1', order: 1 }
      ]
    },
    options: baseOptions({
      interaction: { intersect: false, mode: 'index' },
      scales: {
        y: { beginAtZero: true, title: { display: true, text: 'Quantidade' } },
        y1: { position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false }, ticks: { callback: v => v + '%' } },
        x: { ticks: { maxRotation: 45, font: { size: 11 } } }
      },
      plugins: { legend: { position: 'top', labels: { usePointStyle: true, padding: 15 } } }
    })
  } : null);
}

function renderMonthly() {
  const categoryFilter = $('report-category-filter').value;
  const itemFilter = $('report-item-filter').value;
  const now = new Date();
  const months = [5, 4, 3, 2, 1, 0].map(i => localISO(new Date(now.getFullYear(), now.getMonth() - i, 1)).slice(0, 7));
  const data = {};
  records.filter(m => m.type === 'saida' && (!app.historyStart || m.timestamp >= app.historyStart)).forEach(m => {
    const item = app.items.find(i => i.id === m.itemId);
    const cat = item ? item.category || '' : m.category || '';
    if (!matchesCategory(cat, categoryFilter) || (itemFilter && m.itemId !== itemFilter)) return;
    const index = months.indexOf(localISO(m.timestamp).slice(0, 7));
    if (index < 0) return;
    const name = cat || 'Sem categoria';
    data[name] ||= [0, 0, 0, 0, 0, 0];
    data[name][index] += m.quantity;
  });
  const short = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  draw('monthly', 'chart-monthly', {
    type: 'bar',
    data: {
      labels: months.map(k => `${short[Number(k.slice(5)) - 1]}/${k.slice(2, 4)}`),
      datasets: Object.entries(data).map(([name, values]) => ({
        label: name, data: values, borderRadius: 4,
        backgroundColor: categoryColor(name === 'Sem categoria' ? '' : name).hex
      }))
    },
    options: baseOptions({
      scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
      plugins: { legend: { position: 'top', labels: { usePointStyle: true, padding: 12, font: { size: 11 } } } }
    })
  });
}

export function reportSheets(r) {
  const cat = c => c || 'Sem categoria';
  const label = r.period.label;
  const summary = [
    ['Relatório de estoque'],
    ['Tipo', r.period.type],
    ['Período analisado', label],
    ['Gerado em', new Date()],
    ['Filtro de categoria', r.categoryFilter === NONE ? 'Sem categoria' : r.categoryFilter || 'Todas'],
    ['Filtro de item', r.itemName || 'Todos'],
    ['Histórico reiniciado em', app.historyStart || 'Nunca'],
    ['Quantidade total consumida', r.consumed],
    ['Comparação', comparisonText(r)],
    ['Item mais consumido', r.topItem ? `${r.topItem.name} (${r.topItem.out})` : '-'],
    ['Categoria mais consumida', r.topCategory ? `${r.topCategory[0]} (${r.topCategory[1]})` : '-'],
    [],
    ['Observação: os totais somam quantidades de unidades diferentes (un, cx, pct...).'],
    ...(r.estimated ? [['Há registros anteriores a esta atualização: o estoque inicial/final deles é estimado a partir do estoque atual.']] : [])
  ];
  return [
    { name: 'Resumo', rows: summary, widths: [30, 50] },
    {
      name: 'Por item', header: true, widths: [34, 28, 10, 16, 11, 17, 10, 14, 25],
      rows: [['Item', 'Categoria', 'Unidade', 'Estoque inicial', 'Entradas', 'Saídas/consumo', 'Ajustes', 'Estoque final', 'Período analisado'],
        ...r.rows.map(x => [x.name, cat(x.category), x.unit, x.initial, x.in, x.out, x.adjust, x.final, label])]
    },
    {
      name: 'Por dia', header: true, widths: [12, 34, 28, 10, 16, 11, 17, 10, 14],
      rows: [['Data', 'Item', 'Categoria', 'Unidade', 'Estoque inicial', 'Entradas', 'Saídas/consumo', 'Ajustes', 'Estoque final'],
        ...r.daily.map(x => [x.date, x.name, cat(x.category), x.unit, x.initial, x.in, x.out, x.adjust, x.final])]
    },
    {
      name: 'Movimentações', header: true, widths: [17, 34, 28, 10, 12, 16, 14, 14, 18, 22, 10, 30],
      rows: [['Data', 'Item', 'Categoria', 'Unidade', 'Tipo', 'Quantidade', 'Estoque inicial', 'Estoque final', 'Lote', 'Responsável', 'Turno', 'Observação'],
        ...r.movements.map(m => [m.timestamp, m.name, cat(m.category), m.unit,
          { saida: 'Saída', entrada: 'Entrada', ajuste: 'Ajuste' }[m.type] || m.type, m.quantity,
          m.stockBefore, m.stockAfter, m.lotNumber || '', m.responsible || '', m.shift || '', m.anomalyNote || ''])]
    }
  ];
}

function exportReport() {
  const r = buildReport();
  if (!r.rows.length) return app.showToast('Nenhum dado para exportar neste período.', 'warning');
  const url = URL.createObjectURL(buildXlsx(reportSheets(r)));
  const link = document.createElement('a');
  link.href = url;
  link.download = `relatorio_${periodType}_${localISO(r.period.start)}_a_${localISO(addDays(r.period.end, -1))}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  app.showToast('Relatório exportado para Excel.', 'success');
}

export function initReports() {
  const today = new Date();
  $('report-week').value = localISO(today);
  $('report-month-filter').value = localISO(today).slice(0, 7);
  $('report-date-start').value = localISO(addDays(today, -29));
  $('report-date-end').value = localISO(today);
  document.querySelectorAll('[data-period]').forEach(b =>
    b.addEventListener('click', () => { periodType = b.dataset.period; renderReports(); }));
  ['report-week', 'report-month-filter', 'report-date-start', 'report-date-end', 'report-category-filter', 'report-item-filter']
    .forEach(id => $(id).addEventListener('change', renderReports));
  $('btn-export-report').addEventListener('click', exportReport);
}
