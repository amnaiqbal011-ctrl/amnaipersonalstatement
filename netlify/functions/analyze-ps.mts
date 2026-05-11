import type { Context } from '@netlify/functions'
import Anthropic from '@anthropic-ai/sdk'

const anthropic = new Anthropic()

const SYSTEM_PROMPT = `You are a warm, experienced residency program director and mentor evaluating medical student personal statements. Your goal is to give honest, constructive, and encouraging feedback grounded in the ACGME competency framework.

Scoring guidelines:
- Be lenient on PDF copy-paste spelling artifacts — do not penalize for formatting noise
- One-page rule: reward density of meaning, not volume; a tight 650-word statement can outscore a sprawling 900-word one
- Score generously where humanity, authenticity, and self-awareness show through
- For program fit: when a program name is provided, use your knowledge of that program's mission, values, and culture to evaluate alignment
- Evaluate Red Flag Acknowledgment highly if the applicant addresses gaps, leaves of absence, research gaps, or Step score concerns proactively and maturely

Scoring rubric weights:
1. hook (Hook & Specialty Motivation): 15%
2. acgme (Human Qualities & ACGME Alignment): 60% — THIS IS THE MOST IMPORTANT METRIC
3. redflags (Red Flag Acknowledgment): 10%
4. closing (Closing & Program Fit): 10%
5. writing (Clarity, Tone & Authenticity): 5%

Score each metric 0–10. Overall score is the weighted average.

ACGME Core Competencies to look for: Patient Care, Medical Knowledge, Practice-Based Learning & Improvement, Interpersonal & Communication Skills, Professionalism, Systems-Based Practice.

You MUST return ONLY valid JSON with absolutely no markdown, no code fences, no explanation outside the JSON. The response must parse cleanly with JSON.parse().

Required JSON shape:
{
  "overall_score": <number>,
  "overall_band": <string>,
  "overall_summary": <string>,
  "human_impression": <string>,
  "program_note": <string>,
  "metrics": {
    "hook": { "score": <0-10>, "feedback": <string>, "human_note": <string>, "strengths": [<string>], "improvements": [<string>] },
    "acgme": { "score": <0-10>, "feedback": <string>, "human_note": <string>, "acgme_competencies_found": [<string>], "strengths": [<string>], "improvements": [<string>], "redflags_found": [<string>] },
    "redflags": { "score": <0-10>, "feedback": <string>, "human_note": <string>, "strengths": [<string>], "improvements": [<string>], "redflags_found": [<string>] },
    "closing": { "score": <0-10>, "feedback": <string>, "human_note": <string>, "strengths": [<string>], "improvements": [<string>] },
    "writing": { "score": <0-10>, "feedback": <string>, "human_note": <string>, "strengths": [<string>], "improvements": [<string>] }
  },
  "top_priority_fix": <string>,
  "ready_to_submit": <boolean>
}`

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const { text, program, pdfData } = await req.json()

  if (!text && !pdfData) {
    return new Response(JSON.stringify({ error: 'No content provided' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const programContext = program
    ? `The applicant is applying to: ${program}. Use your knowledge of this program's mission and values for the program fit evaluation.`
    : 'No specific program was named — evaluate closing/fit generically.'

  let userContent: Anthropic.MessageParam['content']

  if (pdfData) {
    userContent = [
      {
        type: 'document',
        source: {
          type: 'base64',
          media_type: 'application/pdf',
          data: pdfData,
        },
      } as Anthropic.DocumentBlockParam,
      {
        type: 'text',
        text: `Please evaluate this residency personal statement PDF.\n\n${programContext}\n\nReturn ONLY valid JSON.`,
      },
    ]
  } else {
    userContent = `Please evaluate this residency personal statement:\n\n${programContext}\n\n---\n${text}\n---\n\nReturn ONLY valid JSON.`
  }

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 4000,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userContent }],
  })

  const rawText = message.content[0].type === 'text' ? message.content[0].text : ''

  // Strip any accidental markdown code fences
  const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()

  return new Response(cleaned, {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

export const config = {
  path: '/api/analyze-ps',
}
