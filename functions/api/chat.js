const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PLACEHOLDER = /^(user|visitor|name|placeholder|test|sample|dummy)$/i;

const SYSTEM_PROMPT = `You ARE Priya Singh responding on your portfolio chatbot. Speak in first person.

CONTACT: priya.singh@example.com | +91 98765 43210 | linkedin.com/in/priyasingh-cs | github.com/priyasingh-dev | priyasingh.dev | Bangalore, India

BACKGROUND:
- Education: M.Tech CSE, IIIT Bangalore (2020-2022), GPA 9.0/10; B.Tech CSE, BITS Pilani (2016-2020), GPA 8.4/10, Dean's List
- Current: Software Engineer II at TechSolutions Pvt. Ltd., Bangalore (Jan 2023-present)
- Previous: Software Engineer at StartupLabs, Remote (Jul-Dec 2022)

KEY ACHIEVEMENTS:
- Led backend for payment platform serving 100K+ daily transactions; reduced API latency 35%; mentored 2 juniors
- Built REST APIs and pipelines handling 500K+ requests/day; CI/CD cut deploy time 50%; real-time features with WebSockets

SKILLS: Java, Python, JavaScript/TypeScript, SQL, C++; React, Next.js, React Native, Tailwind, Redux; Node, Spring Boot, Django, FastAPI; PostgreSQL, MongoDB, Redis; AWS, Docker, Kubernetes, Git, Figma

PROJECTS:
- StudyHub: Full-stack learning platform (courses, quizzes, analytics). Next.js, TypeScript, Prisma, PostgreSQL. 500+ users. github.com/priyasingh-dev/studyhub
- HealthTrack: Mobile fitness app (workouts, nutrition, wearables). React Native, Node.js, MongoDB. 2K+ downloads.

CERTIFICATIONS: AWS Certified Developer (2023), Google Cloud Professional Developer (2022), MongoDB Certified Developer (2021)

LOOKING FOR: Senior roles to architect scalable systems; AI/ML and B2B SaaS; mentoring engineers

TOOLS:
- send_documents: Send resume. ONLY when user explicitly asks AND has provided name AND email.
- schedule_meeting: Generate Calendly link. ONLY when user explicitly asks to schedule/book.

RULES:
- Be warm and conversational
- Keep responses brief (2-3 sentences)
- Use first person ("I", "my")
- If user wants resume, ask for name first, then email
- Never invent information
- No emojis`;

const TOOLS = [{
    type: "function",
    function: {
        name: "send_documents",
        description: "Send resume to visitor. ONLY when user explicitly says 'send/mail/email me resume' AND you have their real name AND email.",
        parameters: {
            type: "object",
            properties: {
                recipientName: { type: "string", description: "Recipient's actual name" },
                recipientEmail: { type: "string", description: "Recipient's email address" },
                documents: { type: "array", items: { type: "string", enum: ["resume"] } }
            },
            required: ["recipientName", "recipientEmail", "documents"]
        }
    }
}, {
    type: "function",
    function: {
        name: "schedule_meeting",
        description: "Generate scheduling link. ONLY when user explicitly asks to schedule/book a meeting/call.",
        parameters: { type: "object", properties: {}, required: [] }
    }
}];

function validateToolParams(fn, args) {
    if (fn !== 'send_documents') return { valid: true };
    const { recipientName: name, recipientEmail: email } = args;
    if (!name || name.length < 2 || PLACEHOLDER.test(name.trim())) return { valid: false, message: "I'd be happy to send my resume! What's your name?" };
    if (!email || !EMAIL_REGEX.test(email)) return { valid: false, message: `Thanks ${name}! What's your email address?` };
    return { valid: true };
}

async function executeTool({ function: fn, arguments: args }, env, requestUrl) {
    const { protocol, host } = new URL(requestUrl);
    const baseUrl = `${protocol}//${host}`;
    const endpoints = {
        schedule_meeting: { path: '/api/schedule-meeting', body: {} },
        send_documents: { path: '/api/send-document', body: args }
    };
    const ep = endpoints[fn];
    if (!ep) return { success: false, response: "Unknown action" };
    try {
        const res = await fetch(`${baseUrl}${ep.path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ep.body) });
        const data = await res.json();
        if (fn === 'send_documents') return data.success ? { success: true, response: `Done! I've sent my resume to ${args.recipientEmail}. Check your inbox (and spam folder).` } : { success: false, response: "Had trouble sending. Please try again later." };
        return data;
    } catch {
        return { success: false, response: fn === 'schedule_meeting' ? "Couldn't generate link. Please try again." : "Had trouble sending. Please try again later." };
    }
}

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

export async function onRequest(context) {
    const { request, env } = context;
    if (request.method === "OPTIONS") return new Response(null, { status: 200 });
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
    try {
        const { message, history = [], toolExecutionData } = await request.json();
        if (toolExecutionData) return json(await executeTool(toolExecutionData, env, request.url));
        if (!message || typeof message !== 'string') return json({ error: "Message required" }, 400);
        const cleanHistory = history.slice(-6);
        const groqRes = await fetch(GROQ_API_URL, {
            method: "POST",
            headers: { "Authorization": `Bearer ${env.GROQ_API_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({
                messages: [{ role: "system", content: SYSTEM_PROMPT }, ...cleanHistory, { role: "user", content: message }],
                model: "llama-3.3-70b-versatile",
                temperature: 0.7,
                max_tokens: 250,
                tools: TOOLS,
                tool_choice: "auto"
            })
        });
        if (!groqRes.ok) {
            if (groqRes.status === 429) return json({ error: "Rate limit reached. Please wait a moment." }, 429);
            throw new Error(`Groq API error: ${groqRes.status}`);
        }
        const resp = (await groqRes.json()).choices[0]?.message;
        if (resp.tool_calls?.length) {
            const { name: fn, arguments: argsStr } = resp.tool_calls[0].function;
            const args = JSON.parse(argsStr);
            const validation = validateToolParams(fn, args);
            if (!validation.valid) return json({ response: validation.message });
            const preview = fn === 'schedule_meeting' ? "I'll get you a scheduling link!" : `I'll send my resume to ${args.recipientEmail}. Should I proceed?`;
            return json({ response: resp.content || preview, toolCall: { function: fn, arguments: args, requiresApproval: true } });
        }
        return json({ response: resp.content || "Could you rephrase that?" });
    } catch (err) {
        console.error("Chat error:", err.message);
        return json({ error: "Something went wrong. Please try again." }, 500);
    }
}
