// ============================================================================
// FLEET & MODULE CONFIGURATION
// Tambahkan modul atau pesawat baru cukup dengan menambah entri di sini
// dan menaruh file bank soal JSON-nya di folder data/.
// ============================================================================
const MODULE_CONFIG = {
    c208: {
        id: 'c208',
        category: 'aircraft-rating',
        name: 'Cessna 208B Grand Caravan',
        shortName: 'C208B Caravan',
        badge: 'PT6A-114A • GARMIN G1000',
        headerSub: 'C208B GRAND CARAVAN • TYPE RATING',
        desc: 'Platform evaluasi dan latihan interaktif lengkap dengan kunci jawaban dan pembahasan teknis POH Cessna 208B Grand Caravan.',
        dataFile: 'data/aircraft/c208.json',
        examConfig: {
            maxQuestions: 100,
            durationMinutes: 90,
            practiceQuestions: 30,
            passingScore: 75
        },
        hasMaterial: true,
        materials: [
            {
                label: "Pilot's Operating Handbook",
                title: "Cessna 208B Grand Caravan — Pilot's Operating Handbook",
                embedUrl: "https://drive.google.com/file/d/1Ovou9wDMnq087IungbY-KOZTqC8qYLJy/preview",
                viewUrl: "https://drive.google.com/file/d/1Ovou9wDMnq087IungbY-KOZTqC8qYLJy/view?usp=sharing"
            }
        ]
    },
    seneca: {
        id: 'seneca',
        category: 'aircraft-rating',
        name: 'Piper PA-34-220T Seneca V',
        shortName: 'PA-34-220T Seneca V',
        badge: 'CONTINENTAL TSIO-360-RB • G1000',
        headerSub: 'PA-34-220T SENECA V • TYPE RATING',
        desc: 'Platform evaluasi dan latihan interaktif lengkap dengan kunci jawaban dan pembahasan teknis POH Piper PA-34-220T Seneca V.',
        dataFile: 'data/aircraft/seneca.json',
        examConfig: {
            maxQuestions: 100,
            durationMinutes: 90,
            practiceQuestions: 30,
            passingScore: 75
        },
        hasMaterial: true,
        materials: [
            {
                label: "POH Section 1-5",
                title: "Piper PA-34-220T Seneca V — POH Section 1-5",
                embedUrl: "https://drive.google.com/file/d/1uP0uUJy8SqMEj0fDtbwaBXgsCdh7a0tl/preview",
                viewUrl: "https://drive.google.com/file/d/1uP0uUJy8SqMEj0fDtbwaBXgsCdh7a0tl/view?usp=sharing"
            },
            {
                label: "POH Section 6-10",
                title: "Piper PA-34-220T Seneca V — POH Section 6-10",
                embedUrl: "https://drive.google.com/file/d/1_8v6gQBUKKfQxD8gl9CE-ySqhZ6MVsmf/preview",
                viewUrl: "https://drive.google.com/file/d/1_8v6gQBUKKfQxD8gl9CE-ySqhZ6MVsmf/view?usp=sharing"
            }
        ]
    },
    archer3: {
        id: 'archer3',
        category: 'aircraft-rating',
        name: 'Piper PA-28-181 Archer III',
        shortName: 'PA-28-181 Archer III',
        badge: 'LYCOMING O-360-A4M • GARMIN G1000',
        headerSub: 'PA-28-181 ARCHER III • CLASS RATING',
        desc: 'Platform evaluasi dan latihan interaktif lengkap dengan kunci jawaban dan pembahasan teknis POH Piper PA-28-181 Archer III (Garmin G1000 — Report VB-2266).',
        dataFile: 'data/aircraft/archer3.json',
        examConfig: {
            maxQuestions: 50,
            durationMinutes: 60,
            practiceQuestions: 30,
            passingScore: 75
        },
        hasMaterial: true,
        materials: [
            {
                label: "Pilot's Operating Handbook",
                title: "Piper PA-28-181 Archer III (G1000) — Pilot's Operating Handbook",
                embedUrl: "https://drive.google.com/file/d/1Epv68Af42tVw0RyBIla9urh2eH1TUU9Z/preview",
                viewUrl: "https://drive.google.com/file/d/1Epv68Af42tVw0RyBIla9urh2eH1TUU9Z/view?usp=sharing"
            }
        ]
    },
    cpl: {
        id: 'cpl',
        category: 'commercial-pilot',
        name: 'Commercial Pilot License (CPL)',
        shortName: 'CPL Examination',
        badge: 'CASR PART 61 • CPL QUESTION BANK',
        headerSub: 'COMMERCIAL PILOT LICENSE • EXAMINATION',
        desc: 'Bank soal persiapan ujian teori Commercial Pilot License (Air Law, Aircraft General Knowledge, Flight Performance, Navigation, Human Performance & Meteorology).',
        dataFile: 'data/cpl.json',
        examConfig: {
            maxQuestions: 100,
            durationMinutes: 90,
            practiceQuestions: 30,
            passingScore: 75
        },
        hasMaterial: false,
        materials: []
    },
    ir: {
        id: 'ir',
        category: 'instrument-rating',
        name: 'Instrument Rating (IR-A)',
        shortName: 'Instrument Rating',
        badge: 'CASR PART 61.65 • IR QUESTION BANK',
        headerSub: 'INSTRUMENT RATING (CPL / IR-A) • EXAMINATION',
        desc: 'Bank soal persiapan ujian teori Instrument Rating (IFR Regulations, Flight Instruments, Meteorology, Radio Navigation VOR/DME/ADF/ILS, Human Factors & IFR Procedures).',
        dataFile: 'data/ir.json',
        examConfig: {
            maxQuestions: 50,
            durationMinutes: 60,
            practiceQuestions: 30,
            passingScore: 75
        },
        hasMaterial: false,
        materials: []
    },
    airlaw: {
        id: 'airlaw',
        category: 'knowledge',
        name: 'Air Law (CASR & ICAO)',
        shortName: 'Air Law',
        badge: 'DGCA INDONESIA • CASR • UU NO. 1/2009',
        headerSub: 'AVIATION KNOWLEDGE • AIR LAW (001)',
        desc: 'Bank soal Air Law mengacu pada regulasi penerbangan Indonesia (CASR Part 1, 61, 67, 91, 121, 135, 170, 830, UU No. 1 Tahun 2009, dan ICAO Annex).',
        dataFile: 'data/knowledge/air-law.json',
        examConfig: {
            maxQuestions: 50,
            durationMinutes: 60,
            practiceQuestions: 30,
            passingScore: 70
        },
        hasMaterial: false,
        materials: []
    },
    agk: {
        id: 'agk',
        category: 'knowledge',
        name: 'Aircraft General Knowledge (AGK)',
        shortName: 'Aircraft General Knowledge',
        badge: 'DGCA INDONESIA • AGK (002) • SYSTEMS & INSTRUMENTS',
        headerSub: 'AVIATION KNOWLEDGE • AIRCRAFT GENERAL KNOWLEDGE (002)',
        desc: 'Bank soal Aircraft General Knowledge mencakup struktur pesawat, sistem hidrolik, kelistrikan, landing gear, instrumen pitot-statis, flight controls, serta aerodinamika dasar.',
        dataFile: 'data/knowledge/agk.json',
        examConfig: {
            maxQuestions: 50,
            durationMinutes: 60,
            practiceQuestions: 30,
            passingScore: 70
        },
        hasMaterial: false,
        materials: []
    }
};
