#!/usr/bin/env node
/**
 * Validator otomatis untuk seluruh bank soal JSON di folder data/.
 * Jalankan dengan: node scripts/validate-questions.js
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');

function collectJsonFiles(dir) {
    let files = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            files = files.concat(collectJsonFiles(fullPath));
        } else if (entry.isFile() && entry.name.endsWith('.json')) {
            files.push(fullPath);
        }
    }
    return files;
}

const jsonFiles = collectJsonFiles(DATA_DIR);
let totalQuestions = 0;
let errors = 0;

for (const filePath of jsonFiles) {
    const relPath = path.relative(path.join(__dirname, '..'), filePath);
    let data;
    try {
        data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (err) {
        console.error(`[ERROR] ${relPath}: JSON tidak valid -> ${err.message}`);
        errors++;
        continue;
    }

    if (!Array.isArray(data)) {
        console.error(`[ERROR] ${relPath}: Root JSON harus berupa array.`);
        errors++;
        continue;
    }

    const seenQuestions = new Set();
    const seenIds = new Set();

    data.forEach((item, idx) => {
        const loc = `${relPath}[${idx}]`;
        if (!item || typeof item !== 'object') {
            console.error(`[ERROR] ${loc}: Item harus berupa object.`);
            errors++;
            return;
        }
        if (typeof item.q !== 'string' || item.q.trim().length === 0) {
            console.error(`[ERROR] ${loc}: Field "q" wajib diisi string.`);
            errors++;
        } else {
            const norm = item.q.trim().toLowerCase();
            if (seenQuestions.has(norm)) {
                console.error(`[ERROR] ${loc}: Soal duplikat terdeteksi -> "${item.q.slice(0, 60)}..."`);
                errors++;
            }
            seenQuestions.add(norm);
        }

        if (item.id) {
            if (seenIds.has(item.id)) {
                console.error(`[ERROR] ${loc}: ID duplikat "${item.id}".`);
                errors++;
            }
            seenIds.add(item.id);
        }

        if (!Array.isArray(item.options) || item.options.length < 2) {
            console.error(`[ERROR] ${loc}: Field "options" harus array minimal 2 pilihan.`);
            errors++;
        } else if (
            typeof item.correct !== 'number' ||
            !Number.isInteger(item.correct) ||
            item.correct < 0 ||
            item.correct >= item.options.length
        ) {
            console.error(`[ERROR] ${loc}: Field "correct" (${item.correct}) di luar rentang 0..${item.options.length - 1}.`);
            errors++;
        }

        if (typeof item.exp !== 'string' || item.exp.trim().length === 0) {
            console.error(`[ERROR] ${loc}: Field "exp" (pembahasan) wajib diisi.`);
            errors++;
        }
    });

    totalQuestions += data.length;
    console.log(`[OK] ${relPath}: ${data.length} soal valid`);
}

console.log(`\nTotal: ${jsonFiles.length} file, ${totalQuestions} soal.`);
if (errors > 0) {
    console.error(`Ditemukan ${errors} kesalahan validasi!`);
    process.exit(1);
}
console.log('Semua bank soal lulus validasi!');
