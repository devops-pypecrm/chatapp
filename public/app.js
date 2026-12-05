const $ = id => document.getElementById(id);
let token = localStorage.getItem('token'), user = null, billingMode = 'demo', convId = null, busy = false;

async function api(path, opts = {}) {
  const res = await fetch('/api' + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined });
  return res;
}
function addMsg(role, text) {
  const d = document.createElement('div'); d.className = 'msg ' + role; d.textContent = text;
  $('messages').appendChild(d); $('messages').scrollTop = 1e9; return d;
}
function renderPlan() {
  $('planInfo').textContent = user.plan === 'pro' ? `${user.email} · Pro (unlimited)` : `${user.email} · Free (${user.used}/${user.limit} today)`;
  $('upgrade').classList.toggle('hidden', user.plan === 'pro' && billingMode === 'stripe');
  $('upgrade').textContent = user.plan === 'pro' ? 'Switch to Free (demo)' : 'Upgrade to Pro';
}
async function loadList() {
  const list = await (await api('/conversations')).json(); const ul = $('convList'); ul.innerHTML = '';
  for (const c of list) {
    const li = document.createElement('li'); li.className = c.id === convId ? 'active' : '';
    const t = document.createElement('span'); t.textContent = c.title; li.appendChild(t);
    const x = document.createElement('span'); x.className = 'x'; x.textContent = '✕';
    x.onclick = async e => { e.stopPropagation(); await api('/conversations/' + c.id, { method: 'DELETE' }); if (convId === c.id) { convId = null; $('messages').innerHTML = ''; } loadList(); };
    li.appendChild(x); li.onclick = () => openConv(c.id); ul.appendChild(li);
  }
}
async function openConv(id) {
  convId = id; $('messages').innerHTML = '';
  for (const m of await (await api(`/conversations/${id}/messages`)).json()) addMsg(m.role, m.content);
  loadList();
}
async function boot() {
  const r = token && await api('/me');
  if (!r || !r.ok) { $('auth').classList.remove('hidden'); $('app').classList.add('hidden'); return; }
  const j = await r.json(); user = j.user; billingMode = j.billing;
  $('auth').classList.add('hidden'); $('app').classList.remove('hidden'); renderPlan(); loadList();
}
async function authenticate(kind) {
  const r = await api('/' + kind, { method: 'POST', body: { email: $('email').value, password: $('password').value } });
  const j = await r.json();
  if (!r.ok) { $('authErr').textContent = j.error; return; }
  token = j.token; localStorage.setItem('token', token); boot();
}
$('authForm').onsubmit = e => { e.preventDefault(); authenticate('login'); };
$('signupBtn').onclick = () => authenticate('signup');
$('logout').onclick = () => { localStorage.removeItem('token'); token = null; convId = null; boot(); };
$('newChat').onclick = async () => { const c = await (await api('/conversations', { method: 'POST' })).json(); await openConv(c.id); };
$('upgrade').onclick = async () => {
  if (user.plan === 'pro') { user = (await (await api('/billing/demo-plan', { method: 'POST', body: { plan: 'free' } })).json()).user; return renderPlan(); }
  const j = await (await api('/billing/checkout', { method: 'POST' })).json();
  if (j.url) location = j.url;
  else if (j.demo) { user = (await (await api('/billing/demo-plan', { method: 'POST', body: { plan: 'pro' } })).json()).user; renderPlan(); }
  else $('chatErr').textContent = j.error || 'Checkout failed';
};
$('input').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('chatForm').requestSubmit(); } };
$('chatForm').onsubmit = async e => {
  e.preventDefault(); if (busy) return;
  const text = $('input').value.trim(); if (!text) return;
  if (!convId) { const c = await (await api('/conversations', { method: 'POST' })).json(); convId = c.id; }
  $('input').value = ''; $('chatErr').textContent = ''; busy = true;
  addMsg('user', text); const out = addMsg('assistant', '');
  const res = await api(`/conversations/${convId}/messages`, { method: 'POST', body: { content: text } });
  if (!res.ok) { const j = await res.json(); out.remove(); $('chatErr').textContent = j.error; busy = false; return; }
  const reader = res.body.getReader(), dec = new TextDecoder(); let buf = '';
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true }); let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (!line.startsWith('data: ')) continue;
      const d = JSON.parse(line.slice(6));
      if (d.delta) { out.textContent += d.delta; $('messages').scrollTop = 1e9; }
      if (d.error) $('chatErr').textContent = d.error;
      if (d.user) { user = d.user; renderPlan(); }
    }
  }
  busy = false; loadList();
};
boot();
