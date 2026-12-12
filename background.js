const DEFAULT_API_KEY = "AQ.Ab8RN6Je7_dDbK0z1wdyB2otGTRYAund7a9my2o87esGOtB80Q"; // Dán API key của bạn vào đây
const DEFAULT_MODEL = "gemini-3.5-flash-lite";

async function getConfig() {
    const data = await chrome.storage.local.get(["geminiModel"]);
    return {
        apiKey: DEFAULT_API_KEY.trim(),
        model: (data.geminiModel || DEFAULT_MODEL).trim() || DEFAULT_MODEL
    };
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

    const collected = collectTexts(json);
    const unique = [...new Set(collected)];
    return unique.join("\n").trim();
}

async function callInteractionsApi(apiKey, model, prompt) {
    const endpoint = "https://generativelanguage.googleapis.com/v1beta/interactions";
    const res = await fetch(endpoint, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
            model,
            input: prompt,
            store: false
        })
    });

    const json = await res.json().catch(() => ({}));
    console.log("[ExamHelper] Interactions raw response:", json);

    if (!res.ok) {
        const msg = json?.error?.message || `HTTP ${res.status}`;
        throw new Error(msg);
    }
    return extractAnswerAnyShape(json);
}

async function callGenerateContentApi(apiKey, model, prompt) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(endpoint, {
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

    const json = await res.json().catch(() => ({}));
    console.log("[ExamHelper] generateContent raw response:", json);

    if (!res.ok) {
        const msg = json?.error?.message || `HTTP ${res.status}`;
        throw new Error(msg);
    }
    return extractAnswerAnyShape(json);
}

async function askGemini(question) {
    const { apiKey, model } = await getConfig();
    if (!apiKey) {
        throw new Error("Chưa cấu hình DEFAULT_API_KEY trong background.js.");
    }

    const prompt = [
        "Bạn là trợ lý trả lời câu hỏi trắc nghiệm và lập trình/tin học/lý thuyết.",
        "Hãy trả lời ngắn gọn, chính xác, đi thẳng vào đáp án đúng; nếu cần giải thích thì chỉ 1-2 câu ngắn.",
        "Câu hỏi:\n" + question
    ].join("\n\n");

    let answer = "";
    try {
        answer = await callInteractionsApi(apiKey, model, prompt);
    } catch (err) {
        console.warn("[ExamHelper] Interactions failed, trying generateContent:", err.message);
    }

    if (!answer) {
        answer = await callGenerateContentApi(apiKey, model, prompt);
    }

    if (!answer) {
        throw new Error("Cả Interactions API và generateContent đều không trả về văn bản.");
    }

    return answer;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "ASK_GEMINI") {
        askGemini(message.question)
            .then(answer => sendResponse({ ok: true, answer }))
            .catch(err => sendResponse({ ok: false, error: err.message || String(err) }));
        return true;
    }
});
