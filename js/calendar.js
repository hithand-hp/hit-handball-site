const calendarDays = document.getElementById("calendar-days");
const calendarMonthLabel = document.getElementById("calendar-month");
const calendarAgendaTitle = document.getElementById("calendar-agenda-title");
const calendarAgendaList = document.getElementById("calendar-agenda-list");
const calendarStatus = document.getElementById("calendar-status");
const calendarClearFilter = document.getElementById("calendar-clear-filter");
const calendarSaveImageButton = document.getElementById("calendar-save-image");
const calendarURLParams = new URLSearchParams(window.location.search);
const requestedMonth = calendarURLParams.get("month") || "";
const requestedDate = toJstDateString(calendarURLParams.get("date"));
const parsedRequestedMonth = /^\d{4}-\d{2}$/.test(requestedMonth)
    ? parseCalendarDate(`${requestedMonth}-01`)
    : null;
const parsedRequestedDate = parseCalendarDate(requestedDate);
const calendarMonthDate = parsedRequestedMonth || parsedRequestedDate
    ? new Date(
        (parsedRequestedMonth || parsedRequestedDate).getFullYear(),
        (parsedRequestedMonth || parsedRequestedDate).getMonth(),
        1,
    )
    : new Date(new Date().getFullYear(), new Date().getMonth(), 1);

let calendarEvents = [];
let selectedCalendarDate = parsedRequestedDate
    && parsedRequestedDate.getFullYear() === calendarMonthDate.getFullYear()
    && parsedRequestedDate.getMonth() === calendarMonthDate.getMonth()
    ? formatCalendarDate(parsedRequestedDate)
    : "";
let calendarHasLoaded = false;

