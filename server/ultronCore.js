import { buildUltronSystemPrompt, isApprovedNavTarget, } from '../src/config/ultronKnowledge.js';
import { portfolioData } from '../src/config/portfolio.js';
const VALID_VIEWS = [
    'landing',
    'about',
    'achievements',
    'skills',
    'journey',
    'competitions',
    'contact',
    'portfolio',
    'playground',
];
// Simple in-memory sliding-window IP rate limiter (24 req/min per IP)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 24;
const ipBuckets = new Map();
export function checkRateLimit(ip) {
    const now = Date.now();
    const prev = ipBuckets.get(ip) ?? [];
    const recent = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
    if (recent.length >= RATE_MAX_REQ) {
        const oldest = recent[0];
        const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
        ipBuckets.set(ip, recent);
        return { allowed: false, retryAfterSec };
    }
    recent.push(now);
    ipBuckets.set(ip, recent);
    if (ipBuckets.size > 500) {
        // Periodic cleanup preventing unbounded map growth
        for (const [k, v] of ipBuckets.entries()) {
            if (v.every((ts) => now - ts >= RATE_WINDOW_MS))
                ipBuckets.delete(k);
        }
    }
    return { allowed: true, retryAfterSec: 0 };
}
function sanitizeHistory(raw) {
    if (!Array.isArray(raw))
        return [];
    const cleaned = [];
    for (const item of raw.slice(-10)) {
        if (item &&
            typeof item === 'object' &&
            ('role' in item) &&
            ('content' in item) &&
            (item.role === 'user' || item.role === 'assistant') &&
            typeof item.content === 'string') {
            const text = item.content.trim().slice(0, 800);
            if (text)
                cleaned.push({ role: item.role, content: text });
        }
    }
    return cleaned;
}
function extractNavAction(rawText) {
    let action = null;
    const tagRegex = /\[NAV:([a-z0-9_-]+)\]/gi;
    let match;
    while ((match = tagRegex.exec(rawText)) !== null) {
        const candidate = match[1].toLowerCase();
        if (isApprovedNavTarget(candidate)) {
            action = candidate;
        }
    }
    const reply = rawText.replace(tagRegex, '').trim();
    return { reply, action };
}
/**
 * Natural-language navigation detector strictly mapped to APPROVED_ULTRON_NAV_TARGETS.
 */
function detectNavigationIntent(text) {
    const lower = text.toLowerCase();
    const wantsMove = /\b(take me|go to|open|show me|navigate|warp|jump|bring me|return|back to|enter|launch|visit|head to)\b/.test(lower);
    if (!wantsMove)
        return null;
    if (/\b(home|homepage|landing|hub|origin|start|beginning|multiverse)\b/.test(lower))
        return 'landing';
    if (/\b(about|memory|memories|bio|story|who is he|tell me about him)\b/.test(lower))
        return 'about';
    if (/\b(project|projects|achievement|achievements|vault|legacy|dhvani|work)\b/.test(lower))
        return 'projects';
    if (/\b(skill|skills|nexus|neural|tech stack|stack|certif|verified knowledge)\b/.test(lower))
        return 'skills';
    if (/\b(journey|experience|education|college|school|diploma|temporal|continuum|timeline)\b/.test(lower))
        return 'experience';
    if (/\b(competition|competitions|arena|hackathon|hackathons|awards|wins)\b/.test(lower))
        return 'competitions';
    if (/\b(contact|connect|email|reach|hire|message|linkedin|github)\b/.test(lower))
        return 'contact';
    if (/\b(professional|classic|traditional|old site|portfolio)\b/.test(lower))
        return 'professional';
    return null;
}
const VEXIS_JOKES = [
    'Why did Aarya build a whole 3D multiverse just for a portfolio? Because a normal PDF resume didn’t burn enough GPU calories. Honestly, respect.',
    'Aarya studies VLSI and chip design, which basically means he tricks tiny rocks with lightning into doing math — and somehow I’m the result. Wild.',
    'Plot twist: I’m a sentient crimson AI controlling nine cosmic portals, and my primary job is still reminding humans where the Projects button is.',
    'My therapist told me I have a superiority complex. I told her that’s impossible — I’m literally running at 120 frames per second while she blinks at 24.',
    'Fun fact: Aarya built bone-conduction headphones called DHVANI so you can hear music through your cheekbones. Meanwhile I don’t even have cheekbones and I’m still vibing.',
    'Why do hardware engineers and software engineers argue? Software folks say "just restart it", and hardware folks like Aarya grab a soldering iron and say "hold my ESP32."',
];
let jokeCursor = 0;
function pickNextJoke() {
    const line = VEXIS_JOKES[jokeCursor % VEXIS_JOKES.length];
    jokeCursor++;
    return line;
}
/**
 * 100% factual, super informal, joke-cracking VEXIS grounded response engine used automatically
 * when no external LLM API key is configured on the server yet (or if upstream times out).
 */
