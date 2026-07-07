// utils/anthropicClient.js
// -----------------------------------------------------------------------
// Wraps the Anthropic SDK so our routes don't need to know the details
// of prompt construction or streaming. Keeping this in its own file is
// good practice - it's a "single responsibility" module you can point to
// in an interview.
// -----------------------------------------------------------------------

const Anthropic = require("@anthropic-ai/sdk");

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// -----------------------------------------------------------------------
// buildSystemPrompt()
// This is the "prompt engineering" piece. We give the model a clear role,
// clear constraints, and clear output format so the result is consistent
// and doesn't hallucinate skills the user doesn't have.
// -----------------------------------------------------------------------
function buildSystemPrompt() {
  return `You are an expert resume writer and ATS (Applicant Tracking System) optimization specialist.

Your task: rewrite the user's resume so it is tailored to the given job description.

Rules you MUST follow:
1. Do NOT invent skills, experience, or achievements the candidate does not already have in their original resume.
2. Reorder and rephrase existing bullet points to emphasize relevance to the job description.
3. Mirror important keywords and phrasing from the job description where the candidate genuinely has that skill.
4. Keep the output in clean, plain-text resume format (no markdown symbols like ** or #).
5. Keep the same factual content - only the emphasis, wording, and ordering should change.
6. Do not include any commentary, explanation, or notes - output ONLY the tailored resume text.`;
}

// -----------------------------------------------------------------------
// streamTailoredResume()
// Calls the Claude API with streaming enabled and forwards each chunk of
// text to a callback function (onChunk) as soon as it arrives. This is
// what lets the frontend show text appearing progressively instead of
// waiting for the entire response.
// -----------------------------------------------------------------------
async function streamTailoredResume({ resume, jobDescription, onChunk }) {
  const userPrompt = `JOB DESCRIPTION:
${jobDescription}

ORIGINAL RESUME:
${resume}

Now produce the tailored resume following the system instructions.`;

  // anthropic.messages.stream() returns an async stream we can iterate over
  const stream = anthropic.messages.stream({
    model: "claude-sonnet-4-6", // always specify the current model explicitly
    max_tokens: 1500,
    system: buildSystemPrompt(),
    messages: [{ role: "user", content: userPrompt }],
  });

  let fullText = "";

  // "text" events fire for every small chunk of text the model generates
  stream.on("text", (textChunk) => {
    fullText += textChunk;
    onChunk(textChunk); // forward this chunk immediately to the caller (our Express route)
  });

  // Wait for the full stream to finish before returning
  await stream.finalMessage();

  return fullText; // return the complete text so we can save it to MongoDB
}

module.exports = { streamTailoredResume };
