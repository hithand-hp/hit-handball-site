const upcomingMatchesContainer = document.getElementById("upcoming-matches");
const upcomingMatchesStatus = document.getElementById("upcoming-matches-status");
const matchResultsContainer = document.getElementById("match-results");
const matchResultsStatus = document.getElementById("match-results-status");
const matchEventTypes = new Set(["公式戦", "練習試合"]);
const matchMonthNames = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const requestedMatchId = new URLSearchParams(window.location.search).get("match");

function addMatchShareButton(item, event) {
    if (!event.id) return;
    item.dataset.matchId = String(event.id);
    const button = createMatchElement("button", "share-link-button", "URLをコピー");
    button.type = "button";
    button.addEventListener("click", () => copyShareURL("match", event.id, button));
    const content = item.querySelector(".match-content, .result-content");
    content?.appendChild(button);
}

function revealRequestedMatch() {
    if (!requestedMatchId) return;
    const card = [...document.querySelectorAll("[data-match-id]")]
        .find((item) => item.dataset.matchId === requestedMatchId);
    if (!card) return;
    const toggle = card.querySelector(".result-stats-toggle");
    if (toggle?.getAttribute("aria-expanded") !== "true") toggle?.click();
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.classList.add("is-share-highlight");
    window.setTimeout(() => card.classList.remove("is-share-highlight"), 2400);
}

function createMatchElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function getMatchDateParts(dateKey) {
    const [year, month, day] = dateKey.split("-").map(Number);
    return { year, month, day };
}

function hasMatchScore(value) {
    return value !== undefined && value !== null && String(value).trim() !== ""
        && Number.isFinite(Number(value));
}

function appendMatchDetails(container, event) {
    const opponent = String(event.opponent || "").trim();
    const teams = createMatchElement("div", "match-teams");
    teams.appendChild(createMatchElement("span", "", "HITOTSUBASHI"));
    if (opponent) {
        teams.appendChild(createMatchElement("span", "match-vs", "VS"));
        teams.appendChild(createMatchElement("span", "", opponent));
    }
    container.appendChild(teams);

    if (event.location) {
        container.appendChild(createMatchElement("div", "match-venue", `📍 ${event.location}`));
    }
}

function createUpcomingMatch(event) {
    const { month, day } = getMatchDateParts(event.dateKey);
    const item = createMatchElement("article", "match-item");
    const date = createMatchElement("div", "match-date");
    date.appendChild(createMatchElement("div", "month", matchMonthNames[month - 1]));
    date.appendChild(createMatchElement("div", "day", String(day)));
    date.appendChild(createMatchElement("div", "time", event.startTime || "時間未定"));

    const content = createMatchElement("div", "match-content");
    content.appendChild(createMatchElement("span", "match-league", event.type));
    content.appendChild(createMatchElement("h3", "match-event-title", event.title || event.type));
    appendMatchDetails(content, event);
    if (event.description) {
        content.appendChild(createMatchElement("p", "match-event-description", event.description));
    }

    item.append(date, content);
    addMatchShareButton(item, event);
    return item;
}

function getScores(event) {
    const ownScore = Number(event.ourScore);
    const opponentScore = Number(event.opponentScore);
    const hasScores = hasMatchScore(event.ourScore) && hasMatchScore(event.opponentScore);

    const explicitResult = ["WIN", "LOSE", "DRAW", "試合前"].includes(event.matchResult)
        ? event.matchResult
        : "";

    if (!hasScores) {
        return {
            hasScores: false,
            ownScore: null,
            opponentScore: null,
            status: explicitResult || "RESULT"
        };
    }
    if (explicitResult && explicitResult !== "試合前") {
        return { hasScores: true, ownScore, opponentScore, status: explicitResult };
    }
    if (ownScore > opponentScore) return { hasScores: true, ownScore, opponentScore, status: "WIN" };
    if (ownScore < opponentScore) return { hasScores: true, ownScore, opponentScore, status: "LOSE" };
    return { hasScores: true, ownScore, opponentScore, status: "DRAW" };
}

