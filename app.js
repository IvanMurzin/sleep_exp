(() => {
  "use strict";

  const STORAGE_KEY = "calmMornings.v1";
  const DAY_MS = 86_400_000;
  const TOTAL_DAYS = 14;
  const GOAL = 10;
  const INITIAL_START_DATE = "2026-07-30";

  const elements = {
    welcomeView: document.querySelector("#welcomeView"),
    trackerView: document.querySelector("#trackerView"),
    startButton: document.querySelector("#startButton"),
    successCount: document.querySelector("#successCount"),
    progressTrack: document.querySelector("#progressTrack"),
    progressFill: document.querySelector("#progressFill"),
    currentDayLabel: document.querySelector("#currentDayLabel"),
    motivationText: document.querySelector("#motivationText"),
    morningCard: document.querySelector("#morningCard"),
    morningForm: document.querySelector("#morningForm"),
    wakeTime: document.querySelector("#wakeTime"),
    energyButtons: document.querySelector("#energyButtons"),
    recoveryButton: document.querySelector("#recoveryButton"),
    travelButton: document.querySelector("#travelButton"),
    daysSection: document.querySelector("#daysSection"),
    daysGrid: document.querySelector("#daysGrid"),
    dateRange: document.querySelector("#dateRange"),
    averageEnergy: document.querySelector("#averageEnergy"),
    finalCard: document.querySelector("#finalCard"),
    finalTitle: document.querySelector("#finalTitle"),
    finalText: document.querySelector("#finalText"),
    summaryGrid: document.querySelector("#summaryGrid"),
    newExperimentButton: document.querySelector("#newExperimentButton"),
    viewDaysButton: document.querySelector("#viewDaysButton"),
    historySection: document.querySelector("#historySection"),
    historyList: document.querySelector("#historyList"),
    menuButton: document.querySelector("#menuButton"),
    menuPopover: document.querySelector("#menuPopover"),
    exportButton: document.querySelector("#exportButton"),
    importButton: document.querySelector("#importButton"),
    importInput: document.querySelector("#importInput"),
    resetButton: document.querySelector("#resetButton"),
    editDialog: document.querySelector("#editDialog"),
    editForm: document.querySelector("#editForm"),
    editDayLabel: document.querySelector("#editDayLabel"),
    editDateLabel: document.querySelector("#editDateLabel"),
    editTimeField: document.querySelector("#editTimeField"),
    editWakeTime: document.querySelector("#editWakeTime"),
    editEnergyButtons: document.querySelector("#editEnergyButtons"),
    closeDialogButton: document.querySelector("#closeDialogButton"),
    toast: document.querySelector("#toast"),
  };

  let state = loadState();
  let selectedEnergy = null;
  let editEnergy = null;
  let editingDayIndex = null;
  let editStatus = "time";
  let toastTimer;

  function emptyState() {
    return { version: 1, active: null, history: [] };
  }

  function localDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function dateFromKey(key) {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year, month - 1, day, 12);
  }

  function addDays(key, amount) {
    const date = dateFromKey(key);
    date.setDate(date.getDate() + amount);
    return localDateKey(date);
  }

  function dayDifference(fromKey, toKey) {
    const from = dateFromKey(fromKey);
    const to = dateFromKey(toKey);
    return Math.round(
      (Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) -
        Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) /
        DAY_MS,
    );
  }

  function createExperiment(startDate = localDateKey()) {
    return {
      id: `${startDate}-${Date.now()}`,
      startDate,
      days: Array.from({ length: TOTAL_DAYS }, (_, index) => ({
        date: addDays(startDate, index),
        status: "empty",
        time: null,
        energy: null,
      })),
      archivedAt: null,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      const parsed = JSON.parse(raw);
      if (!validateData(parsed)) return emptyState();
      const migrated = migrateInitialStartDate(parsed);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    } catch {
      return emptyState();
    }
  }

  function migrateInitialStartDate(data) {
    if (!data.active || data.active.startDate !== "2026-07-29") return data;

    data.active.startDate = INITIAL_START_DATE;
    data.active.days.forEach((day, index) => {
      day.date = addDays(INITIAL_START_DATE, index);
    });
    return data;
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function isTime(value) {
    if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) return false;
    const [hours, minutes] = value.split(":").map(Number);
    return hours >= 0 && hours < 24 && minutes >= 0 && minutes < 60;
  }

  function isDateKey(value) {
    return (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      localDateKey(dateFromKey(value)) === value
    );
  }

  function validDay(day, expectedDate) {
    const validStatuses = ["empty", "success", "outside", "recovery", "travel"];
    if (!day || day.date !== expectedDate || !validStatuses.includes(day.status)) return false;
    const hasTimedStatus = ["success", "outside"].includes(day.status);
    if (hasTimedStatus && !isTime(day.time)) return false;
    if (!hasTimedStatus && day.time !== null) return false;
    if (day.status === "success" && !timeIsSuccessful(day.time)) return false;
    if (day.status === "outside" && timeIsSuccessful(day.time)) return false;
    if (day.status === "empty" && day.energy !== null) return false;
    if (day.energy !== null && (!Number.isInteger(day.energy) || day.energy < 1 || day.energy > 5)) {
      return false;
    }
    return true;
  }

  function validExperiment(experiment) {
    if (!experiment || typeof experiment.id !== "string") return false;
    if (!isDateKey(experiment.startDate)) return false;
    if (!Array.isArray(experiment.days) || experiment.days.length !== TOTAL_DAYS) return false;
    return experiment.days.every((day, index) => validDay(day, addDays(experiment.startDate, index)));
  }

  function validateData(data) {
    if (!data || data.version !== 1 || !Array.isArray(data.history)) return false;
    if (data.active !== null && !validExperiment(data.active)) return false;
    return data.history.every(validExperiment);
  }

  function timeIsSuccessful(time) {
    const [hours, minutes] = time.split(":").map(Number);
    const totalMinutes = hours * 60 + minutes;
    return totalMinutes >= 540 && totalMinutes <= 600;
  }

  function countByStatus(experiment, status) {
    return experiment.days.filter((day) => day.status === status).length;
  }

  function currentIndex(experiment) {
    return dayDifference(experiment.startDate, localDateKey());
  }

  function isFinished(experiment) {
    return countByStatus(experiment, "success") >= GOAL || currentIndex(experiment) >= TOTAL_DAYS;
  }

  function cloneExperiment(experiment) {
    return JSON.parse(JSON.stringify(experiment));
  }

  function archiveCopy(experiment) {
    return { ...cloneExperiment(experiment), archivedAt: new Date().toISOString() };
  }

  function syncFinishedExperiment() {
    const experiment = state.active;
    if (!experiment) return;
    const historyIndex = state.history.findIndex((item) => item.id === experiment.id);

    if (!isFinished(experiment) && historyIndex >= 0) {
      state.history.splice(historyIndex, 1);
      saveState();
      return;
    }

    if (!isFinished(experiment)) return;
    if (historyIndex < 0) {
      state.history.unshift(archiveCopy(experiment));
      saveState();
      return;
    }

    const archived = state.history[historyIndex];
    if (JSON.stringify(archived.days) !== JSON.stringify(experiment.days)) {
      state.history[historyIndex] = {
        ...cloneExperiment(experiment),
        archivedAt: archived.archivedAt || new Date().toISOString(),
      };
      saveState();
    }
  }

  function currentTime() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  }

  function formatShortDate(key) {
    return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" })
      .format(dateFromKey(key))
      .replace(".", "");
  }

  function formatLongDate(key) {
    return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" }).format(
      dateFromKey(key),
    );
  }

  function formatRange(experiment) {
    const formatter = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" });
    return `${formatter.format(dateFromKey(experiment.startDate))} — ${formatter.format(
      dateFromKey(addDays(experiment.startDate, TOTAL_DAYS - 1)),
    )}`.replaceAll(".", "");
  }

  function average(values) {
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  }

  function averageWakeTime(experiment) {
    const times = experiment.days
      .filter((day) => isTime(day.time))
      .map((day) => {
        const [hours, minutes] = day.time.split(":").map(Number);
        return hours * 60 + minutes;
      });
    const mean = average(times);
    if (mean === null) return "—";
    const rounded = Math.round(mean);
    return `${String(Math.floor(rounded / 60) % 24).padStart(2, "0")}:${String(
      rounded % 60,
    ).padStart(2, "0")}`;
  }

  function motivationFor(count) {
    if (count === 0) return "Отметь первый день.";
    if (count <= 2) return "Старт зафиксирован.";
    if (count <= 4) return "Прогресс набирается.";
    if (count <= 7) return "Пройдена большая часть цели.";
    if (count === 8) return "До цели осталось 2 подъёма.";
    if (count === 9) return "До цели остался 1 подъём.";
    return "Цель достигнута.";
  }

  function dayPresentation(day, relation) {
    if (day.status === "success") {
      return { className: "success", icon: "✓", value: day.time, label: "в целевом окне" };
    }
    if (day.status === "outside") {
      return { className: "outside", icon: "•", value: day.time, label: "подъём вне окна" };
    }
    if (day.status === "recovery") {
      return { className: "recovery", icon: "☾", value: "Отдых", label: "восстановление" };
    }
    if (day.status === "travel") {
      return { className: "travel", icon: "✈", value: "В пути", label: "путешествие" };
    }
    if (relation === "future") {
      return { className: "future", icon: "", value: "Скоро", label: "будущий день" };
    }
    return { className: "past-empty", icon: "○", value: "Не заполнен", label: "не заполнен" };
  }

  function render() {
    const experiment = state.active;
    elements.welcomeView.hidden = Boolean(experiment);
    elements.trackerView.hidden = !experiment;
    if (!experiment) return;

    syncFinishedExperiment();

    const todayIndex = currentIndex(experiment);
    const successCount = countByStatus(experiment, "success");
    const finished = isFinished(experiment);
    const today = experiment.days[todayIndex];
    const todayCanBeFilled =
      !finished && todayIndex >= 0 && todayIndex < TOTAL_DAYS && today.status === "empty";

    elements.successCount.textContent = successCount;
    elements.progressFill.style.width = `${Math.min(successCount / GOAL, 1) * 100}%`;
    elements.progressTrack.setAttribute("aria-valuenow", String(successCount));
    elements.motivationText.textContent =
      todayIndex < 0
        ? `Эксперимент начнётся ${formatLongDate(experiment.startDate)}.`
        : motivationFor(successCount);
    elements.currentDayLabel.textContent =
      todayIndex < 0
        ? `Начало ${formatLongDate(experiment.startDate)}`
        : todayIndex >= TOTAL_DAYS
        ? "14 дней завершены"
        : `День ${Math.max(1, todayIndex + 1)} из ${TOTAL_DAYS}`;
    elements.morningCard.hidden = !todayCanBeFilled;
    elements.finalCard.hidden = !finished;
    elements.dateRange.textContent = formatRange(experiment);

    renderDays(experiment, todayIndex);
    renderEnergy(experiment);
    renderHistory();

    if (finished) renderFinal(experiment);
  }

  function renderDays(experiment, todayIndex) {
    elements.daysGrid.replaceChildren();

    experiment.days.forEach((day, index) => {
      const relation = index > todayIndex ? "future" : index === todayIndex ? "today" : "past";
      const presentation = dayPresentation(day, relation);
      const canEdit = relation !== "future";
      const cell = document.createElement(canEdit ? "button" : "div");
      if (canEdit) cell.type = "button";
      cell.className = `day-cell day-cell--${presentation.className}${
        relation === "today" ? " day-cell--today" : ""
      }`;
      cell.setAttribute(
        "aria-label",
        `День ${index + 1}, ${formatLongDate(day.date)}, ${presentation.label}${
          day.time ? `, ${day.time}` : ""
        }${canEdit ? ". Нажмите, чтобы изменить" : ""}`,
      );
      cell.innerHTML = `
        <span class="day-cell__top">
          <span class="day-cell__number">ДЕНЬ ${index + 1}</span>
          <span class="day-cell__icon" aria-hidden="true">${presentation.icon}</span>
        </span>
        <span class="day-cell__date">${formatShortDate(day.date)}</span>
        <span class="day-cell__value">${presentation.value}</span>
      `;
      if (canEdit) cell.addEventListener("click", () => openEditDialog(index));
      elements.daysGrid.append(cell);
    });
  }

  function renderEnergy(experiment) {
    const energies = experiment.days
      .map((day) => day.energy)
      .filter((value) => typeof value === "number");
    elements.averageEnergy.hidden = energies.length < 2;
    if (energies.length >= 2) {
      elements.averageEnergy.querySelector("strong").textContent = average(energies).toFixed(1);
    }
  }

  function renderFinal(experiment) {
    const successCount = countByStatus(experiment, "success");
    const energyValues = experiment.days
      .map((day) => day.energy)
      .filter((value) => typeof value === "number");
    const reachedGoal = successCount >= GOAL;

    elements.finalTitle.textContent = reachedGoal ? "Цель достигнута" : "14 дней завершены";
    elements.finalText.textContent = reachedGoal
      ? "10 подъёмов в целевом окне зафиксированы."
      : `Результат: ${successCount} из ${GOAL} подъёмов в целевом окне.`;

    const summaries = [
      ["В целевом окне", successCount],
      ["Вне окна", countByStatus(experiment, "outside")],
      ["Восстановление", countByStatus(experiment, "recovery")],
      ["Путешествия", countByStatus(experiment, "travel")],
      ["Средний подъём", averageWakeTime(experiment)],
    ];
    if (energyValues.length) summaries.push(["Средняя энергия", `${average(energyValues).toFixed(1)} / 5`]);

    elements.summaryGrid.innerHTML = summaries
      .map(
        ([label, value]) =>
          `<div class="summary-item"><span>${label}</span><strong>${value}</strong></div>`,
      )
      .join("");
  }

  function renderHistory() {
    elements.historySection.hidden = state.history.length === 0;
    elements.historyList.replaceChildren();

    state.history.forEach((experiment) => {
      const item = document.createElement("div");
      item.className = "history-item";
      item.innerHTML = `
        <div>
          <p>${formatRange(experiment)}</p>
          <span>${countByStatus(experiment, "success") >= GOAL ? "Цель достигнута" : "14 дней завершены"}</span>
        </div>
        <strong>${countByStatus(experiment, "success")} / 10</strong>
      `;
      elements.historyList.append(item);
    });
  }

  function selectEnergy(container, value) {
    container.querySelectorAll("[data-energy]").forEach((button) => {
      const selected = Number(button.dataset.energy) === value;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  function saveToday(status, time = null) {
    const experiment = state.active;
    const index = currentIndex(experiment);
    if (index < 0 || index >= TOTAL_DAYS || isFinished(experiment)) return;

    experiment.days[index] = {
      ...experiment.days[index],
      status,
      time: ["success", "outside"].includes(status) ? time : null,
      energy: selectedEnergy,
    };
    saveState();

    const messages = {
      success: "Подъём засчитан.",
      outside: "Время сохранено.",
      recovery: "День отмечен как восстановление.",
      travel: "День отмечен как путешествие.",
    };

    elements.morningCard.classList.remove("is-celebrating");
    void elements.morningCard.offsetWidth;
    elements.morningCard.classList.add("is-celebrating");
    showToast(messages[status]);
    selectedEnergy = null;
    selectEnergy(elements.energyButtons, null);
    render();
  }

  function openEditDialog(index) {
    const experiment = state.active;
    const day = experiment.days[index];
    editingDayIndex = index;
    editStatus = ["success", "outside"].includes(day.status) ? "time" : day.status;
    editEnergy = day.energy;

    elements.editDayLabel.textContent = `день ${index + 1} из ${TOTAL_DAYS}`;
    elements.editDateLabel.textContent = formatLongDate(day.date);
    elements.editWakeTime.value = day.time || currentTime();
    updateEditStatus();
    selectEnergy(elements.editEnergyButtons, editEnergy);
    elements.editDialog.showModal();
  }

  function updateEditStatus() {
    elements.editDialog.querySelectorAll("[data-status]").forEach((button) => {
      const selected = button.dataset.status === editStatus;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-checked", String(selected));
    });
    elements.editTimeField.hidden = editStatus !== "time";
  }

  function saveEditedDay() {
    if (editingDayIndex === null) return;
    const day = state.active.days[editingDayIndex];

    if (editStatus === "time") {
      const time = elements.editWakeTime.value;
      if (!isTime(time)) {
        showToast("Укажи время подъёма.");
        return;
      }
      day.status = timeIsSuccessful(time) ? "success" : "outside";
      day.time = time;
      day.energy = editEnergy;
    } else if (editStatus === "empty") {
      day.status = "empty";
      day.time = null;
      day.energy = null;
    } else {
      day.status = editStatus;
      day.time = null;
      day.energy = editEnergy;
    }

    saveState();
    elements.editDialog.close();
    showToast("День обновлён.");
    render();
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => elements.toast.classList.remove("is-visible"), 2800);
  }

  function closeMenu() {
    elements.menuPopover.hidden = true;
    elements.menuButton.setAttribute("aria-expanded", "false");
  }

  function startNewExperiment() {
    if (!window.confirm("Начать новый эксперимент? Текущий результат сохранится в истории.")) return;
    if (state.active && !state.history.some((item) => item.id === state.active.id)) {
      state.history.unshift(archiveCopy(state.active));
    }
    state.active = createExperiment();
    saveState();
    elements.wakeTime.value = currentTime();
    window.scrollTo({ top: 0, behavior: "smooth" });
    render();
    showToast("Новый эксперимент начался.");
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `podyom-10-iz-14-${localDateKey()}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    closeMenu();
    showToast("Резервная копия скачана.");
  }

  async function importData(file) {
    try {
      if (!file || file.size > 2_000_000) throw new Error();
      const parsed = JSON.parse(await file.text());
      if (!validateData(parsed)) throw new Error();
      if (!window.confirm("Заменить текущие данные содержимым резервной копии?")) return;
      state = parsed;
      saveState();
      render();
      showToast("Данные восстановлены.");
    } catch {
      showToast("Не удалось импортировать: файл некорректен.");
    } finally {
      elements.importInput.value = "";
    }
  }

  elements.startButton.addEventListener("click", () => {
    const startDate = localDateKey() < INITIAL_START_DATE ? INITIAL_START_DATE : localDateKey();
    state.active = createExperiment(startDate);
    saveState();
    elements.wakeTime.value = currentTime();
    render();
  });

  elements.morningForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const time = elements.wakeTime.value;
    if (!isTime(time)) return;
    saveToday(timeIsSuccessful(time) ? "success" : "outside", time);
  });

  elements.energyButtons.addEventListener("click", (event) => {
    const button = event.target.closest("[data-energy]");
    if (!button) return;
    const value = Number(button.dataset.energy);
    selectedEnergy = selectedEnergy === value ? null : value;
    selectEnergy(elements.energyButtons, selectedEnergy);
  });

  elements.recoveryButton.addEventListener("click", () => saveToday("recovery"));
  elements.travelButton.addEventListener("click", () => saveToday("travel"));

  elements.menuButton.addEventListener("click", () => {
    const willOpen = elements.menuPopover.hidden;
    elements.menuPopover.hidden = !willOpen;
    elements.menuButton.setAttribute("aria-expanded", String(willOpen));
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".menu-wrap")) closeMenu();
  });

  elements.exportButton.addEventListener("click", exportData);
  elements.importButton.addEventListener("click", () => {
    closeMenu();
    elements.importInput.click();
  });
  elements.importInput.addEventListener("change", () => importData(elements.importInput.files[0]));

  elements.resetButton.addEventListener("click", () => {
    closeMenu();
    if (!window.confirm("Сбросить все данные и историю? Это действие нельзя отменить.")) return;
    state = emptyState();
    localStorage.removeItem(STORAGE_KEY);
    render();
    showToast("Все данные сброшены.");
  });

  elements.editDialog.querySelector(".status-options").addEventListener("click", (event) => {
    const button = event.target.closest("[data-status]");
    if (!button) return;
    editStatus = button.dataset.status;
    updateEditStatus();
  });

  elements.editEnergyButtons.addEventListener("click", (event) => {
    const button = event.target.closest("[data-energy]");
    if (!button) return;
    const value = Number(button.dataset.energy);
    editEnergy = editEnergy === value ? null : value;
    selectEnergy(elements.editEnergyButtons, editEnergy);
  });

  elements.editForm.addEventListener("submit", (event) => {
    event.preventDefault();
    saveEditedDay();
  });

  elements.closeDialogButton.addEventListener("click", () => elements.editDialog.close());
  elements.editDialog.addEventListener("click", (event) => {
    if (event.target === elements.editDialog) elements.editDialog.close();
  });

  elements.newExperimentButton.addEventListener("click", startNewExperiment);
  elements.viewDaysButton.addEventListener("click", () =>
    elements.daysSection.scrollIntoView({ behavior: "smooth", block: "start" }),
  );

  elements.wakeTime.value = currentTime();
  selectEnergy(elements.energyButtons, null);
  render();
})();
