const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" };

export async function onRequest(context) {
    if (context.request.method === "OPTIONS") return new Response(null, { status: 200, headers: CORS });
    const res = await context.next();
    Object.entries(CORS).forEach(([k, v]) => res.headers.set(k, v));
    return res;
}
