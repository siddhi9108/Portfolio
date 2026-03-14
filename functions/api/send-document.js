const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const YOUR_NAME = "Priya Singh";
const YOUR_EMAIL = "dishasawantt@gmail.com";
const RESUME_URL = "https://priyasingh.dev/resume.pdf";
const PORTFOLIO_URL = "https://priyasingh.dev";
const LINKEDIN_URL = "https://linkedin.com/in/priyasingh-cs";
const CALENDLY_URL = "https://calendly.com/priyasingh-dev";

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

export async function onRequest(context) {
    const { request, env } = context;
    if (request.method === "OPTIONS") return new Response(null, { status: 200 });
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
    try {
        const { recipientEmail, recipientName, documents } = await request.json();
        if (!recipientEmail || !recipientName || !Array.isArray(documents)) return json({ error: "Missing required fields" }, 400);
        if (!EMAIL_REGEX.test(recipientEmail)) return json({ error: "Invalid email" }, 400);
        if (!env.SENDGRID_API_KEY) return json({ success: false, error: "Email service not configured" }, 500);
        const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto"><h2 style="color:#667eea">Hi ${recipientName},</h2><p>Thanks for your interest! I'm sharing my resume with you.</p><div style="margin:24px 0"><a href="${RESUME_URL}" style="display:inline-block;padding:12px 24px;background:#667eea;color:#fff;text-decoration:none;border-radius:8px">Download Resume</a></div><div style="margin:24px 0"><a href="${CALENDLY_URL}" style="display:inline-block;padding:12px 24px;background:#10b981;color:#fff;text-decoration:none;border-radius:8px">Schedule a Call</a></div><hr style="margin:24px 0;border:none;border-top:1px solid #eee"><p>Best regards,<br><strong>${YOUR_NAME}</strong></p><p style="font-size:14px;color:#666">${YOUR_EMAIL} | <a href="${PORTFOLIO_URL}" style="color:#667eea">Portfolio</a> | <a href="${LINKEDIN_URL}" style="color:#667eea">LinkedIn</a></p></div>`;
        const text = `Hi ${recipientName},\n\nThanks for your interest! Here's my resume:\n${RESUME_URL}\n\nSchedule a call: ${CALENDLY_URL}\n\nBest regards,\n${YOUR_NAME}\n${YOUR_EMAIL}`;
        const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
            method: "POST",
            headers: { "Authorization": `Bearer ${env.SENDGRID_API_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({
                personalizations: [{ to: [{ email: recipientEmail, name: recipientName }] }],
                from: { email: YOUR_EMAIL, name: YOUR_NAME },
                subject: `${YOUR_NAME} - Resume`,
                content: [{ type: "text/plain", value: text }, { type: "text/html", value: html }]
            })
        });
        if (res.ok || res.status === 202) return json({ success: true, documentsSent: ["resume"] });
        console.error("SendGrid error:", res.status);
        return json({ success: false, error: "Failed to send email" }, 500);
    } catch (err) {
        console.error("Send document error:", err.message);
        return json({ error: "Failed to send" }, 500);
    }
}
