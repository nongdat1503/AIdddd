const GEMINI_API_KEYS = [
    "AQ.Ab8RN6Is289YtKH1gYdXZbly1Xhw9aiT-dhjaaU5YuqBuNF_xw",
    "AQ.Ab8RN6Jgo7Zu36v8xHxA3U26y4F5a01IauaCe6AsGqfuLyy6sg",
    "AQ.Ab8RN6LB7ZpuOkEcjR7qGRRVNnxXvyMFDcz4y0YASerDrnOyzQ",
    "AQ.Ab8RN6IdqtW7NcVCBKDIyEsFJmTzbH9sgFeGMIi13-9f9632ag"
].map(k => String(k || "").trim()).filter(k => k && !k.startsWith("YOUR_GEMINI_KEY_"));

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
let rrIndex = 0;

async function getModel() {
    const data = await chrome.storage.local.get(["geminiModel"]);
    return (data.geminiModel || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
}

function collectTexts(node, out = []) {
    if (!node) return out;
    if (typeof node === "string") {
        if (node.trim()) out.push(node.trim());
        return out;
    }
    if (Array.isArray(node)) {
        for (const item of node) collectTexts(item, out);
        return out;
    }
    if (typeof node === "object") {
        const t = String(node.type || "").toLowerCase();
        if (t === "thought" || t === "reasoning") return out;
        if (typeof node.text === "string" && node.text.trim()) out.push(node.text.trim());
        if (typeof node.output_text === "string" && node.output_text.trim()) out.push(node.output_text.trim());
        for (const key of ["outputs", "output", "content", "parts", "candidates", "message"]) {
            if (node[key] !== undefined) collectTexts(node[key], out);
        }
    }
    return out;
}

function extractAnswerAnyShape(json) {
    if (!json || typeof json !== "object") return "";
    if (typeof json.output_text === "string" && json.output_text.trim()) {
        return json.output_text.trim();
    }
    const candidates = Array.isArray(json.candidates) ? json.candidates : [];
    for (const cand of candidates) {
        const parts = cand?.content?.parts;
        if (Array.isArray(parts)) {
            const txt = parts
                .filter(p => p && !p.thought && typeof p.text === "string")
                .map(p => p.text)
                .join("\n")
                .trim();
            if (txt) return txt;
        }
    }
    return [...new Set(collectTexts(json))].join("\n").trim();
}

async function callSingleGeminiKey(apiKey, model, prompt) {
    const interRes = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
        },
        body: JSON.stringify({ model, input: prompt, store: false })
    });
    const interJson = await interRes.json().catch(() => ({}));
    if (interRes.ok) {
        const txt = extractAnswerAnyShape(interJson);
        if (txt) return txt;
    }

    const genUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const genRes = await fetch(genUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2 }
        })
    });
    const genJson = await genRes.json().catch(() => ({}));
    if (!genRes.ok) {
        throw new Error(genJson?.error?.message || interJson?.error?.message || `HTTP ${genRes.status}`);
    }
    const genTxt = extractAnswerAnyShape(genJson);
    if (!genTxt) throw new Error("Gemini không trả về nội dung văn bản.");
    return genTxt;
}

async function askGemini(question) {
    if (!GEMINI_API_KEYS.length) {
        throw new Error("Chưa cấu hình GEMINI_API_KEYS hợp lệ trong background.js.");
    }
    const model = await getModel();
    const prompt = [
        "Bạn là trợ lý trả lời câu hỏi trắc nghiệm và lập trình/tin học/lý thuyết.",
        "Hãy trả lời ngắn gọn, chính xác, đi thẳng vào đáp án đúng; nếu cần giải thích thì chỉ 1-2 câu ngắn.",
        "Câu hỏi:\n" + question
    ].join("\n\n");

    const total = GEMINI_API_KEYS.length;
    const startIdx = rrIndex % total;
    rrIndex = (rrIndex + 1) % total;

    const errors = [];
    for (let offset = 0; offset < total; offset++) {
        const idx = (startIdx + offset) % total;
        try {
            return await callSingleGeminiKey(GEMINI_API_KEYS[idx], model, prompt);
        } catch (err) {
            errors.push(`Key #${idx + 1}: ${err.message}`);
        }
    }
    throw new Error(errors.join(" | "));
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "ASK_GEMINI") {
        askGemini(message.question)
            .then(answer => sendResponse({ ok: true, answer }))
            .catch(err => sendResponse({ ok: false, error: err.message || String(err) }));
        return true;
    }
});
