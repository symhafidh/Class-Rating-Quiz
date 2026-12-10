// ============================================================================
// APPLICATION STATE & CACHE
// ============================================================================
const questionBankCache = {};

let currentModuleKey = null;
let currentMode = null; // 'exam' | 'practice'
let activeQuestions = [];
let userAnswers = [];
let currentQuestionIdx = 0;
let timerInterval = null;
let secondsRemaining = 0;
let modalConfirmCallback = null;

// ============================================================================
// DATA LOADING & DEDUPLICATION
// ============================================================================
function getUniqueQuestions(rawList) {
    const seen = new Set();
    return rawList.filter(item => {
        if (!item || typeof item.q !== 'string' || !Array.isArray(item.options)) {
            return false;
        }
        const key = item.q.trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

async function loadModuleQuestions(moduleKey) {
    if (questionBankCache[moduleKey]) {
        return questionBankCache[moduleKey];
    }

    const config = MODULE_CONFIG[moduleKey];
    if (!config) {
        throw new Error(`Konfigurasi modul "${moduleKey}" tidak ditemukan.`);
    }

    const files = Array.isArray(config.dataFiles)
        ? config.dataFiles
        : config.dataFile
            ? [config.dataFile]
            : [];

    if (files.length === 0) {
        questionBankCache[moduleKey] = [];
        return [];
    }

    const loadedLists = await Promise.all(
        files.map(async (filePath) => {
            const response = await fetch(filePath, { cache: 'no-cache' });
            if (!response.ok) {
                throw new Error(`Gagal memuat ${filePath} (HTTP ${response.status})`);
            }
            const json = await response.json();
            if (!Array.isArray(json)) {
                throw new Error(`Format file ${filePath} harus berupa array JSON.`);
            }
            return json;
        })
    );

    const uniqueQuestions = getUniqueQuestions(loadedLists.flat());
    questionBankCache[moduleKey] = uniqueQuestions;
    return uniqueQuestions;
}

// ============================================================================
// SHUFFLE HELPERS (CRYPTO RANDOM + NON-REPEATING ROTATION DECK + OPTION SHUFFLE)
// ============================================================================
const LETTER_REF_PATTERN = /\b(both\s+['"]?[a-d]['"]?\s+and\s+['"]?[a-d]['"]?|answers?\s+['"]?[a-d]['"]?|options?\s+['"]?[a-d]['"]?)\b/i;
const ANCHOR_LAST_PATTERN = /^(all|none)\s+(of\s+the\s+)?(above|answers?|options?)(\s+(answers?|apply|are\s+(correct|incorrect)|benar|salah))?\.?$|^semua\s+jawaban/i;

const memoryDeckStore = {};

function getSecureRandomInt(max) {
    if (max <= 1) return 0;
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        const limit = Math.floor(0x100000000 / max) * max;
        const buf = new Uint32Array(1);
        let value;
        do {
            crypto.getRandomValues(buf);
            value = buf[0];
        } while (value >= limit);
        return value % max;
    }
    return Math.floor(Math.random() * max);
}

function shuffleArray(array) {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = getSecureRandomInt(i + 1);
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function getQuestionKey(question) {
    return question.id ? String(question.id) : question.q.trim().toLowerCase();
}

function getDeckStorageKey(moduleKey, mode) {
    return `aviation_portal_deck_v1_${moduleKey}_${mode}`;
}

function readDeckState(moduleKey, mode) {
    const key = getDeckStorageKey(moduleKey, mode);
    try {
        const raw = localStorage.getItem(key);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.seenKeys)) {
                return parsed;
            }
        }
    } catch (_) {
        // Fallback to in-memory store if localStorage is blocked
    }
    return memoryDeckStore[key] || { seenKeys: [], lastSignature: '' };
}

function writeDeckState(moduleKey, mode, state) {
    const key = getDeckStorageKey(moduleKey, mode);
    memoryDeckStore[key] = state;
    try {
        localStorage.setItem(key, JSON.stringify(state));
    } catch (_) {
        // Ignore storage quota / privacy mode errors
    }
}

function resetModuleDeck(moduleKey, mode) {
    const key = getDeckStorageKey(moduleKey, mode);
    delete memoryDeckStore[key];
    try {
        localStorage.removeItem(key);
    } catch (_) {
        // Ignore storage errors
    }
}

function getUnseenCount(moduleKey, mode, questions) {
    const state = readDeckState(moduleKey, mode);
    const seenSet = new Set(state.seenKeys);
    return questions.filter(q => !seenSet.has(getQuestionKey(q))).length;
}

/**
 * Mengambil `count` soal acak untuk sesi saat ini:
 * - Memprioritaskan soal yang belum pernah muncul pada siklus saat ini agar sesi ke-1, ke-2, dst. selalu berbeda.
 * - Setelah seluruh bank soal habis terpakai, siklus otomatis direset dan diacak ulang.
 * - Menjamin urutan sesi baru berbeda dari urutan sesi sebelumnya.
 */
function drawSessionQuestions(moduleKey, mode, questions, count) {
    const targetCount = Math.min(count, questions.length);
    const prevState = readDeckState(moduleKey, mode);
    const seenSet = new Set(prevState.seenKeys);

    const buildSignature = (list) => list.slice(0, 5).map(getQuestionKey).join('|');

    // Jika jumlah soal sesi sama dengan seluruh bank soal (mis. 100 dari 100)
    if (targetCount >= questions.length) {
        let shuffled = shuffleArray(questions);
        if (questions.length > 1) {
            for (let attempt = 0; attempt < 5 && buildSignature(shuffled) === prevState.lastSignature; attempt++) {
                shuffled = shuffleArray(questions);
            }
        }
        writeDeckState(moduleKey, mode, {
            seenKeys: [],
            lastSignature: buildSignature(shuffled)
        });
        return shuffled;
    }

    const unseen = questions.filter(q => !seenSet.has(getQuestionKey(q)));
    let selected = [];
    let nextSeenKeys = [];

    if (unseen.length >= targetCount) {
        selected = shuffleArray(unseen).slice(0, targetCount);
        const validCurrentKeys = new Set(questions.map(getQuestionKey));
        const keptSeen = prevState.seenKeys.filter(k => validCurrentKeys.has(k));
        nextSeenKeys = [...keptSeen, ...selected.map(getQuestionKey)];
        if (nextSeenKeys.length >= questions.length) {
            nextSeenKeys = [];
        }
    } else {
        // Ambil semua sisa soal yang belum muncul, lalu lengkapi dari siklus acak baru
        const unseenKeys = new Set(unseen.map(getQuestionKey));
        const poolForNewCycle = questions.filter(q => !unseenKeys.has(getQuestionKey(q)));
        const needed = targetCount - unseen.length;
        const fromNewCycle = shuffleArray(poolForNewCycle).slice(0, needed);

        selected = shuffleArray([...unseen, ...fromNewCycle]);
        nextSeenKeys = fromNewCycle.map(getQuestionKey);
    }

    // Pastikan urutan tidak kebetulan sama persis dengan sesi sebelumnya
    if (selected.length > 1 && buildSignature(selected) === prevState.lastSignature) {
        selected = shuffleArray(selected);
    }

    writeDeckState(moduleKey, mode, {
        seenKeys: nextSeenKeys,
        lastSignature: buildSignature(selected)
    });

    return selected;
}

function shuffleQuestionOptions(question) {
    const originalOptions = question.options;
    const shouldSkipShuffle =
        question.shuffleOptions === false ||
        originalOptions.some(opt => LETTER_REF_PATTERN.test(opt));

    if (shouldSkipShuffle) {
        return {
            ...question,
            options: [...originalOptions]
        };
    }

    const indexed = originalOptions.map((text, idx) => ({
        text,
        isCorrect: idx === question.correct,
        anchorLast: ANCHOR_LAST_PATTERN.test(text.trim())
    }));

    const movable = shuffleArray(indexed.filter(item => !item.anchorLast));
    const anchored = indexed.filter(item => item.anchorLast);
    const merged = [...movable, ...anchored];

    return {
        ...question,
        options: merged.map(item => item.text),
        correct: merged.findIndex(item => item.isCorrect)
    };
}

function formatDuration(minutes) {
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:00`;
}

// ============================================================================
// NAVIGATION & VIEW CONTROLLERS
// ============================================================================
function hideAllViews() {
    const views = [
        'view-main-menu',
        'view-coming-soon',
        'view-knowledge-select',
        'view-fleet-select',
        'view-dashboard',
        'view-briefing',
        'view-material',
        'view-quiz',
        'view-result'
    ];
    views.forEach(id => document.getElementById(id).classList.add('hidden'));
}

function updateTopNav(showMainBtn, showSubcategoryBtn, subtitleText, subcategoryLabel) {
    const navRight = document.getElementById('header-nav-right');
    const btnMain = document.getElementById('btn-back-main');
    const btnAircraft = document.getElementById('btn-back-aircraft');
    const btnAircraftLabel = document.getElementById('btn-back-aircraft-label');
    const headerSub = document.getElementById('header-sub');

    if (subtitleText) headerSub.textContent = subtitleText;
    if (subcategoryLabel && btnAircraftLabel) btnAircraftLabel.textContent = subcategoryLabel;

    if (!showMainBtn && !showSubcategoryBtn) {
        navRight.classList.add('hidden');
    } else {
        navRight.classList.remove('hidden');
        btnMain.classList.toggle('hidden', !showMainBtn);
        btnMain.classList.toggle('flex', showMainBtn);
        btnAircraft.classList.toggle('hidden', !showSubcategoryBtn);
        btnAircraft.classList.toggle('flex', showSubcategoryBtn);
    }
}

function returnToMainMenu() {
    if (!document.getElementById('view-quiz').classList.contains('hidden')) {
        openCustomModal(
            'Keluar dari Sesi Ujian?',
            'Progres jawaban Anda saat ini akan hilang jika kembali ke Menu Utama. Lanjutkan?',
            () => {
                stopTimer();
                currentModuleKey = null;
                hideAllViews();
                document.getElementById('view-main-menu').classList.remove('hidden');
                updateTopNav(false, false, 'PILOT TRAINING & RATING EVALUATION');
            }
        );
        return;
    }
    stopTimer();
    currentModuleKey = null;
    hideAllViews();
    document.getElementById('view-main-menu').classList.remove('hidden');
    updateTopNav(false, false, 'PILOT TRAINING & RATING EVALUATION');
}

function returnToAircraftMenu() {
    if (!document.getElementById('view-quiz').classList.contains('hidden')) {
        openCustomModal(
            'Ganti Pesawat?',
            'Progres jawaban Anda saat ini akan hilang. Yakin ingin kembali ke pilihan armada?',
            () => {
                stopTimer();
                currentModuleKey = null;
                hideAllViews();
                document.getElementById('view-fleet-select').classList.remove('hidden');
                updateTopNav(true, false, 'TYPE RATING EXAM PORTAL');
            }
        );
        return;
    }
    stopTimer();
    currentModuleKey = null;
    hideAllViews();
    document.getElementById('view-fleet-select').classList.remove('hidden');
    updateTopNav(true, false, 'TYPE RATING EXAM PORTAL');
}

function returnToSubcategoryMenu() {
    const config = currentModuleKey ? MODULE_CONFIG[currentModuleKey] : null;
    if (config && config.category === 'knowledge') {
        returnToKnowledgeMenu();
    } else {
        returnToAircraftMenu();
    }
}

function returnToKnowledgeMenu() {
    if (!document.getElementById('view-quiz').classList.contains('hidden')) {
        openCustomModal(
            'Ganti Materi?',
            'Progres jawaban Anda saat ini akan hilang. Yakin ingin kembali ke pilihan materi Knowledge?',
            () => {
                stopTimer();
                currentModuleKey = null;
                hideAllViews();
                document.getElementById('view-knowledge-select').classList.remove('hidden');
                updateTopNav(true, false, 'AVIATION KNOWLEDGE PORTAL');
            }
        );
        return;
    }
    stopTimer();
    currentModuleKey = null;
    hideAllViews();
    document.getElementById('view-knowledge-select').classList.remove('hidden');
    updateTopNav(true, false, 'AVIATION KNOWLEDGE PORTAL');
}

function openKnowledgeComingSoon(subjectName, icon, desc) {
    hideAllViews();
    document.getElementById('cs-icon').textContent = icon;
    document.getElementById('cs-title').textContent = `MODUL ${subjectName.toUpperCase()}`;
    document.getElementById('cs-desc').textContent = desc;
    document.getElementById('view-coming-soon').classList.remove('hidden');
    updateTopNav(true, true, `KNOWLEDGE • ${subjectName.toUpperCase()}`, '← Pilih Materi');
    currentModuleKey = 'airlaw'; // ensure back-to-subcategory routes to knowledge menu
}

function openCategory(cat) {
    hideAllViews();
    if (cat === 'aircraft-rating') {
        document.getElementById('view-fleet-select').classList.remove('hidden');
        updateTopNav(true, false, 'TYPE RATING EXAM PORTAL');
    } else if (cat === 'commercial-pilot') {
        selectAircraft('cpl');
    } else if (cat === 'instrument-rating') {
        selectAircraft('ir');
    } else if (cat === 'knowledge') {
        document.getElementById('view-knowledge-select').classList.remove('hidden');
        updateTopNav(true, false, 'AVIATION KNOWLEDGE PORTAL');
    }
}

function setDashboardButtonsEnabled(enabled) {
    ['btn-mode-exam', 'btn-mode-practice'].forEach(id => {
        const btn = document.getElementById(id);
        if (!btn) return;
        btn.disabled = !enabled;
        btn.classList.toggle('opacity-50', !enabled);
        btn.classList.toggle('cursor-not-allowed', !enabled);
    });
}

async function selectAircraft(key) {
    currentModuleKey = key;
    const config = MODULE_CONFIG[key];
    if (!config) return;

    document.getElementById('dash-badge').textContent = config.badge;
    document.getElementById('dash-title').textContent = config.name;
    document.getElementById('dash-desc').textContent = config.desc;

    const countBadge = document.getElementById('dash-question-count');
    const errorBox = document.getElementById('dash-error');
    errorBox.classList.add('hidden');
    errorBox.textContent = '';

    const matCard = document.getElementById('dash-card-material');
    const modesGrid = document.getElementById('dash-modes-grid');
    if (config.hasMaterial) {
        matCard.classList.remove('hidden');
        modesGrid.classList.remove('md:grid-cols-2', 'max-w-3xl', 'mx-auto');
        modesGrid.classList.add('md:grid-cols-3');
    } else {
        matCard.classList.add('hidden');
        modesGrid.classList.remove('md:grid-cols-3');
        modesGrid.classList.add('md:grid-cols-2', 'max-w-3xl', 'mx-auto');
    }

    hideAllViews();
    document.getElementById('view-dashboard').classList.remove('hidden');
    const isAircraft = config.category === 'aircraft-rating';
    const isKnowledge = config.category === 'knowledge';
    const backLabel = isKnowledge ? '← Ganti Materi' : '← Ganti Pesawat';
    updateTopNav(true, isAircraft || isKnowledge, config.headerSub, backLabel);

    countBadge.textContent = 'Memuat bank soal...';
    setDashboardButtonsEnabled(false);

    try {
        const questions = await loadModuleQuestions(key);
        if (currentModuleKey !== key) return; // User navigated away
        countBadge.textContent = `${questions.length} Soal Tersedia`;
        setDashboardButtonsEnabled(questions.length > 0);
    } catch (err) {
        if (currentModuleKey !== key) return;
        countBadge.textContent = 'Gagal memuat bank soal';
        errorBox.textContent = `Tidak dapat memuat data soal (${err.message}). Jika membuka di komputer lokal, jalankan lewat server lokal (mis. Live Server / GitHub Pages), bukan langsung klik file://.`;
        errorBox.classList.remove('hidden');
    }
}

function returnToDashboard() {
    if (!document.getElementById('view-quiz').classList.contains('hidden')) {
        openCustomModal(
            'Hentikan Sesi?',
            'Apakah Anda yakin ingin menghentikan sesi ini dan kembali ke menu modul?',
            () => {
                stopTimer();
                selectAircraft(currentModuleKey);
            }
        );
        return;
    }
    stopTimer();
    selectAircraft(currentModuleKey);
}

// ============================================================================
// MATERIAL VIEWER (POH / AFM)
// ============================================================================
function openMaterialViewer() {
    const config = MODULE_CONFIG[currentModuleKey];
    if (!config || !config.hasMaterial || config.materials.length === 0) return;

    hideAllViews();
    document.getElementById('view-material').classList.remove('hidden');

    const tabsContainer = document.getElementById('material-tabs');
    if (config.materials.length > 1) {
        tabsContainer.classList.remove('hidden');
        const t0 = document.getElementById('tab-part-0');
        const t1 = document.getElementById('tab-part-1');
        if (t0 && config.materials[0]) t0.textContent = config.materials[0].label;
        if (t1 && config.materials[1]) t1.textContent = config.materials[1].label;
    } else {
        tabsContainer.classList.add('hidden');
    }

    switchMaterialPart(0);
}

function switchMaterialPart(index) {
    const config = MODULE_CONFIG[currentModuleKey];
    const mat = config.materials[index];
    if (!mat) return;

    document.getElementById('material-title').textContent = mat.title;
    document.getElementById('pdf-iframe').src = mat.embedUrl;
    document.getElementById('btn-drive-external').href = mat.viewUrl;

    const t0 = document.getElementById('tab-part-0');
    const t1 = document.getElementById('tab-part-1');
    if (t0 && t1) {
        if (index === 0) {
            t0.className = 'px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition bg-amber-600 text-white cursor-pointer';
            t1.className = 'px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition bg-cockpit-800 hover:bg-cockpit-700 text-slate-300 border border-cockpit-600 cursor-pointer';
        } else {
            t1.className = 'px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition bg-amber-600 text-white cursor-pointer';
            t0.className = 'px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition bg-cockpit-800 hover:bg-cockpit-700 text-slate-300 border border-cockpit-600 cursor-pointer';
        }
    }
}

// ============================================================================
// QUIZ & EXAM ENGINE
// ============================================================================
async function startBriefing(mode) {
    currentMode = mode;
    const config = MODULE_CONFIG[currentModuleKey];
    const questions = await loadModuleQuestions(currentModuleKey);
    const totalBank = questions.length;
    const { maxQuestions, durationMinutes, practiceQuestions, passingScore } = config.examConfig;
    const unseenCount = getUnseenCount(currentModuleKey, mode, questions);
    const hasSeenSome = unseenCount < totalBank;

    hideAllViews();
    document.getElementById('view-briefing').classList.remove('hidden');

    const iconBox = document.getElementById('briefing-icon');
    const titleEl = document.getElementById('briefing-title');
    const descBox = document.getElementById('briefing-desc-box');

    const rotationInfoHtml = totalBank > (mode === 'exam' ? maxQuestions : practiceQuestions)
        ? `<li><strong>Rotasi Soal Anti-Pengulangan:</strong> <strong>${unseenCount} dari ${totalBank}</strong> soal belum muncul pada siklus ini — sesi berikutnya otomatis memprioritaskan soal baru dengan urutan acak berbeda.${
            hasSeenSome
                ? ` <button type="button" onclick="handleResetRotation()" class="ml-1 text-amber-400 hover:text-amber-300 underline font-semibold cursor-pointer">Reset siklus</button>`
                : ''
        }</li>`
        : '';

    if (mode === 'exam') {
        const examCount = Math.min(maxQuestions, totalBank);
        const durationFormatted = formatDuration(durationMinutes);
        iconBox.textContent = '📝';
        titleEl.textContent = `Briefing Simulasi Exam — ${config.shortName}`;
        descBox.innerHTML = `
            <ul class="space-y-2.5 list-disc list-inside text-slate-200">
                <li><strong>Jumlah Soal:</strong> ${examCount} soal pilihan ganda acak dari total ${totalBank} bank soal ${config.shortName}.</li>
                <li><strong>Pengacakan Otomatis:</strong> Urutan soal maupun urutan pilihan jawaban (A/B/C/D) selalu diacak otomatis setiap kali memulai sesi.</li>
                ${rotationInfoHtml}
                <li><strong>Batas Waktu:</strong> ${durationMinutes} menit (${durationFormatted}). Ujian otomatis berakhir saat waktu habis.</li>
                <li><strong>Pembahasan:</strong> Kunci jawaban dan pembahasan teknis baru ditampilkan setelah seluruh ujian selesai dikirim.</li>
                <li><strong>Standar Kelulusan (Passing Grade):</strong> Minimal <strong>${passingScore}%</strong> jawaban benar.</li>
            </ul>
        `;
    } else {
        const practiceCount = Math.min(practiceQuestions, totalBank);
        iconBox.textContent = '💡';
        titleEl.textContent = `Briefing Latihan Soal — ${config.shortName}`;
        descBox.innerHTML = `
            <ul class="space-y-2.5 list-disc list-inside text-slate-200">
                <li><strong>Jumlah Soal:</strong> ${practiceCount} soal pilihan ganda acak dari total ${totalBank} soal bank data.</li>
                <li><strong>Pengacakan Otomatis:</strong> Urutan soal dan pilihan jawaban (A/B/C/D) selalu diacak otomatis setiap sesi agar tidak hafal posisi huruf.</li>
                ${rotationInfoHtml}
                <li><strong>Tanpa Batas Waktu:</strong> Belajar santai tanpa tekanan penghitung waktu mundur.</li>
                <li><strong>Umpan Balik Langsung:</strong> Begitu Anda memilih jawaban, status benar/salah serta pembahasan teknis langsung ditampilkan.</li>
            </ul>
        `;
    }
}

function handleResetRotation() {
    resetModuleDeck(currentModuleKey, currentMode);
    startBriefing(currentMode);
}

async function executeStartMode() {
    const config = MODULE_CONFIG[currentModuleKey];
    const questions = await loadModuleQuestions(currentModuleKey);
    const { maxQuestions, durationMinutes, practiceQuestions } = config.examConfig;

    if (currentMode === 'exam') {
        const drawn = drawSessionQuestions(currentModuleKey, 'exam', questions, maxQuestions);
        activeQuestions = drawn.map(shuffleQuestionOptions);
        secondsRemaining = durationMinutes * 60;
        document.getElementById('quiz-mode-badge').textContent = 'SIMULASI EXAM';
        document.getElementById('quiz-mode-badge').className = 'px-3 py-1 rounded-lg bg-amber-500/10 text-amber-400 text-xs font-bold border border-amber-500/20';
        document.getElementById('timer-box').classList.remove('hidden');
        document.getElementById('timer-box').classList.add('flex');
        startTimer();
    } else {
        const drawn = drawSessionQuestions(currentModuleKey, 'practice', questions, practiceQuestions);
        activeQuestions = drawn.map(shuffleQuestionOptions);
        stopTimer();
        document.getElementById('quiz-mode-badge').textContent = 'LATIHAN SOAL';
        document.getElementById('quiz-mode-badge').className = 'px-3 py-1 rounded-lg bg-sky-500/10 text-sky-400 text-xs font-bold border border-sky-500/20';
        document.getElementById('timer-box').classList.add('hidden');
        document.getElementById('timer-box').classList.remove('flex');
    }

    userAnswers = new Array(activeQuestions.length).fill(null);
    currentQuestionIdx = 0;

    hideAllViews();
    document.getElementById('view-quiz').classList.remove('hidden');
    renderQuestion();
}

function startTimer() {
    stopTimer();
    updateTimerDisplay();
    timerInterval = setInterval(() => {
        secondsRemaining--;
        updateTimerDisplay();
        if (secondsRemaining <= 0) {
            stopTimer();
            finishQuiz();
        }
    }, 1000);
}

function stopTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

function updateTimerDisplay() {
    const hrs = Math.floor(secondsRemaining / 3600);
    const mins = Math.floor((secondsRemaining % 3600) / 60);
    const secs = secondsRemaining % 60;
    document.getElementById('timer-display').textContent =
        `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function renderQuestion() {
    const qObj = activeQuestions[currentQuestionIdx];
    const total = activeQuestions.length;
    const selectedAns = userAnswers[currentQuestionIdx];
    const config = MODULE_CONFIG[currentModuleKey];

    document.getElementById('quiz-counter').textContent = `Soal ${currentQuestionIdx + 1} dari ${total}`;
    document.getElementById('question-text').textContent = `${currentQuestionIdx + 1}. ${qObj.q}`;

    // Optional image support
    const imgContainer = document.getElementById('question-image-container');
    const imgEl = document.getElementById('question-image');
    if (qObj.image) {
        imgEl.src = qObj.image;
        imgContainer.classList.remove('hidden');
    } else {
        imgEl.removeAttribute('src');
        imgContainer.classList.add('hidden');
    }

    const optionsContainer = document.getElementById('options-container');
    optionsContainer.innerHTML = '';

    const letters = ['A', 'B', 'C', 'D', 'E'];
    qObj.options.forEach((optText, idx) => {
        const btn = document.createElement('button');
        let baseClass = 'w-full text-left p-4 rounded-xl border transition-all duration-200 flex items-start gap-3.5 cursor-pointer ';

        if (currentMode === 'practice' && selectedAns !== null) {
            if (idx === qObj.correct) {
                baseClass += 'bg-emerald-500/20 border-emerald-500 text-emerald-100 font-semibold';
            } else if (idx === selectedAns && selectedAns !== qObj.correct) {
                baseClass += 'bg-rose-500/20 border-rose-500 text-rose-100';
            } else {
                baseClass += 'bg-cockpit-900/60 border-cockpit-700/60 text-slate-400 opacity-75';
            }
        } else {
            if (selectedAns === idx) {
                baseClass += 'bg-amber-500/20 border-amber-500 text-white font-semibold shadow-md';
            } else {
                baseClass += 'bg-cockpit-900/70 hover:bg-cockpit-800 border-cockpit-700/80 text-slate-200';
            }
        }

        btn.className = baseClass;

        const badgeSpan = document.createElement('span');
        badgeSpan.className = `w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 mt-0.5 ${
            selectedAns === idx ? 'bg-amber-500 text-cockpit-900' : 'bg-cockpit-800 text-slate-300 border border-cockpit-600'
        }`;
        badgeSpan.textContent = letters[idx] || String(idx + 1);

        const textSpan = document.createElement('span');
        textSpan.className = 'text-xs sm:text-sm leading-relaxed';
        textSpan.textContent = optText;

        btn.appendChild(badgeSpan);
        btn.appendChild(textSpan);
        btn.onclick = () => selectOption(idx);
        optionsContainer.appendChild(btn);
    });

    // Explanation box for practice mode
    const expBox = document.getElementById('explanation-box');
    const expTitle = document.getElementById('explanation-header-title');
    if (currentMode === 'practice' && selectedAns !== null) {
        expTitle.textContent = config.hasMaterial
            ? '💡 Penjelasan / Referensi Teknis POH:'
            : '💡 Penjelasan / Referensi Regulasi & Teori:';
        document.getElementById('explanation-text').textContent = qObj.exp;
        expBox.classList.remove('hidden');
    } else {
        expBox.classList.add('hidden');
    }

    // Navigation button states
    const btnPrev = document.getElementById('btn-prev');
    btnPrev.disabled = currentQuestionIdx === 0;
    btnPrev.classList.toggle('opacity-40', currentQuestionIdx === 0);
    btnPrev.classList.toggle('cursor-not-allowed', currentQuestionIdx === 0);

    const btnNextText = document.getElementById('btn-next-text');
    btnNextText.textContent = currentQuestionIdx === total - 1
        ? 'Selesai & Lihat Hasil ✓'
        : 'Selanjutnya →';
}

function selectOption(idx) {
    if (currentMode === 'practice' && userAnswers[currentQuestionIdx] !== null) {
        return; // Lock answer in practice mode after selection
    }
    userAnswers[currentQuestionIdx] = idx;
    renderQuestion();
}

function prevQuestion() {
    if (currentQuestionIdx > 0) {
        currentQuestionIdx--;
        renderQuestion();
    }
}

function nextQuestion() {
    if (currentQuestionIdx < activeQuestions.length - 1) {
        currentQuestionIdx++;
        renderQuestion();
    } else {
        const unanswered = userAnswers.filter(a => a === null).length;
        const msg = unanswered > 0
            ? `Masih ada ${unanswered} soal yang belum Anda jawab. Apakah Anda yakin ingin menyelesaikan sesi sekarang?`
            : 'Anda telah mencapai soal terakhir. Selesaikan sesi dan tampilkan hasil evaluasi?';
        openCustomModal('Selesaikan Sesi?', msg, finishQuiz);
    }
}

function finishQuiz() {
    stopTimer();
    const config = MODULE_CONFIG[currentModuleKey];
    const passingScore = config.examConfig.passingScore;
    const total = activeQuestions.length;
    let correctCount = 0;

    activeQuestions.forEach((q, idx) => {
        if (userAnswers[idx] === q.correct) correctCount++;
    });

    const scorePct = Math.round((correctCount / total) * 100);
    const passed = scorePct >= passingScore;

    document.getElementById('res-total').textContent = total;
    document.getElementById('res-correct').textContent = correctCount;
    document.getElementById('res-score').textContent = `${scorePct}%`;

    const iconBox = document.getElementById('result-icon-box');
    const msgBox = document.getElementById('result-msg-box');

    if (passed) {
        iconBox.textContent = '🏆';
        iconBox.className = 'w-20 h-20 mx-auto rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 text-4xl shadow-inner';
        msgBox.innerHTML = `<span class="text-emerald-400 font-bold">LULUS (PASSED) —</span> Selamat, Capt! Nilai Anda melampaui batas minimum kelulusan ${passingScore}%. Pertahankan pemahaman teknis dan prosedur penerbangan Anda.`;
    } else {
        iconBox.textContent = '📘';
        iconBox.className = 'w-20 h-20 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 text-4xl shadow-inner';
        msgBox.innerHTML = `<span class="text-amber-400 font-bold">PERLU REVIEW —</span> Nilai Anda di bawah batas kelulusan ${passingScore}%. Silakan pelajari kembali pembahasan tiap nomor di bawah ini dan ulangi latihan.`;
    }

    // Build detailed review list safely with DOM nodes
    const reviewContainer = document.getElementById('review-container');
    reviewContainer.innerHTML = '';
    const letters = ['A', 'B', 'C', 'D', 'E'];

    activeQuestions.forEach((q, idx) => {
        const uAns = userAnswers[idx];
        const isCorrect = uAns === q.correct;

        const card = document.createElement('div');
        card.className = `glass-card rounded-2xl p-5 sm:p-6 space-y-3 border-l-4 ${
            isCorrect ? 'border-l-emerald-500' : 'border-l-rose-500'
        }`;

        const header = document.createElement('div');
        header.className = 'flex items-start justify-between gap-3';

        const qTitle = document.createElement('h4');
        qTitle.className = 'text-sm sm:text-base font-bold text-white leading-snug';
        qTitle.textContent = `${idx + 1}. ${q.q}`;

        const statusBadge = document.createElement('span');
        statusBadge.className = `px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
            isCorrect ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
        }`;
        statusBadge.textContent = isCorrect ? '✓ Benar' : '✕ Salah';

        header.appendChild(qTitle);
        header.appendChild(statusBadge);
        card.appendChild(header);

        const ansWrap = document.createElement('div');
        ansWrap.className = 'text-xs sm:text-sm space-y-1';

        const userP = document.createElement('p');
        userP.className = isCorrect ? 'text-emerald-300' : 'text-rose-300';
        const userStrong = document.createElement('strong');
        userStrong.textContent = 'Jawaban Anda: ';
        userP.appendChild(userStrong);
        userP.appendChild(document.createTextNode(
            uAns !== null ? `${letters[uAns]}. ${q.options[uAns]}` : 'Tidak dijawab'
        ));
        ansWrap.appendChild(userP);

        if (!isCorrect) {
            const correctP = document.createElement('p');
            correctP.className = 'text-emerald-400';
            const correctStrong = document.createElement('strong');
            correctStrong.textContent = 'Kunci Jawaban: ';
            correctP.appendChild(correctStrong);
            correctP.appendChild(document.createTextNode(`${letters[q.correct]}. ${q.options[q.correct]}`));
            ansWrap.appendChild(correctP);
        }
        card.appendChild(ansWrap);

        const expWrap = document.createElement('div');
        expWrap.className = 'p-3.5 rounded-xl bg-cockpit-900/80 border border-cockpit-700/60 text-xs text-slate-300 leading-relaxed';
        const expStrong = document.createElement('strong');
        expStrong.className = 'text-amber-400';
        expStrong.textContent = 'Pembahasan: ';
        expWrap.appendChild(expStrong);
        expWrap.appendChild(document.createTextNode(q.exp));
        card.appendChild(expWrap);

        reviewContainer.appendChild(card);
    });

    hideAllViews();
    document.getElementById('view-result').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ============================================================================
// CUSTOM DIALOG MODAL HELPERS
// ============================================================================
function openCustomModal(title, message, onConfirm) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-message').textContent = message;
    modalConfirmCallback = onConfirm;
    document.getElementById('custom-modal').classList.remove('hidden');
}

function closeCustomModal() {
    document.getElementById('custom-modal').classList.add('hidden');
    modalConfirmCallback = null;
}

document.getElementById('modal-btn-confirm').addEventListener('click', () => {
    if (typeof modalConfirmCallback === 'function') {
        const cb = modalConfirmCallback;
        closeCustomModal();
        cb();
    } else {
        closeCustomModal();
    }
});
