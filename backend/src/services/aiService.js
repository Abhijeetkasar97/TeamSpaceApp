import { env } from '../config/env.js';

const hasGemini = Boolean(
  env.ai.geminiApiKey && !env.ai.geminiApiKey.startsWith('your_')
);
const hasOpenAI = Boolean(
  env.ai.openaiApiKey && !env.ai.openaiApiKey.startsWith('your_')
);

export const getActiveAiProvider = () => {
  if (env.ai.provider === 'openai' && hasOpenAI) return 'openai';
  if (hasGemini) return 'gemini';
  if (hasOpenAI) return 'openai';
  return 'builtin-heuristic';
};

export const callLLM = async ({ systemPrompt, userPrompt, jsonMode = false }) => {
  const provider = getActiveAiProvider();

  if (provider === 'gemini') {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${env.ai.geminiModel}:generateContent?key=${env.ai.geminiApiKey}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: jsonMode
          ? { responseMimeType: 'application/json', temperature: 0.4 }
          : { temperature: 0.5 },
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini API error: ${res.status}`);
    }
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return { provider: 'gemini', text };
  }

  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.ai.openaiApiKey}`,
      },
      body: JSON.stringify({
        model: env.ai.openaiModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: jsonMode ? { type: 'json_object' } : undefined,
        temperature: 0.4,
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenAI API error: ${res.status}`);
    }
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content || '';
    return { provider: 'openai', text };
  }

  return null;
};

export const tryParseJson = (text, fallback) => {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
};