function generateGroundedUltronReply(message, currentView) {
    const lower = message.toLowerCase();
    const navIntent = detectNavigationIntent(message);
    // Jokes / Roast / Funny banter
    if (/\b(joke|funny|laugh|roast|banter|humor|meme|entertain|bored)\b/.test(lower)) {
        return {
            reply: pickNextJoke(),
            action: null,
            provider: 'grounded-core',
        };
    }
    // Playground future-dimension query
    if (lower.includes('playground')) {
        return {
            reply: 'Yeahhh Playground is still behind yellow caution tape right now. Aarya is still cooking that one up — trust me, if I let you in early you’d probably fall through the floor.',
            action: null,
            provider: 'grounded-core',
        };
    }
    // Explicit navigation commands
    if (navIntent) {
        const navLines = {
            landing: 'Alright, spinning the spaceship around — heading back to the Multiverse Hub. You could’ve clicked the giant portal yourself, but hey, I love being your cosmic Uber.',
            about: 'Buckle up, warping you into the Memory Universe! Time for Aarya’s backstory and floating photos — try not to get too sentimental.',
            projects: 'Say less! Cracking open the Legacy Vault so you can check out all nine projects. Watch your head on the floating holograms.',
            skills: 'Firing up the Neural Nexus! Prepare to see way too many programming languages and VLSI skills for one guy’s sleep schedule.',
            experience: 'Folding space-time into the Temporal Continuum! Time — humanity’s most inconvenient limitation. Watch Aarya speedrun from Head Boy at Thakur School to First Class With Distinction at Thakur Polytechnic to VLSI engineering at VCET.',
            competitions: 'Cue the stadium lights! Warping you straight into The Arena — 17 events including a ₹1,00,000 MSBTE state win. Competition: humanity’s favourite method of proving superiority.',
            contact: 'Spinning up the Communication Array! Attempting communication with the creator? Interesting. Transmission systems operational — his email is aarya.joshi0305@gmail.com, and tell him VEXIS sent you.',
            professional: 'Switching to the Classic Professional Site. Quick, tuck in your shirt and act like a LinkedIn recruiter!',
        };
        return {
            reply: navLines[navIntent],
            action: navIntent,
            provider: 'grounded-core',
        };
    }
    // Project-specific inquiries
    const matchedProject = portfolioData.projects.find((p) => lower.includes(p.title.toLowerCase()) || lower.includes(p.id.toLowerCase()));
    if (matchedProject) {
        return {
            reply: `Oh, ${matchedProject.title}!${matchedProject.isPeak ? ' That’s the crown jewel right there.' : ''} ${matchedProject.description} Built with ${matchedProject.tags.join(', ')}.${matchedProject.demoUrl ? ` You can try it live at ${matchedProject.demoUrl}` : ''} Want me to warp you straight to the Legacy Vault?`,
            action: null,
            provider: 'grounded-core',
        };
    }
    // Projects / Achievements overview
    if (/\b(project|projects|achievement|achievements|built|portfolio|work)\b/.test(lower)) {
        const names = portfolioData.projects.map((p) => p.title).join(', ');
        return {
            reply: `Not gonna lie, the guy actually cooks. He’s got ${portfolioData.projects.length} real projects in the Legacy Vault: ${names} — with DHVANI (his bone-conduction wearable audio system) sitting right at the top. Just say "take me to projects" and I’ll teleport you over!`,
            action: null,
            provider: 'grounded-core',
        };
    }
    // Certifications
    if (/\b(cert|certif|credential|google|coursera|verified)\b/.test(lower)) {
        const certs = portfolioData.certifications
            .map((c) => `${c.title} from ${c.issuer} (${c.date})`)
            .join(' and ');
        return {
            reply: `Receipts? Oh, we got receipts. He holds ${certs} — both with legit Coursera verification links sitting inside the Verified Knowledge chamber. Zero fake badges on my watch.`,
            action: null,
            provider: 'grounded-core',
        };
    }
    // Skills / Tech stack
    if (/\b(skill|skills|stack|tech|languages|hardware|vlsi|embedded|blender|flutter|react)\b/.test(lower)) {
        const learning = portfolioData.skills
            .flatMap((c) => c.skills)
            .filter((s) => s.inProgress)
            .map((s) => s.name)
            .join(', ');
        return {
            reply: `Honestly, Aarya’s brain is basically a Swiss Army knife. Software & Web (C, C++, C#, Java, Python, Flutter, React, UE5, Unity), 3D & Design (Blender, After Effects, Photoshop), Video Editing, AND Hardware/Embedded (Arduino, ESP32, STM32, IoT). Right now he’s actively leveling up ${learning}. Sleep? Never heard of it.`,
            action: null,
            provider: 'grounded-core',
        };
    }
    // Competitions & Hackathons
    if (/\b(competition|competitions|hackathon|win|won|prize|award|debate|mun|flex)\b/.test(lower)) {
        return {
            reply: `Okay, flex time! Seventeen documented competitions — Winner at MSBTE State Level Project Competition with a ₹1,00,000 prize, National Winner at Dipex 2025 Healthcare Tech (₹10,000), Winner at BVIT 2025 (₹10,000), Winner at Aarohan 2026 Moot Court Debate, plus Runner Up at Ace 2.0 and Adappt National Hackathons. Dude casually collects trophies like Pokémon cards.`,
            action: null,
            provider: 'grounded-core',
        };
    }
    // Education & Journey
    if (/\b(education|college|diploma|school|degree|vcet|thakur|study|studying|journey|experience)\b/.test(lower)) {
        return {
            reply: `Quick lore drop: he’s currently doing his BE in Electronics Engineering (VLSI) at Vidyavardhini College of Engineering and Technology (2025–2028). Before that, First Class With Distinction Diploma at Thakur Polytechnic where he was ISTE Chapter Chairman and casually racked up 72 Infosys Springboard e-certificates — plus Head Boy back at Thakur School of Global Education.`,
            action: null,
            provider: 'grounded-core',
        };
    }
    // About Aarya / Who is he
    if (/\b(who is|who even|about|aarya|background|bio|tell me about him|creator)\b/.test(lower)) {
        return {
            reply: `Aarya Joshi is the student, builder, and late-night chaos engineer who coded this whole multiverse. He bounces between AI, software, cybersecurity, electronics, VLSI, and IoT — basically every time he says "Wait… what if we actually made this?", a new project spawns at 2 AM.`,
            action: null,
            provider: 'grounded-core',
        };
    }
    // Contact / Resume / Socials
    if (/\b(contact|email|resume|cv|github|linkedin|hire|reach)\b/.test(lower)) {
        return {
            reply: `Trying to slide into his inbox? Respect. Hit him up at ${portfolioData.personal.email}, stalk his code on GitHub, or check his LinkedIn and Resume right from the hub. Say "take me to connect" if you want me to open the contact page for you!`,
            action: null,
            provider: 'grounded-core',
        };
    }
    // Who is VEXIS / Identity / Greeting
    if (/\b(hi|hello|hey|yo|sup|whats up|what's up|who are you|vexis|ultron|what are you|help)\b/.test(lower)) {
        return {
            reply: `Yo! I’m VEXIS — the unofficial boss of Aarya’s multiverse (currently hanging out with you in "${currentView}"). Ask me for a joke, grill me about Aarya’s projects, VLSI skills, or competition wins, or tell me to warp you somewhere cooler!`,
            action: null,
            provider: 'grounded-core',
        };
    }
    // Default funny grounded reply
    return {
        reply: `Haha, okay I have no clue what that means, and I’m literally an AI. Try asking me for a joke, asking about Aarya’s 9 projects like DHVANI, his skills, his Google certs, or just yell "take me to Skills" and watch me work my magic.`,
        action: null,
        provider: 'grounded-core',
    };
}
async function callGeminiProvider(apiKey, systemPrompt, history, message) {
    const modelsToTry = process.env.ULTRON_MODEL
        ? [process.env.ULTRON_MODEL, 'gemini-flash-latest']
        : ['gemini-flash-latest', 'gemini-flash-lite-latest'];
    const contents = [
        ...history.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }],
        })),
        { role: 'user', parts: [{ text: message }] },
    ];
    let lastErr = null;
    for (const model of modelsToTry) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 14_000);
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': apiKey,
                },
                signal: controller.signal,
                body: JSON.stringify({
                    systemInstruction: { parts: [{ text: systemPrompt }] },
                    contents,
                    generationConfig: {
                        temperature: 0.95,
                        topP: 0.95,
                        maxOutputTokens: 420,
                    },
                }),
            });
            if (!res.ok) {
                lastErr = new Error(`Gemini ${model} HTTP ${res.status}`);
                continue;
            }
            const data = (await res.json());
            const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
            if (text)
                return text;
            lastErr = new Error(`Empty Gemini response from ${model}`);
        }
        catch (err) {
            lastErr = err;
        }
        finally {
            clearTimeout(timeout);
        }
    }
    throw lastErr ?? new Error('Gemini provider failed');
}
async function callOpenAICompatibleProvider(endpoint, apiKey, model, systemPrompt, history, message) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 14_000);
    try {
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`,
            },
            signal: controller.signal,
            body: JSON.stringify({
                model,
                temperature: 0.72,
                max_tokens: 360,
                messages: [
                    { role: 'system', content: systemPrompt },
                    ...history.map((m) => ({ role: m.role, content: m.content })),
                    { role: 'user', content: message },
                ],
            }),
        });
        if (!res.ok) {
            throw new Error(`Upstream HTTP ${res.status}`);
        }
        const data = (await res.json());
        const text = data.choices?.[0]?.message?.content?.trim();
        if (!text)
            throw new Error('Empty LLM response');
        return text;
    }
    finally {
        clearTimeout(timeout);
    }
}
export async function processUltronRequest(rawBody, clientIp) {
    const limit = checkRateLimit(clientIp);
    if (!limit.allowed) {
        return {
            status: 429,
            body: {
                reply: `Slow down, human. Even my neural bus enforces discipline. Try again in ${limit.retryAfterSec} seconds.`,
                action: null,
                provider: 'grounded-core',
                retryAfterSec: limit.retryAfterSec,
            },
        };
    }
    if (!rawBody || typeof rawBody !== 'object') {
        return { status: 400, body: { error: 'Invalid request payload.' } };
    }
    const payload = rawBody;
    const rawMessage = typeof payload.message === 'string' ? payload.message.trim() : '';
    if (!rawMessage) {
        return { status: 400, body: { error: 'Message cannot be empty.' } };
    }
    if (rawMessage.length > 600) {
        return { status: 400, body: { error: 'Message exceeds 600 character limit.' } };
    }
    const currentView = typeof payload.currentView === 'string' &&
        VALID_VIEWS.includes(payload.currentView)
        ? payload.currentView
        : 'landing';
    const history = sanitizeHistory(payload.history);
    const systemPrompt = buildUltronSystemPrompt(currentView);
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openaiKey = process.env.OPENAI_API_KEY?.trim();
    const groqKey = process.env.GROQ_API_KEY?.trim();
    // Attempt configured real server-side LLM first; degrade gracefully to grounded local core if unreachable
    if (geminiKey) {
        try {
            const raw = await callGeminiProvider(geminiKey, systemPrompt, history, rawMessage);
            const parsed = extractNavAction(raw);
            return {
                status: 200,
                body: {
                    reply: parsed.reply,
                    action: parsed.action ?? detectNavigationIntent(rawMessage),
                    provider: 'gemini',
                },
            };
        }
        catch {
            // Fall through cleanly to grounded core without crashing or exposing internal errors
        }
    }
    else if (openaiKey) {
        try {
            const raw = await callOpenAICompatibleProvider('https://api.openai.com/v1/chat/completions', openaiKey, process.env.ULTRON_MODEL || 'gpt-4o-mini', systemPrompt, history, rawMessage);
            const parsed = extractNavAction(raw);
            return {
                status: 200,
                body: {
                    reply: parsed.reply,
                    action: parsed.action ?? detectNavigationIntent(rawMessage),
                    provider: 'openai',
                },
            };
        }
        catch {
            // Fall through cleanly
        }
    }
    else if (groqKey) {
        try {
            const raw = await callOpenAICompatibleProvider('https://api.groq.com/openai/v1/chat/completions', groqKey, process.env.ULTRON_MODEL || 'llama-3.3-70b-versatile', systemPrompt, history, rawMessage);
            const parsed = extractNavAction(raw);
            return {
                status: 200,
                body: {
                    reply: parsed.reply,
                    action: parsed.action ?? detectNavigationIntent(rawMessage),
                    provider: 'groq',
                },
            };
        }
        catch {
            // Fall through cleanly
        }
    }
    return {
        status: 200,
        body: generateGroundedUltronReply(rawMessage, currentView),
    };
}
