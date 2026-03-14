const $ = id => document.getElementById(id);
const messages = $('chat-messages');
const input = $('user-input');
const sendBtn = $('send-btn');
const POST = body => fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());

let history = [];
let pendingTool = null;
let busy = false;

const scroll = () => { messages.scrollTop = messages.scrollHeight; };

function addMsg(text, type) {
    const div = document.createElement('div');
    div.className = `message ${type}`;
    const p = document.createElement('p');
    p.textContent = text;
    div.append(p);
    messages.append(div);
    scroll();
    return div;
}

function applyResponse(data) {
    const text = data.response || (data.schedulingUrl ? "Here's your link below." : "");
    if (text) { addMsg(text, 'bot'); history.push({ role: 'assistant', content: text }); }
    if (data.schedulingUrl) {
        const card = document.createElement('div');
        card.className = 'scheduling-card';
        card.innerHTML = `<h3>${data.eventName || 'Schedule a Meeting'}</h3>${data.duration ? `<p>${data.duration} minutes</p>` : ''}<a href="${data.schedulingUrl}" target="_blank">Open Calendar</a>`;
        messages.append(card);
        scroll();
    }
}

function addApproval(msgDiv, toolCall) {
    const box = document.createElement('div');
    box.className = 'tool-buttons';
    const ok = document.createElement('button');
    ok.className = 'tool-btn approve';
    ok.textContent = toolCall.function === 'send_documents' ? 'Send Resume' : 'Get Link';
    ok.onclick = async () => {
        box.innerHTML = '<em>Processing...</em>';
        try {
            const data = await POST({ message: '', history: history.slice(-6), toolExecutionData: toolCall });
            box.remove();
            applyResponse(data);
        } catch { box.innerHTML = '<em>Failed. Please try again.</em>'; }
        pendingTool = null;
    };
    const cancel = document.createElement('button');
    cancel.className = 'tool-btn cancel';
    cancel.textContent = 'Cancel';
    cancel.onclick = () => { box.innerHTML = '<em>Cancelled</em>'; pendingTool = null; };
    box.append(ok, cancel);
    msgDiv.append(box);
}

sendBtn.addEventListener('click', go);
input.addEventListener('keypress', e => { if (e.key === 'Enter') go(); });

async function go() {
    const text = input.value.trim();
    if (!text || busy) return;
    busy = true;
    sendBtn.disabled = true;
    input.value = '';
    addMsg(text, 'user');
    history.push({ role: 'user', content: text });
    const thinking = addMsg('Thinking...', 'bot thinking');
    try {
        const data = await POST({ message: text, history: history.slice(-6) });
        thinking.remove();
        if (data.error) addMsg(data.error, 'bot');
        else if (data.toolCall?.requiresApproval) {
            pendingTool = data.toolCall;
            addApproval(addMsg(data.response, 'bot'), data.toolCall);
            history.push({ role: 'assistant', content: data.response });
        } else applyResponse(data);
    } catch {
        thinking.remove();
        addMsg('Sorry, something went wrong. Please try again.', 'bot');
    }
    busy = false;
    sendBtn.disabled = false;
    input.focus();
}
