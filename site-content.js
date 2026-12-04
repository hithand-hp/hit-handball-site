const defaultSiteSettings = {
    hero: {
        kind: "image",
        src: "images/IMG_1642.JPG",
        alt: "選手がシュートを放つ瞬間"
    },
    schedule: {
        label: "",
        opponent: "",
        date: "",
        time: "",
        place: ""
    },
    update: {
        type: "",
        date: "",
        title: "",
        image: ""
    },
    aboutInfo: {
        title: "INFORMATION",
        rows: [
            { label: "活動日", value: "月・水・金（17:00〜20:00）\n土（9:00〜12:00）" },
            { label: "活動場所", value: "一橋大学 国立キャンパス 体育館" },
            { label: "部員数", value: "" },
            { label: "所属リーグ", value: "" }
        ]
    },
    history: {
        title: "戦歴",
        highlights: {
            leagueWins: 0,
            scorerAwards: 0,
            scorerNote: ""
        },
        recentResults: [],
        timeline: []
    },
    result: {
        label: "",
        opponent: "",
        date: "",
        status: "",
        ourScore: "",
        opponentScore: "",
        place: "",
        comment: ""
    },
    members: []
};

function inferHeroMediaKind(src) {
    if (!src) {
        return "image";
    }

    const normalizedSrc = String(src).toLowerCase();

    if (normalizedSrc.startsWith("data:video/")) {
        return "video";
    }

    if (normalizedSrc.startsWith("data:image/")) {
        return "image";
    }

    if (/\.(mp4|webm|mov|m4v)(\?|#|$)/.test(normalizedSrc)) {
        return "video";
    }

    return "image";
}

function normalizeHero(hero = {}) {
    const src = hero.src || hero.image || defaultSiteSettings.hero.src;

    return {
        kind: hero.kind || inferHeroMediaKind(src),
        src,
        alt: hero.alt || defaultSiteSettings.hero.alt
    };
}

function normalizeHistory(history = {}) {
    const fallback = defaultSiteSettings.history;

    return {
        title: fallback.title,
        highlights: {
            leagueWins: Number(history.highlights?.leagueWins ?? fallback.highlights.leagueWins) || 0,
            scorerAwards: Number(history.highlights?.scorerAwards ?? fallback.highlights.scorerAwards) || 0,
            scorerNote: history.highlights?.scorerNote || fallback.highlights.scorerNote
        },
        recentResults: Array.isArray(history.recentResults) && history.recentResults.length
            ? history.recentResults
            : fallback.recentResults,
        timeline: Array.isArray(history.timeline) && history.timeline.length
            ? history.timeline
            : fallback.timeline
    };
}

function normalizeAboutInfo(aboutInfo = {}) {
    const fallback = defaultSiteSettings.aboutInfo;
    const rows = Array.isArray(aboutInfo.rows) && aboutInfo.rows.length
        ? aboutInfo.rows
        : fallback.rows;

    return {
        title: aboutInfo.title || fallback.title,
        rows: rows.map((row, index) => ({
            label: row.label || fallback.rows[index]?.label || `項目${index + 1}`,
            value: row.value || fallback.rows[index]?.value || ""
        }))
    };
}

function loadSiteSettings() {
    return defaultSiteSettings;
}

function formatDate(dateValue) {
    if (!dateValue) {
        return "";
    }

    return dateValue.replaceAll("-", ".");
}

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function formatMonth(dateValue) {
    if (!dateValue) {
        return "APR";
    }

    const date = new Date(`${dateValue}T00:00:00`);
    return date.toLocaleString("en-US", { month: "short" }).toUpperCase();
}

function formatDay(dateValue) {
    if (!dateValue) {
        return "18";
    }

    return dateValue.split("-")[2];
}

function getCategoryClass(type) {
    const normalizedType = type.toLowerCase();

    if (normalizedType === "blog") {
        return "is-blog";
    }

    if (normalizedType === "match") {
        return "is-match";
    }

    return "is-news";
}

function applyHero(hero) {
    const heroImage = document.querySelector(".hero-image");
    const heroVideo = document.querySelector(".hero-video");

    if (!heroImage || !heroVideo) {
        return;
    }

    const mediaSrc = hero.src || hero.image || defaultSiteSettings.hero.src;
    const mediaKind = hero.kind || inferHeroMediaKind(mediaSrc);

    if (mediaKind === "video") {
        heroVideo.src = mediaSrc;
        heroVideo.setAttribute("aria-label", hero.alt || defaultSiteSettings.hero.alt);
        heroVideo.hidden = false;
        heroImage.hidden = true;
        heroImage.classList.remove("active");
        heroVideo.load();
        heroVideo.play().catch(() => {});
        return;
    }

    heroImage.src = mediaSrc;
    heroImage.alt = hero.alt || defaultSiteSettings.hero.alt;
    heroImage.hidden = false;
    heroImage.classList.add("active");
    heroVideo.pause();
    heroVideo.removeAttribute("src");
    heroVideo.load();
    heroVideo.hidden = true;
}

function applySchedule(schedule) {
    const matchLabel = document.querySelector(".match-label");
    const opponentTeam = document.querySelector(".opponent-team .team-name");
    const matchFooterItems = document.querySelectorAll(".match-footer p");
    const firstMatchItem = document.querySelector(".match-list .match-item");

    if (matchLabel) {
        matchLabel.textContent = schedule.label;
    }

    if (opponentTeam) {
        opponentTeam.textContent = schedule.opponent;
    }

    if (matchFooterItems[0]) {
        const eventDate = document.getElementById("home-event-date");
        if (eventDate) {
            eventDate.textContent = `${formatDate(schedule.date)} ${schedule.time} START`;
        } else {
            matchFooterItems[0].innerHTML = `<i class="fas fa-calendar-alt"></i> ${escapeHtml(formatDate(schedule.date))} ${escapeHtml(schedule.time)} START`;
        }
    }

    if (matchFooterItems[1]) {
        const eventLocation = document.getElementById("home-event-location");
        if (eventLocation) {
            eventLocation.textContent = schedule.place;
        } else {
            matchFooterItems[1].innerHTML = `<i class="fas fa-map-marker-alt"></i> ${escapeHtml(schedule.place)}`;
        }
    }

    if (!firstMatchItem) {
        return;
    }

    const month = firstMatchItem.querySelector(".month");
    const day = firstMatchItem.querySelector(".day");
    const time = firstMatchItem.querySelector(".time");
    const league = firstMatchItem.querySelector(".match-league");
    const teams = firstMatchItem.querySelectorAll(".match-teams span");
    const venue = firstMatchItem.querySelector(".match-venue");

    if (month) {
        month.textContent = formatMonth(schedule.date);
    }

    if (day) {
        day.textContent = formatDay(schedule.date);
    }

    if (time) {
        time.textContent = `${schedule.time} START`;
    }

    if (league) {
        league.textContent = schedule.label;
    }

    if (teams[2]) {
        teams[2].textContent = schedule.opponent;
    }

    if (venue) {
        venue.textContent = `📍 ${schedule.place}`;
    }

    window.handballNextMatchTimestamp = new Date(`${schedule.date}T${schedule.time || "00:00"}:00`).getTime();
}

function applyUpdate(update) {
    const newsCards = document.querySelectorAll(".news-grid .news-card");

    newsCards.forEach((card, index) => {
        if (index !== 0) {
            return;
        }

        const image = card.querySelector(".news-thumb img");
        const category = card.querySelector(".category");
        const time = card.querySelector(".news-body time");
        const title = card.querySelector(".news-body h4");

        if (image) {
            image.src = update.image;
            image.alt = update.title;
        }

        if (category) {
            category.textContent = update.type;
            category.className = `category ${getCategoryClass(update.type)}`;
        }

        if (time) {
            time.textContent = formatDate(update.date);
        }

        if (title) {
            title.textContent = update.title;
        }
    });
}

function applyAboutInfo(aboutInfo) {
    const title = document.getElementById("about-info-title");
    const rows = aboutInfo.rows || [];

    if (title) {
        title.textContent = aboutInfo.title;
    }

    rows.forEach((row, index) => {
        const labelCell = document.getElementById(`about-info-label-${index + 1}`);
        const valueCell = document.getElementById(`about-info-value-${index + 1}`);

        if (labelCell) {
            labelCell.textContent = row.label;
        }

        if (valueCell) {
            valueCell.innerHTML = escapeHtml(row.value).replaceAll("\n", "<br>");
        }
    });
}

function applyHistory(history) {
    const title = document.getElementById("history-title");
    const leagueWins = document.getElementById("history-league-wins");
    const scorerAwards = document.getElementById("history-scorer-awards");
    const scorerNote = document.getElementById("history-scorer-note");
    const recentResults = document.getElementById("history-recent-results");
    const timeline = document.getElementById("history-timeline");

    if (title) {
        title.textContent = history.title;
    }

    if (leagueWins) {
        leagueWins.textContent = String(history.highlights.leagueWins);
    }

    if (scorerAwards) {
        scorerAwards.textContent = String(history.highlights.scorerAwards);
    }

    if (scorerNote) {
        scorerNote.textContent = history.highlights.scorerNote;
    }

    if (recentResults) {
        recentResults.innerHTML = history.recentResults
            .map((item) => `
                <div class="history-chart-item">
                    <div class="history-chart-year">${escapeHtml(item.label)}</div>
                    <div class="history-chart-content">
                        <strong>${escapeHtml(getHistoryHeadline(item.content))}</strong>
                        <span>${escapeHtml(item.content)}</span>
                    </div>
                </div>
            `)
            .join("");
    }

    if (timeline) {
        timeline.innerHTML = history.timeline
            .map((item) => `
                <div class="timeline-item">
                    <div class="timeline-year">${escapeHtml(item.year)}</div>
                    <div class="timeline-content">${escapeHtml(item.content)}</div>
                </div>
            `)
            .join("");
    }
}

function getHistoryHeadline(content) {
    const text = String(content || "").trim();

    if (!text) {
        return "";
    }

    const withoutScorePrefix = text.replace(/^[0-9０-９一二三四五六七八九十勝敗分]+(?:勝[0-9０-９一二三四五六七八九十敗分]*)?(?:にて)?/, "").trim();
    const headline = withoutScorePrefix.includes("　")
        ? withoutScorePrefix.split("　")[0]
        : withoutScorePrefix;

    return headline || text;
}

function applyResult(result) {
    const resultItem = document.getElementById("latest-result");

    if (!resultItem) {
        return;
    }

    const badge = resultItem.querySelector(".result-badge");
    const league = resultItem.querySelector(".match-league");
    const teams = resultItem.querySelectorAll(".match-teams span");
    const score = resultItem.querySelector(".match-result-score");
    const meta = resultItem.querySelector(".result-meta");
    const comment = resultItem.querySelector(".result-comment");

    if (badge) {
        badge.textContent = result.status;
    }

    if (league) {
        league.textContent = result.label;
    }

    if (teams[2]) {
        teams[2].textContent = result.opponent;
    }

    if (score) {
        score.textContent = `${result.ourScore} - ${result.opponentScore}`;
    }

    if (meta) {
        meta.textContent = `${formatDate(result.date)} / ${result.place}`;
    }

    if (comment) {
        comment.textContent = result.comment;
    }
}

function createManagedMemberCard(member) {
    return `
        <div class="member-card">
            <div class="member-img">
                <img src="${escapeHtml(member.photo)}" alt="${escapeHtml(member.name)}">
            </div>
            <div class="member-info">
                <h4 class="member-name">${escapeHtml(member.name)}</h4>
                <div class="member-details">
                    <p><span class="member-position">${escapeHtml(member.grade)}</span> / ${escapeHtml(member.faculty)}</p>
                    <p>出身校：${escapeHtml(member.highschool)}</p>
                    <p>経験スポーツ：${escapeHtml(member.sports)}</p>
                    <p style="margin-top:0.5rem; font-style:italic;">「${escapeHtml(member.comment)}」</p>
                </div>
            </div>
        </div>
    `;
}

function applyMembers(members) {
    const membersContainer = document.getElementById("managed-members");

    if (!membersContainer || !members.length) {
        return;
    }

    const gradeOrder = ["1年", "2年", "3年", "4年", "スタッフ"];
    const groupedMembers = gradeOrder
        .map((grade) => {
            const gradeMembers = members.filter((member) => member.grade === grade);

            if (!gradeMembers.length) {
                return "";
            }

            return `
                <div class="year-section managed-year-section">
                    <h3 class="year-title">${escapeHtml(grade)}</h3>
                    <div class="member-grid">
                        ${gradeMembers.map(createManagedMemberCard).join("")}
                    </div>
                </div>
            `;
        })
        .join("");

    membersContainer.innerHTML = groupedMembers;
}

function renderSiteContent() {
    const siteSettings = loadSiteSettings();

    window.handballNextMatchTimestamp = new Date(`${siteSettings.schedule.date}T${siteSettings.schedule.time || "00:00"}:00`).getTime();

    applyHero(siteSettings.hero);
    applySchedule(siteSettings.schedule);
    applyUpdate(siteSettings.update);
    applyAboutInfo(siteSettings.aboutInfo);
    applyHistory(siteSettings.history);
    applyResult(siteSettings.result);
    applyMembers(siteSettings.members);
}

document.addEventListener('DOMContentLoaded', () => {
    renderSiteContent();

    window.addEventListener("storage", (event) => {
        if (event.key === siteSettingsKey) {
            renderSiteContent();
        }
    });

    window.addEventListener("pageshow", renderSiteContent);
    window.addEventListener("focus", renderSiteContent);
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
            renderSiteContent();
        }
    });
});
