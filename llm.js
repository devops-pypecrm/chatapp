// Streams assistant text. Uses any OpenAI-compatible API; falls back to a demo reply with no key.
async function* streamReply({ messages, model, env = process.env }) {
  if (!env.OPENAI_API_KEY) {
    const last = messages[messages.length - 1]?.content || '';
    const text = `Demo mode (no OPENAI_API_KEY set). You said: "${last.slice(0, 200)}". Add a key in .env to get real answers.`;
    for (const w of text.split(/(\s+)/)) { yield w; await new Promise(r => setTimeout(r, 15)); }
    return;
  }
  const base = (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.OPENAI_API_KEY}` },
    body: JSON.stringify({ model, messages, stream: true })
  });
  if (!res.ok || !res.body) throw new Error(`LLM error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const dec = new TextDecoder();
  let buf = '';
  for await (const chunk of res.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;
      try {
        const delta = JSON.parse(data).choices?.[0]?.delta?.content;
        if (delta) yield delta;
      } catch {}
    }
  }
}
module.exports = { streamReply };
