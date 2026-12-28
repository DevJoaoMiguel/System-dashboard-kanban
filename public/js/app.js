async function request(url, method, data) {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: data === undefined ? undefined : JSON.stringify(data) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Não foi possível concluir a operação.');
  return result;
}
function notifyError(error) {
  const message = error.message || 'Ocorreu um erro.';
  const toastElement = document.getElementById('appToast');
  if (!toastElement || !window.bootstrap) { console.error(message); return; }
  toastElement.querySelector('.toast-body').textContent = message;
  bootstrap.Toast.getOrCreateInstance(toastElement).show();
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const button = document.querySelector('.mobile-menu');
  const opened = sidebar?.classList.toggle('open');
  button?.setAttribute('aria-expanded', String(Boolean(opened)));
}

if (window.ideaFlowCharts) {
  const data = window.ideaFlowCharts;
  const evolution = document.getElementById('evolutionChart');
  if (evolution) new Chart(evolution, { type: 'line', data: { labels: data.months, datasets: [ { label: 'Criadas', data: data.created, borderColor: '#7164e8', backgroundColor: '#7164e822', tension: .35, fill: true }, { label: 'Concluídas', data: data.finished, borderColor: '#19a875', backgroundColor: '#19a87518', tension: .35, fill: true } ] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
  const categories = document.getElementById('categoryChart');
  if (categories) new Chart(categories, { type: 'doughnut', data: { labels: data.categories, datasets: [{ data: data.categoryValues, backgroundColor: ['#7164e8','#19a875','#f5a623','#3b82f6','#ef7185','#8b9bb4'] , borderWidth: 0 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend: { position: 'bottom' } } } });
}

if (window.ideaFlowBoard) {
  new Sortable(document.getElementById('kanbanBoard'), {
    draggable: '.kanban-column',
    handle: '.stage-drag-handle',
    animation: 180,
    direction: 'horizontal',
    ghostClass: 'stage-sortable-ghost',
    onEnd: async () => {
      const order = [...document.querySelectorAll('#kanbanBoard > .kanban-column')].map(column => Number(column.dataset.columnId));
      try { await request('/board/columns/order', 'POST', { order }); }
      catch (error) { notifyError(error); location.reload(); }
    }
  });
  document.querySelectorAll('.kanban-cards').forEach(container => new Sortable(container, {
    group: 'ideas', animation: 160, ghostClass: 'sortable-ghost',
    onEnd: async event => {
      const order = [...event.to.querySelectorAll('.idea-card')].map(card => Number(card.dataset.id));
      try { await request('/board/move', 'POST', { ideaId: Number(event.item.dataset.id), columnId: Number(event.to.dataset.columnId), order }); location.reload(); }
      catch (error) { notifyError(error); location.reload(); }
    }
  }));
  const search = document.getElementById('boardSearch');
  search?.addEventListener('input', () => { const term = search.value.toLowerCase(); document.querySelectorAll('.idea-card').forEach(card => card.style.display = card.textContent.toLowerCase().includes(term) ? '' : 'none'); });
  const stageModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('columnModal'));
  const deleteModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('deleteColumnModal'));
  document.getElementById('columnForm').addEventListener('submit', async event => {
    event.preventDefault();
    const id = document.getElementById('columnId').value;
    const payload = { name: document.getElementById('columnName').value, color: document.getElementById('columnColor').value, isDone: document.getElementById('columnDone').checked };
    const errorBox = document.getElementById('columnError');
    errorBox.textContent = '';
    try {
      await request(id ? `/board/columns/${id}` : '/board/columns', id ? 'PATCH' : 'POST', payload);
      stageModal.hide(); location.reload();
    } catch (error) { errorBox.textContent = error.message; }
  });
  document.getElementById('deleteColumnForm').addEventListener('submit', async event => {
    event.preventDefault();
    const id = document.getElementById('deleteColumnId').value;
    const errorBox = document.getElementById('deleteColumnError');
    errorBox.textContent = '';
    try {
      await request(`/board/columns/${id}/delete`, 'POST', { destinationId: document.getElementById('destinationColumn').value });
      deleteModal.hide(); location.reload();
    } catch (error) { errorBox.textContent = error.message; }
  });
  document.querySelectorAll('.edit-column').forEach(button => button.addEventListener('click', () => {
    document.getElementById('columnModalTitle').textContent = 'Configurar etapa';
    document.getElementById('columnId').value = button.dataset.id;
    document.getElementById('columnName').value = button.dataset.name;
    document.getElementById('columnColor').value = button.dataset.color;
    document.getElementById('columnDone').checked = button.dataset.done === 'true';
    document.getElementById('columnError').textContent = '';
    stageModal.show();
  }));
  document.querySelectorAll('.delete-column').forEach(button => button.addEventListener('click', () => {
    document.getElementById('deleteColumnId').value = button.dataset.id;
    document.getElementById('deleteColumnTitle').textContent = `Excluir “${button.dataset.name}”?`;
    document.getElementById('deleteColumnError').textContent = '';
    const destination = document.getElementById('destinationColumn');
    [...destination.options].forEach(option => { option.hidden = option.value === button.dataset.id; });
    destination.value = [...destination.options].find(option => !option.hidden)?.value || '';
    const empty = document.querySelector(`.kanban-cards[data-column-id="${button.dataset.id}"]`)?.children.length === 0;
    document.querySelector('.delete-warning').classList.toggle('d-none', empty);
    destination.closest('.mt-3').classList.toggle('d-none', empty);
    deleteModal.show();
  }));
}
if (window.ideaFlowPlanner) {
  const modalElement = document.getElementById('plannerModal');
  const plannerModal = bootstrap.Modal.getOrCreateInstance(modalElement);
  const dateInput = document.getElementById('plannerDate');
  const typeInput = document.getElementById('plannerType');
  const repeatWrap = document.getElementById('repeatWeeklyWrap');
  const localDateValue = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  function openPlannerModal(date = localDateValue(new Date())) {
    document.getElementById('plannerTitle').value = '';
    document.getElementById('plannerDetails').value = '';
    dateInput.value = date;
    typeInput.value = 'TASK';
    repeatWrap.classList.add('d-none');
    repeatWrap.querySelector('input').checked = true;
    plannerModal.show();
  }
  window.openPlannerModal = openPlannerModal;
  document.querySelectorAll('[data-add-date]').forEach(button => button.addEventListener('click', () => openPlannerModal(button.dataset.addDate)));
  typeInput.addEventListener('change', () => repeatWrap.classList.toggle('d-none', typeInput.value !== 'ROUTINE'));
  document.querySelectorAll('[data-planner-toggle]').forEach(button => button.addEventListener('click', async () => {
    const completed = button.dataset.completed !== 'true';
    try { await request(`/planner/${button.dataset.plannerToggle}`, 'PATCH', { completed, date: button.dataset.occurrenceDate }); location.reload(); }
    catch (error) { notifyError(error); }
  }));
}

if (window.ideaFlowRoutines) {
  const routineModalElement = document.getElementById('routineModal');
  const routineModal = bootstrap.Modal.getOrCreateInstance(routineModalElement);
  const dayChecks = [...document.querySelectorAll('.routine-day-option input')];
  const dayError = document.getElementById('routineDayError');
  function openRoutineModal(day) {
    document.getElementById('routineTitle').value = '';
    document.getElementById('routineDetails').value = '';
    dayChecks.forEach(input => { input.checked = day !== undefined && input.value === String(day); });
    if (dayError) dayError.textContent = '';
    routineModal.show();
  }
  window.openRoutineModal = openRoutineModal;
  routineModalElement.querySelector('form').addEventListener('submit', event => {
    if (dayChecks.some(input => input.checked)) return;
    event.preventDefault();
    if (dayError) dayError.textContent = 'Escolha pelo menos um dia para sua rotina.';
  });
  dayChecks.forEach(input => input.addEventListener('change', () => { if (dayError && dayChecks.some(day => day.checked)) dayError.textContent = ''; }));
}

const confirmModalElement = document.getElementById('confirmActionModal');
if (confirmModalElement && window.bootstrap) {
  const confirmModal = bootstrap.Modal.getOrCreateInstance(confirmModalElement);
  let pendingForm = null;
  document.addEventListener('submit', event => {
    const form = event.target.closest('form[data-confirm="true"]');
    if (!form || form.dataset.confirmed === 'true') return;
    event.preventDefault();
    pendingForm = form;
    document.getElementById('confirmActionTitle').textContent = form.dataset.confirmTitle || 'Tem certeza?';
    document.getElementById('confirmActionMessage').textContent = form.dataset.confirmMessage || 'Esta ação não poderá ser desfeita.';
    document.getElementById('confirmActionSubmit').innerHTML = `<i class="bi bi-exclamation-triangle"></i> ${form.dataset.confirmAction || 'Confirmar'}`;
    confirmModal.show();
  });
  document.getElementById('confirmActionSubmit').addEventListener('click', () => {
    if (!pendingForm) return;
    const form = pendingForm;
    pendingForm = null;
    form.dataset.confirmed = 'true';
    confirmModal.hide();
    form.requestSubmit();
  });
  confirmModalElement.addEventListener('hidden.bs.modal', () => { pendingForm = null; });
}

const reminderModalElement = document.getElementById('todayReminderModal');
if (reminderModalElement && window.bootstrap) {
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const key = `ideaflow-reminders-${document.body.dataset.userId}-${date}`;
  if (!sessionStorage.getItem(key)) {
    sessionStorage.setItem(key, 'shown');
    bootstrap.Modal.getOrCreateInstance(reminderModalElement).show();
  }
}

function openColumnModal() {
  document.getElementById('columnModalTitle').textContent = 'Criar etapa';
  document.getElementById('columnId').value = '';
  document.getElementById('columnName').value = '';
  document.getElementById('columnColor').value = getComputedStyle(document.body).getPropertyValue('--purple').trim() || '#7164e8';
  document.getElementById('columnDone').checked = false;
  document.getElementById('columnError').textContent = '';
  bootstrap.Modal.getOrCreateInstance(document.getElementById('columnModal')).show();
}
async function addTask(event) {
  event.preventDefault(); const input = document.getElementById('taskTitle');
  try { await request(`/ideas/${window.ideaId}/tasks`, 'POST', { title: input.value }); location.reload(); } catch (error) { notifyError(error); }
}
async function toggleTask(taskId, completed) {
  try { await request(`/ideas/${window.ideaId}/tasks/${taskId}`, 'PATCH', { completed }); location.reload(); } catch (error) { notifyError(error); }
}
async function addComment(event) {
  event.preventDefault(); const input = document.getElementById('commentContent');
  try { await request(`/ideas/${window.ideaId}/comments`, 'POST', { content: input.value }); location.reload(); } catch (error) { notifyError(error); }
}
