// =================================================================
// LOGIC XỬ LÝ V17 - OFFLINE + CACHE + TỰ ĐỘNG HỎI GEMINI
// =================================================================

var DATA = [];
if (typeof QUESTION_BANK !== 'undefined') {
    DATA = QUESTION_BANK;
    console.log("ExamHelper: Loaded " + DATA.length + " questions.");
} else {
    DATA = [{ "q": "Lỗi", "a": "Chưa nạp file data.js!" }];
}

function normalize(str) {
    return String(str)
        .normalize('NFC')
        .toLowerCase()
        .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, ' ')
        .replace(/[“”„‟]/g, '"')
        .replace(/[‘’‚‛]/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

function compact(str) {
    return str.replace(/[^\p{L}\p{N}]/gu, '');
}

function tokens(str) {
    return str.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

const INDEX = DATA.map(item => {
    const n = normalize(item.q);
    return { item, n, c: compact(n), words: new Set(tokens(n)) };
});

function highlightCode(text) {
    if (!text.includes('{') && !text.includes(';') && !text.includes('(')) {
        return escapeHtml(text);
    }
    let code = escapeHtml(text);
    const kw = /\b(int|float|double|char|void|bool|return|if|else|while|for|cout|cin|endl|main)\b/g;
    return code
        .replace(/(".*?")/g, '<span style="color:#ce9178">$1</span>')
        .replace(kw, '<span style="color:#569cd6; font-weight:bold">$1</span>')
        .replace(/(?<!#|&)\b(\d+)\b/g, '<span style="color:#b5cea8">$1</span>')
        .replace(/(\/\/.*)/g, '<span style="color:#6a9955">$1</span>');
}

try {
    const oldCmd = document.getElementById('gemini-cmd-v14');
    if (oldCmd) oldCmd.remove();

    let autoAskGemini = true;
    let searchSeq = 0;
    let selectionTimer = null;

    // --- GIAO DIỆN ---
    const cmd = document.createElement('div');
    cmd.id = 'gemini-cmd-v14';
    cmd.style.cssText = `
        position: fixed; top: 50px; right: 50px; width: 600px; max-width: 90%;
        background: rgba(30, 30, 30, 0.95); color: #d4d4d4; font-family: 'Consolas', monospace;
        border: 1px solid #444; box-shadow: 0 20px 50px rgba(0,0,0,0.5);
        border-radius: 8px; z-index: 2147483647; display: none; overflow: hidden;
    `;

    // Header
    const header = document.createElement('div');
    header.style.cssText = `background: #333; padding: 8px; cursor: move; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #444;`;

    const title = document.createElement('span');
    title.innerText = `::: HELPER (${DATA.length} Qs) :::`;
    title.style.cssText = "font-size: 12px; font-weight: bold; color: #888;";

    const controlsRight = document.createElement('div');
    controlsRight.style.cssText = "display:flex; align-items:center; gap: 10px;";

    const aiToggleBtn = document.createElement('button');
    aiToggleBtn.type = "button";
    aiToggleBtn.innerText = "AI: ON";
    aiToggleBtn.title = "Bật/tắt tự động hỏi Gemini khi không có trong kho";
    aiToggleBtn.style.cssText = `
        background: #1f4e2b; color: #9be7a8; border: 1px solid #3c7a4b;
        border-radius: 4px; padding: 2px 7px; font-size: 11px; font-family: 'Consolas', monospace; cursor: pointer;
    `;
    aiToggleBtn.onclick = () => {
        autoAskGemini = !autoAskGemini;
        aiToggleBtn.innerText = autoAskGemini ? "AI: ON" : "AI: OFF";
        aiToggleBtn.style.background = autoAskGemini ? "#1f4e2b" : "#3a3a3a";
        aiToggleBtn.style.color = autoAskGemini ? "#9be7a8" : "#aaa";
        aiToggleBtn.style.borderColor = autoAskGemini ? "#3c7a4b" : "#555";
    };

    const opacityContainer = document.createElement('div');
    opacityContainer.style.cssText = "display:flex; align-items:center; gap: 5px;";
    opacityContainer.innerHTML = '<span style="font-size:10px">👻</span>';
    const range = document.createElement('input');
    range.type = "range"; range.min = "0.1"; range.max = "1"; range.step = "0.1"; range.value = "0.95";
    range.style.width = "60px";
    range.oninput = (e) => { cmd.style.opacity = e.target.value; };
    opacityContainer.appendChild(range);

    controlsRight.appendChild(aiToggleBtn);
    controlsRight.appendChild(opacityContainer);
    header.appendChild(title);
    header.appendChild(controlsRight);
    cmd.appendChild(header);

    // Input
    const inputContainer = document.createElement('div');
    inputContainer.style.cssText = "display:flex; padding:10px; background:rgba(37, 37, 38, 0.8); border-bottom:1px solid #333;";
    inputContainer.innerHTML = '<span style="color:#0f0; margin-right:10px; font-weight:bold;">➜</span>';
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Đang chờ bôi đen...';
    input.style.cssText = `flex: 1; background: transparent; border: none; outline: none; color: #fff; font-size: 16px; font-weight: bold; font-family: 'Consolas', monospace;`;
    inputContainer.appendChild(input);
    cmd.appendChild(inputContainer);

    // Output
    const output = document.createElement('div');
    output.style.cssText = `max-height: 450px; overflow-y: auto; padding: 15px;`;
    cmd.appendChild(output);
    document.body.appendChild(cmd);

    function renderItems(list, headerNote = "", allowSave = false) {
        output.innerHTML = '';
        if (headerNote) {
            const note = document.createElement('div');
            note.style.cssText = 'color:#d7ba7d; font-size:12px; margin-bottom:10px;';
            note.textContent = headerNote;
            output.appendChild(note);
        }

        list.forEach(item => {
            const div = document.createElement('div');
            div.style.cssText = `margin-bottom: 20px; padding-bottom: 15px; border-bottom: 1px dashed #444; font-size: 14px; line-height: 1.5;`;

            const qDiv = document.createElement('div');
            qDiv.style.cssText = `color: #9cdcfe; margin-bottom: 8px; display: flex; justify-content: space-between; gap: 10px; align-items: flex-start;`;

            const qText = document.createElement('span');
            qText.innerHTML = `Q: ${escapeHtml(item.q)}`;
            qDiv.appendChild(qText);

            if (allowSave) {
                const saveBtn = document.createElement('button');
                saveBtn.type = "button";
                saveBtn.innerText = "Lưu";
                saveBtn.style.cssText = `
                    flex-shrink: 0; background: #264f78; color: #fff; border: 1px solid #3c78b5;
                    border-radius: 4px; padding: 1px 6px; font-size: 11px; font-family: 'Consolas', monospace; cursor: pointer;
                `;
                saveBtn.onclick = async () => {
                    const key = "savedQa_" + compact(normalize(item.q)).slice(0, 60);
                    await chrome.storage.local.set({ [key]: { q: item.q, a: item.a, savedAt: Date.now() } });
                    saveBtn.innerText = "Đã lưu";
                };
                qDiv.appendChild(saveBtn);
            }

            const aDiv = document.createElement('div');
            aDiv.style.cssText = `color: #d4d4d4; background: rgba(0,0,0,0.3); padding: 10px; border-left: 3px solid #007acc; white-space: pre-wrap; font-family: 'Consolas', monospace; cursor:pointer;`;
            aDiv.title = "Click để copy";
            aDiv.innerHTML = highlightCode(item.a);
            aDiv.onclick = function () {
                navigator.clipboard.writeText(item.a);
                this.style.background = "#2a2d2e";
                setTimeout(() => this.style.background = "rgba(0,0,0,0.3)", 200);
            };

            div.appendChild(qDiv);
            div.appendChild(aDiv);
            output.appendChild(div);
        });
    }

    async function getCachedGemini(cacheKey) {
        const res = await chrome.storage.local.get(cacheKey);
        return res[cacheKey] || null;
    }

    async function setCachedGemini(cacheKey, payload) {
        await chrome.storage.local.set({ [cacheKey]: payload });
    }

    function requestGemini(question) {
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage({ type: "ASK_GEMINI", question }, (response) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }
                if (!response || !response.ok) {
                    reject(new Error(response?.error || "Lỗi không xác định từ Gemini."));
                    return;
                }
                resolve(response.answer);
            });
        });
    }

    // --- LOGIC TÌM KIẾM ---
    async function doSearch(keyword, options = {}) {
        const fromSelection = Boolean(options.fromSelection);
        const currentSeq = ++searchSeq;

        output.innerHTML = '';
        if (!keyword) return;

        const n = normalize(keyword);
        const c = compact(n);
        const words = tokens(n);
        if (c.length < 2) return;

        let results = [];
        let fuzzy = false;

        // 1. KHỚP CHÍNH XÁC ĐOẠN VĂN
        let hits = [];
        for (const e of INDEX) {
            let found;
            if (words.length === 1 && c.length < 6) {
                found = e.words.has(words[0]);
            } else {
                found = e.n.includes(n) || (c.length >= 6 && e.c.includes(c));
            }
            if (found) hits.push({ item: e.item, score: c.length / Math.max(e.c.length, 1) });
        }

        if (hits.length > 0) {
            hits.sort((a, b) => b.score - a.score);
            if (hits[0].score >= 0.85) {
                results = hits.filter(h => h.score >= hits[0].score - 0.05).slice(0, 2).map(x => x.item);
            } else {
                results = hits.slice(0, 8).map(x => x.item);
            }
        } else if (words.length >= 3) {
            // 2. DỰ PHÒNG GẦN GIỐNG TRONG KHO OFFLINE
            let cand = [];
            for (const e of INDEX) {
                let m = 0;
                for (const w of words) if (e.words.has(w)) m++;
                const cov = m / words.length;
                if (cov < 0.85) continue;
                const prec = m / Math.max(e.words.size, 1);
                cand.push({ item: e.item, score: cov * 0.7 + Math.min(prec * 2, 1) * 0.3 });
            }
            if (cand.length) {
                cand.sort((a, b) => b.score - a.score);
                const top = cand[0].score;
                results = cand.filter(x => x.score >= top - 0.1).slice(0, 5).map(x => x.item);
                fuzzy = true;
            }
        }

        if (results.length > 0) {
            const note = fuzzy ? '// Không có khớp chính xác trong kho - các câu gần giống nhất:' : '';
            renderItems(results, note, false);
            return;
        }

        // 3. KHÔNG CÓ TRONG KHO OFFLINE -> KIỂM TRA CACHE & GỌI GEMINI
        const cacheKey = "gemCache_" + c.slice(0, 120);
        const cached = await getCachedGemini(cacheKey);
        if (currentSeq !== searchSeq) return;

        if (cached && cached.a) {
            renderItems([{ q: keyword, a: cached.a }], '// Đáp án từ cache Gemini:', true);
            return;
        }

        const shouldCallAi = autoAskGemini && (!fromSelection || (c.length >= 8 && words.length >= 2));
        if (!shouldCallAi) {
            output.innerHTML = '<div style="color:#666; font-style:italic;">// Không tìm thấy kết quả trong kho...</div>';
            return;
        }

        output.innerHTML = '<div style="color:#569cd6; font-style:italic;">// Đang gửi câu hỏi cho Gemini...</div>';

        try {
            const answer = await requestGemini(keyword);
            if (currentSeq !== searchSeq) return;
            await setCachedGemini(cacheKey, { q: keyword, a: answer, createdAt: Date.now() });
            renderItems([{ q: keyword, a: answer }], '// Trả lời từ Gemini:', true);
        } catch (err) {
            if (currentSeq !== searchSeq) return;
            output.innerHTML = `<div style="color:#f48771; font-size:13px;">// Lỗi gọi Gemini: ${escapeHtml(err.message)}</div>`;
        }
    }

    input.addEventListener('input', (e) => doSearch(e.target.value, { fromSelection: false }));

    // --- TỰ ĐỘNG BẮT CHỮ KHI THẢ CHUỘT ---
    document.addEventListener('mouseup', (e) => {
        if (cmd.style.display !== 'none') {
            if (cmd.contains(e.target)) return;
            clearTimeout(selectionTimer);
            selectionTimer = setTimeout(() => {
                const text = window.getSelection().toString().trim();
                if (text && text.length > 1) {
                    input.value = text;
                    doSearch(text, { fromSelection: true });
                }
            }, 250);
        }
    });

    // --- PHÍM TẮT (Alt + X) & (Escape) ---
    document.addEventListener('keydown', (e) => {
        if (e.altKey && e.code === 'KeyX') {
            e.preventDefault();
            if (cmd.style.display === 'none') {
                cmd.style.display = 'block';
                input.focus();
                const text = window.getSelection().toString().trim();
                if (text) { input.value = text; doSearch(text, { fromSelection: true }); }
            } else {
                cmd.style.display = 'none';
            }
        }
        if (e.code === 'Escape' && cmd.style.display === 'block') {
            cmd.style.display = 'none';
        }
    });

    // --- KÉO THẢ BẢNG ---
    let isDragging = false, offsetX, offsetY;
    header.addEventListener('mousedown', (e) => {
        if (e.target === range || e.target === aiToggleBtn) return;
        isDragging = true;
        offsetX = e.clientX - cmd.offsetLeft;
        offsetY = e.clientY - cmd.offsetTop;
        header.style.cursor = 'grabbing';
    });

    document.addEventListener('mousemove', (e) => {
        if (isDragging) {
            let newTop = e.clientY - offsetY;
            if (newTop < 0) newTop = 0;
            cmd.style.left = (e.clientX - offsetX) + 'px';
            cmd.style.top = newTop + 'px';
        }
    });
    document.addEventListener('mouseup', () => { isDragging = false; header.style.cursor = 'move'; });

} catch (e) { console.error(e); }