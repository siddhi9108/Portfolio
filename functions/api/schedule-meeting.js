const CALENDLY = {
    quick_chat: { url: "https://calendly.com/priyasingh-dev/15min", name: "15-Minute Call", duration: 15 },
    consultation: { url: "https://calendly.com/priyasingh-dev/30min", name: "30-Minute Meeting", duration: 30 },
    interview: { url: "https://calendly.com/priyasingh-dev/45min", name: "45-Minute Interview", duration: 45 }
};

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

export async function onRequest(context) {
    const { request } = context;
    if (request.method === "OPTIONS") return new Response(null, { status: 200 });
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
    try {
        const body = await request.json().catch(() => ({}));
        const meeting = CALENDLY[body.meetingType] || CALENDLY.consultation;
        return json({ success: true, schedulingUrl: meeting.url, eventName: meeting.name, duration: meeting.duration });
    } catch (err) {
        console.error("Schedule meeting error:", err.message);
        return json({ error: "Failed to generate link" }, 500);
    }
}
