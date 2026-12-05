// MOCK AI companion. Real: call an LLM using process.env.LLM_API_KEY; keep it labelled "AI", add safety filters.
const lines = ['Interesting! Tell me more.', 'I am an AI, but I am happy to chat. What is your day like?', 'That sounds fun. What do you enjoy most about it?'];
exports.reply = (t) => (process.env.LLM_API_KEY ? '[LLM not wired yet] ' : '') + lines[t.length % lines.length];
