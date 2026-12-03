// Loads environment variables from server/.env (if present); real values are never committed.
require('dotenv').config({ path: __dirname + '/.env' });

const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MAX_TEXT_LENGTH = 15000;
const MAX_NOTES_LENGTH = 300;
const REQUEST_TIMEOUT_MS = 20000;

// System prompt instructing the model to extract four fields and reply with JSON only.
const SYSTEM_PROMPT = [
  'You extract structured data from a job posting.',
  'Given the raw text of a job posting, extract these fields:',
  '- company: the hiring company\'s name',
  '- position: the job title',
  '- location: the work location (city/region, or "Remote" if stated)',
  `- notes: a summary of the role, responsibilities and requirements, at most ${MAX_NOTES_LENGTH} characters`,
  'Reply with JSON only - no markdown, no code fences, no extra text.',
  'Use exactly these keys: company, position, location, notes.',
  'Use an empty string "" for anything not found in the text.',
].join('\n');

app.use(express.json());

// Health check: reports that the server is up.
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Extracts job fields from pasted text via OpenRouter; 400 on bad input, 502 on AI call or parse failure.
app.post('/api/extract', async (req, res) => {
  const text = req.body?.text;
  if (typeof text !== 'string' || text.trim() === '') {
    return res.status(400).json({ error: 'Body must include a non-empty string field "text".' });
  }
  if (text.length > MAX_TEXT_LENGTH) {
    return res.status(400).json({ error: `Field "text" must be at most ${MAX_TEXT_LENGTH} characters.` });
  }
  try {
    const result = await extractJobFields(text.trim());
    return res.json(result);
  } catch {
    return res.status(502).json({ error: 'Could not extract job fields from the AI response.' });
  }
});

// Returns JSON 400 instead of Express's default HTML for malformed JSON bodies.
app.use((err, req, res, next) => {
  res.status(400).json({ error: 'Malformed request body.' });
});

// Calls OpenRouter chat completions and returns validated { company, position, location, notes }.
async function extractJobFields(text) {
  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: text },
      ],
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`OpenRouter request failed with status ${response.status}.`);
  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || content.trim() === '') throw new Error('Empty AI response.');
  return validateExtraction(parseModelJson(content));
}

// Parses model output defensively, stripping markdown code fences and extracting the JSON object.
function parseModelJson(content) {
  let s = content.trim();
  const fence = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) s = fence[1].trim();
  try {
    return JSON.parse(s);
  } catch {
    const start = s.indexOf('{');
    const end = s.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(s.slice(start, end + 1));
    throw new Error('No JSON object in AI response.');
  }
}

// Checks that all four keys exist as strings and caps notes length.
function validateExtraction(value) {
  if (typeof value !== 'object' || value === null) throw new Error('AI response is not an object.');
  const { company, position, location, notes } = value;
  if ([company, position, location, notes].some((v) => typeof v !== 'string')) {
    throw new Error('AI response is missing required string fields.');
  }
  return { company, position, location, notes: notes.slice(0, MAX_NOTES_LENGTH) };
}

// Starts the HTTP server on PORT.
app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