function createMatchResult(event) {
    const { month, day, year } = getMatchDateParts(event.dateKey);
    const scores = getScores(event);
    const item = createMatchElement("article", "result-item");
    const badge = createMatchElement("div", "result-badge", scores.status);
    const content = createMatchElement("div", "result-content");
    const league = createMatchElement("span", "match-league", event.type);
    const title = createMatchElement("h4", "match-result-title", event.title || event.type);
    const teams = createMatchElement("div", "match-teams");

    teams.appendChild(createMatchElement("span", "", "HITOTSUBASHI"));
    if (event.opponent) {
        teams.appendChild(createMatchElement(
            "span",
            "match-result-score",
            scores.hasScores ? `${scores.ownScore} - ${scores.opponentScore}` : scores.status === "試合前" ? "試合前" : "結果未登録"
        ));
        teams.appendChild(createMatchElement("span", "", event.opponent));
    } else {
        teams.appendChild(createMatchElement(
            "span",
            "match-result-score",
            scores.hasScores ? `${scores.ownScore} - ${scores.opponentScore}` : scores.status === "試合前" ? "試合前" : "結果未登録"
        ));
    }

    const timeLabel = event.startTime ? ` ${event.startTime}` : "";
    const locationLabel = event.location ? ` / ${event.location}` : "";
    const meta = createMatchElement("div", "result-meta", `${year}.${String(month).padStart(2, "0")}.${String(day).padStart(2, "0")}${timeLabel}${locationLabel}`);
    content.append(league, title, teams, meta);
    const description = String(event.description ?? "").trim();
    if (description) {
        const stats = createMatchElement("div", "result-stats");
        const toggle = createMatchElement("button", "result-stats-toggle", "得点状況・スタッツを見る ▼");
        toggle.type = "button";
        toggle.setAttribute("aria-expanded", "false");
        const detail = createMatchElement("p", "result-stats-description", description);
        detail.hidden = true;
        toggle.addEventListener("click", () => {
            const isExpanded = toggle.getAttribute("aria-expanded") === "true";
            toggle.setAttribute("aria-expanded", String(!isExpanded));
            toggle.textContent = isExpanded ? "得点状況・スタッツを見る ▼" : "閉じる ▲";
            detail.hidden = isExpanded;
        });
        stats.append(toggle, detail);
        content.appendChild(stats);
    }
    item.append(badge, content);
    addMatchShareButton(item, event);
    return item;
}

function setMatchStatus(container, message) {
    container.textContent = message;
    container.hidden = false;
}

async function renderMatches() {
    if (!isConfigured()) {
        setMatchStatus(upcomingMatchesStatus, "試合情報は準備中です。");
        setMatchStatus(matchResultsStatus, "試合結果は準備中です。");
        return;
    }

    try {
        const now = Date.now();
        const events = (await fetchCMSList(MICROCMS_CALENDAR_API_NAME, 100))
            .map(normalizeCalendarEvent)
            .map((event) => ({ ...event, timestamp: getCalendarEventTimestamp(event) }))
            .filter((event) => matchEventTypes.has(event.type) && Number.isFinite(event.timestamp));

        const upcoming = events
            .filter((event) => event.timestamp >= now)
            .sort((first, second) => first.timestamp - second.timestamp);
        const results = events
            .filter((event) => event.timestamp < now)
            .sort((first, second) => second.timestamp - first.timestamp);

        upcomingMatchesContainer.replaceChildren(...upcoming.map(createUpcomingMatch));
        upcomingMatchesStatus.hidden = upcoming.length > 0;
        if (!upcoming.length) setMatchStatus(upcomingMatchesStatus, "現在、公開中の今後の試合はありません。");

        matchResultsContainer.replaceChildren(...results.map(createMatchResult));
        matchResultsStatus.hidden = results.length > 0;
        if (!results.length) setMatchStatus(matchResultsStatus, "公開中の試合結果はありません。");
        requestAnimationFrame(revealRequestedMatch);
    } catch (error) {
        console.error("[microCMS matches]", error);
        setMatchStatus(upcomingMatchesStatus, "今後の試合を読み込めませんでした。");
        setMatchStatus(matchResultsStatus, "試合結果を読み込めませんでした。");
    }
}

document.addEventListener("DOMContentLoaded", renderMatches);