function escapeCalendarHTML(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function getCalendarTypeClass(type) {
    const classes = {
        "通常練習": "practice",
        "練習試合": "scrimmage",
        "公式戦": "official",
        "その他": "other"
    };
    return classes[type] || "other";
}

function getCalendarEventsForMonth() {
    const monthKey = `${calendarMonthDate.getFullYear()}-${String(calendarMonthDate.getMonth() + 1).padStart(2, "0")}`;
    return calendarEvents
        .filter((event) => event.dateKey.startsWith(monthKey))
        .sort((first, second) => {
            const dateOrder = first.dateKey.localeCompare(second.dateKey);
            return dateOrder || String(first.startTime || "").localeCompare(String(second.startTime || ""));
        });
}

function formatEventTime(event) {
    const startTime = String(event.startTime || "").trim();
    const endTime = String(event.endTime || "").trim();
    if (startTime && endTime) return `${startTime} - ${endTime}`;
    return startTime || endTime || "時間未定";
}

function hasCalendarScore(value) {
    return value !== undefined && value !== null && String(value).trim() !== ""
        && Number.isFinite(Number(value));
}

function parseCalendarDate(value) {
    const normalized = toJstDateString(value);
    const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (Number.isNaN(date.getTime())
        || date.getFullYear() !== Number(match[1])
        || date.getMonth() !== Number(match[2]) - 1
        || date.getDate() !== Number(match[3])) return null;
    return date;
}

function formatCalendarDate(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getCalendarMonthKey() {
    return `${calendarMonthDate.getFullYear()}-${String(calendarMonthDate.getMonth() + 1).padStart(2, "0")}`;
}

function syncCalendarMonthURL(clearEventLink = false) {
    const url = new URL(window.location.href);
    url.searchParams.set("month", getCalendarMonthKey());
    if (clearEventLink) {
        url.searchParams.delete("event");
        url.searchParams.delete("date");
    }
    window.history.replaceState(window.history.state, "", url);
}

function getCalendarRepeatDays(value) {
    const values = Array.isArray(value) ? value : String(value || "").split(/[、,]/);
    return new Set(values.map((day) => String(day || "").trim()).filter((day) => ["日", "月", "火", "水", "木", "金", "土"].includes(day)));
}

function getCalendarExcludedDates(value) {
    const values = Array.isArray(value) ? value : String(value || "").split(/[、,]/);
    return new Set(values.map((date) => toJstDateString(String(date || "").trim())).filter(Boolean));
}

function expandCalendarEvents(events) {
    const expanded = [];
    (Array.isArray(events) ? events : []).forEach((event) => {
        const startDate = parseCalendarDate(event.dateKey);
        if (!startDate) return;
        const repeatDays = getCalendarRepeatDays(event.repeatDays);
        if (!repeatDays.size) {
            expanded.push({ ...event, occurrenceDateKey: event.dateKey });
            return;
        }

        const configuredEndDate = parseCalendarDate(event.repeatEndDateKey || event.repeatEndDate);
        const endDate = configuredEndDate || new Date(startDate);
        if (!configuredEndDate) endDate.setDate(endDate.getDate() + 90);
        if (endDate < startDate) return;
        const excludedDates = getCalendarExcludedDates(event.excludeDates);
        for (const date = new Date(startDate); date <= endDate; date.setDate(date.getDate() + 1)) {
            const dateKey = formatCalendarDate(date);
            const weekday = ["日", "月", "火", "水", "木", "金", "土"][date.getDay()];
            if (!repeatDays.has(weekday) || excludedDates.has(dateKey)) continue;
            expanded.push({ ...event, dateKey, occurrenceDateKey: dateKey });
        }
    });
    return expanded;
}

function renderCalendarGrid(monthEvents) {
    const year = calendarMonthDate.getFullYear();
    const month = calendarMonthDate.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const dayCount = new Date(year, month + 1, 0).getDate();
    const eventsByDate = new Map();

    monthEvents.forEach((event) => {
        const events = eventsByDate.get(event.dateKey) || [];
                events.push(event);
        eventsByDate.set(event.dateKey, events);
    });

    calendarDays.innerHTML = "";
    for (let blank = 0; blank < firstWeekday; blank += 1) {
        const emptyCell = document.createElement("span");
        emptyCell.className = "calendar-day is-empty";
        emptyCell.setAttribute("aria-hidden", "true");
        calendarDays.appendChild(emptyCell);
    }

    for (let day = 1; day <= dayCount; day += 1) {
        const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const dayEvents = eventsByDate.get(dateKey) || [];
        const button = document.createElement("button");
        button.type = "button";
        button.className = `calendar-day${selectedCalendarDate === dateKey ? " is-selected" : ""}`;
        button.dataset.date = dateKey;
        const eventLabels = dayEvents.map((event) => event.title?.trim() || event.type || "予定");
        button.setAttribute("aria-label", `${month + 1}月${day}日${eventLabels.length ? `、${eventLabels.join("、")}` : "、予定なし"}`);
        button.setAttribute("aria-pressed", String(selectedCalendarDate === dateKey));

        const previews = dayEvents.slice(0, 2).map((event) => {
            const typeClass = getCalendarTypeClass(event.type);
            const label = event.title?.trim() || event.type || "予定";
            return `
                <span class="calendar-day-event ${typeClass}" title="${escapeCalendarHTML(label)}">
                    <i class="calendar-dot ${typeClass}" aria-hidden="true"></i>
                    <span class="calendar-day-event-label">${escapeCalendarHTML(label)}</span>
                </span>
            `;
        }).join("");
        const overflow = dayEvents.length > 2 ? `<span class="calendar-day-more">+${dayEvents.length - 2}件</span>` : "";

        button.innerHTML = `<span class="calendar-day-number">${day}</span><span class="calendar-day-events">${previews}${overflow}</span>`;
        calendarDays.appendChild(button);
    }

    calendarDays.querySelectorAll(".calendar-day[data-date]").forEach((button) => {
        button.addEventListener("click", () => {
            selectedCalendarDate = selectedCalendarDate === button.dataset.date ? "" : button.dataset.date;
            renderCalendar();
        });
    });
}

function renderAgenda(monthEvents) {
    const visibleEvents = selectedCalendarDate
        ? monthEvents.filter((event) => event.dateKey === selectedCalendarDate)
        : monthEvents;

    calendarAgendaTitle.textContent = selectedCalendarDate
        ? `${Number(selectedCalendarDate.slice(5, 7))}月${Number(selectedCalendarDate.slice(8, 10))}日の予定`
        : `${calendarMonthDate.getMonth() + 1}月の予定`;
    calendarClearFilter.hidden = !selectedCalendarDate;

    if (!calendarHasLoaded) {
        calendarAgendaList.innerHTML = "";
        return;
    }

    if (!visibleEvents.length) {
        calendarAgendaList.innerHTML = `<p class="calendar-empty">${selectedCalendarDate ? "この日の予定はありません。" : "この月の予定はありません。"}</p>`;
        return;
    }

    calendarAgendaList.innerHTML = visibleEvents.map((event) => {
        const eventType = event.type || "その他";
        const date = event.dateKey.split("-").map(Number);
        const matchResultLabels = { WIN: "勝利", LOSE: "敗北", DRAW: "引き分け", "試合前": "試合前" };
        const hasScore = hasCalendarScore(event.ourScore) && hasCalendarScore(event.opponentScore);
        const score = hasScore ? `スコア：${Number(event.ourScore)} - ${Number(event.opponentScore)}` : "";
        const result = matchResultLabels[event.matchResult] || event.matchResult || "";
        const details = [event.location, event.opponent ? `対戦相手：${event.opponent}` : "", score, result ? `試合結果：${result}` : "", event.description]
            .filter(Boolean)
            .map((detail) => `<p>${escapeCalendarHTML(detail).replaceAll("\n", "<br>")}</p>`)
            .join("");

        return `
            <article class="calendar-event ${getCalendarTypeClass(event.type)}">
                <div class="calendar-event-date">
                    <strong>${date[1]}/${date[2]}</strong>
                    <span>${escapeCalendarHTML(formatEventTime(event))}</span>
                </div>
                <div class="calendar-event-content">
                    <span class="calendar-event-type">${escapeCalendarHTML(eventType)}</span>
                    <h4>${escapeCalendarHTML(event.title || eventType)}</h4>
                    ${details}
                </div>
            </article>
        `;
    }).join("");
}

function renderCalendar() {
    const year = calendarMonthDate.getFullYear();
    const month = calendarMonthDate.getMonth();
    calendarMonthLabel.textContent = `${year}年${month + 1}月`;

    if (selectedCalendarDate && !selectedCalendarDate.startsWith(`${year}-${String(month + 1).padStart(2, "0")}`)) {
        selectedCalendarDate = "";
    }

    const monthEvents = getCalendarEventsForMonth();
    renderCalendarGrid(monthEvents);
    renderAgenda(monthEvents);
}

document.getElementById("calendar-previous").addEventListener("click", () => {
    calendarMonthDate.setMonth(calendarMonthDate.getMonth() - 1);
    selectedCalendarDate = "";
    syncCalendarMonthURL(true);
    renderCalendar();
});

document.getElementById("calendar-next").addEventListener("click", () => {
    calendarMonthDate.setMonth(calendarMonthDate.getMonth() + 1);
    selectedCalendarDate = "";
    syncCalendarMonthURL(true);
    renderCalendar();
});

calendarClearFilter.addEventListener("click", () => {
    selectedCalendarDate = "";
    renderCalendar();
});

document.getElementById("calendar-copy-month-url")?.addEventListener("click", (event) => {
    const button = event.currentTarget;
    copyShareURL("month", getCalendarMonthKey(), button);
});

document.getElementById("calendar-save-image")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const exportArea = document.getElementById("calendar-export-area");
    if (!exportArea || typeof window.html2canvas !== "function") {
        button.textContent = "画像を作成できません。再読み込みしてください。";
        return;
    }

    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = "画像を作成中…";
    try {
        if (document.fonts?.ready) await document.fonts.ready;
        const canvas = await window.html2canvas(exportArea, {
            backgroundColor: "#ffffff",
            scale: Math.min(2, window.devicePixelRatio || 1),
            useCORS: true,
            logging: false,
            onclone: (clonedDocument) => {
                const unclippedSelectors = [
                    ".calendar-day",
                    ".calendar-day-number",
                    ".calendar-day-events",
                    ".calendar-day-event",
                    ".calendar-day-event-label",
                ];
                clonedDocument.querySelectorAll(unclippedSelectors.join(", ")).forEach((element) => {
                    element.style.setProperty("overflow", "visible", "important");
                    element.style.setProperty("height", "auto", "important");
                    element.style.setProperty("max-height", "none", "important");
                });

                clonedDocument.querySelectorAll(".calendar-day-event").forEach((badge) => {
                    badge.style.setProperty("display", "inline-flex", "important");
                    badge.style.setProperty("align-items", "center", "important");
                    badge.style.setProperty("line-height", "1.4", "important");
                    badge.style.setProperty("padding", "2px 4px", "important");
                    badge.style.setProperty("white-space", "normal", "important");
                    badge.style.setProperty("text-overflow", "clip", "important");
                });

                clonedDocument.querySelectorAll(".calendar-day-event-label").forEach((label) => {
                    label.style.setProperty("white-space", "normal", "important");
                    label.style.setProperty("text-overflow", "clip", "important");
                    label.style.setProperty("line-height", "1.4", "important");
                    label.style.setProperty("overflow-wrap", "anywhere", "important");
                });

                clonedDocument.querySelectorAll(".calendar-day-event .calendar-dot").forEach((dot) => {
                    dot.style.setProperty("display", "inline-block", "important");
                    dot.style.setProperty("flex", "0 0 auto", "important");
                    dot.style.setProperty("align-self", "center", "important");
                    dot.style.setProperty("vertical-align", "middle", "important");
                });
            }
        });
        const download = document.createElement("a");
        download.download = `hit-handball-schedule-${getCalendarMonthKey()}.png`;
        download.href = canvas.toDataURL("image/png");
        download.click();
        button.textContent = "画像を保存しました！";
        window.setTimeout(() => { button.textContent = originalText; }, 1800);
    } catch (error) {
        console.error("[calendar image export]", error);
        button.textContent = "画像を作成できませんでした";
        window.setTimeout(() => { button.textContent = originalText; }, 2200);
    } finally {
        button.disabled = false;
    }
});

renderCalendar();

if (typeof isConfigured === "function" && isConfigured() && typeof fetchCMSList === "function") {
    fetchCMSList(MICROCMS_CALENDAR_API_NAME, 100)
        .then((events) => {
            const monthlyScheduleImage = events.find((event) => getCMSImageURL(event.monthlyScheduleImage))?.monthlyScheduleImage;
            if (monthlyScheduleImage && typeof renderMonthlyScheduleImage === "function") {
                renderMonthlyScheduleImage(monthlyScheduleImage, "calendar");
            }
            calendarEvents = expandCalendarEvents(events
                .map(normalizeCalendarEvent)
                .filter((event) => event.dateKey));
            calendarHasLoaded = true;
            if (calendarSaveImageButton) calendarSaveImageButton.disabled = false;
            calendarStatus.hidden = true;
            renderCalendar();
        })
        .catch((error) => {
            console.error("[microCMS calendar]", error);
            calendarStatus.textContent = "予定を読み込めませんでした。時間をおいて再度ご確認ください。";
        });
} else {
    calendarHasLoaded = true;
    if (calendarSaveImageButton) calendarSaveImageButton.disabled = false;
    calendarStatus.textContent = "カレンダーは準備中です。";
    renderCalendar();
}
