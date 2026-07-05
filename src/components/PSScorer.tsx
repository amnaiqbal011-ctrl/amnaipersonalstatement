import { useState, useRef } from 'react'

// ─── Types ───────────────────────────────────────────────────────────────────

interface MetricResult {
  score: number
  feedback: string
  human_note: string
  strengths: string[]
  improvements: string[]
  acgme_competencies_found?: string[]
  redflags_found?: string[]
}

interface ScorerResult {
  overall_score: number
  overall_band: string
  overall_summary: string
  human_impression: string
  program_note: string
  metrics: {
    hook: MetricResult
    acgme: MetricResult
    redflags: MetricResult
    closing: MetricResult
    writing: MetricResult
  }
  top_priority_fix: string
  ready_to_submit: boolean
}

type InputMode = 'text' | 'pdf'

const MAX_PDF_BYTES = 4 * 1024 * 1024

// ─── Score helpers ────────────────────────────────────────────────────────────

const WEIGHTS = { hook: 0.15, acgme: 0.60, redflags: 0.10, closing: 0.10, writing: 0.05 }

function bandInfo(score: number): { label: string; color: string; description: string } {
  if (score <= 2) return { label: 'Needs Full Revision', color: '#ef4444', description: 'Significant work needed before submission.' }
  if (score <= 5) return { label: 'Developing — Keep Going', color: '#f97316', description: 'Shows potential but needs meaningful revision.' }
  if (score <= 8) return { label: 'Good — Almost There', color: '#eab308', description: 'A solid statement with targeted improvements needed.' }
  return { label: 'Stellar — Ready to Shine', color: '#22c55e', description: 'Exceptional statement ready for submission.' }
}

function recalc(result: ScorerResult): ScorerResult {
  const m = result.metrics
  const score = parseFloat(
    (
      m.hook.score * WEIGHTS.hook +
      m.acgme.score * WEIGHTS.acgme +
      m.redflags.score * WEIGHTS.redflags +
      m.closing.score * WEIGHTS.closing +
      m.writing.score * WEIGHTS.writing
    ).toFixed(1)
  )
  const band = bandInfo(score)
  return {
    ...result,
    overall_score: score,
    overall_band: band.label,
    ready_to_submit: score >= 9,
  }
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function ScoreRing({ score, size = 80 }: { score: number; size?: number }) {
  const radius = (size - 10) / 2
  const circ = 2 * Math.PI * radius
  const dash = (score / 10) * circ
  const { color } = bandInfo(score)
  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#e2e8f0" strokeWidth={8} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={8}
        strokeDasharray={`${dash} ${circ - dash}`}
        strokeLinecap="round"
        style={{ transition: 'stroke-dasharray 0.8s ease' }}
      />
      <text
        x="50%"
        y="50%"
        textAnchor="middle"
        dominantBaseline="central"
        style={{ transform: 'rotate(90deg)', transformOrigin: 'center', fontSize: size / 4, fontWeight: 700, fill: color }}
      >
        {score}
      </text>
    </svg>
  )
}

function BarMini({ score, color }: { score: number; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ flex: 1, height: 8, background: '#e2e8f0', borderRadius: 4, overflow: 'hidden' }}>
        <div
          style={{
            height: '100%',
            width: `${(score / 10) * 100}%`,
            background: color,
            borderRadius: 4,
            transition: 'width 0.8s ease',
          }}
        />
      </div>
      <span style={{ fontSize: 12, fontWeight: 600, color, minWidth: 30 }}>{score}/10</span>
    </div>
  )
}

function MetricCard({
  label,
  weight,
  metric,
  active,
  onToggle,
}: {
  label: string
  weight: string
  metric: MetricResult
  active: boolean
  onToggle: () => void
}) {
  const { color } = bandInfo(metric.score)
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 14,
        boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
        marginBottom: 12,
        overflow: 'hidden',
        border: active ? `2px solid ${color}` : '2px solid transparent',
        transition: 'border-color 0.2s',
      }}
    >
      <button
        onClick={onToggle}
        style={{
          width: '100%',
          padding: '14px 18px',
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          textAlign: 'left',
        }}
      >
        <ScoreRing score={metric.score} size={64} />
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: '#1e293b' }}>{label}</div>
          <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>Weight: {weight}</div>
          <BarMini score={metric.score} color={color} />
        </div>
        <span style={{ fontSize: 20, color: '#94a3b8' }}>{active ? '▲' : '▼'}</span>
      </button>

      {active && (
        <div style={{ padding: '0 18px 18px' }}>
          <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.6, marginBottom: 12 }}>{metric.feedback}</p>

          {metric.human_note && (
            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 14px', marginBottom: 12 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#15803d' }}>💬 Mentor Note: </span>
              <span style={{ fontSize: 13, color: '#166534' }}>{metric.human_note}</span>
            </div>
          )}

          {metric.acgme_competencies_found && metric.acgme_competencies_found.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#4f46e5', marginBottom: 6 }}>ACGME Competencies Found</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {metric.acgme_competencies_found.map((c, i) => (
                  <span key={i} style={{ background: '#ede9fe', color: '#5b21b6', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}

          {metric.redflags_found && metric.redflags_found.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#dc2626', marginBottom: 6 }}>Red Flags Found</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {metric.redflags_found.map((f, i) => (
                  <span key={i} style={{ background: '#fee2e2', color: '#991b1b', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
                    {f}
                  </span>
                ))}
              </div>
            </div>
          )}

          {metric.strengths.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#059669', marginBottom: 4 }}>✓ Strengths</div>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {metric.strengths.map((s, i) => (
                  <li key={i} style={{ fontSize: 13, color: '#374151', marginBottom: 3 }}>{s}</li>
                ))}
              </ul>
            </div>
          )}

          {metric.improvements.length > 0 && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#d97706', marginBottom: 4 }}>↑ Areas to Improve</div>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {metric.improvements.map((s, i) => (
                  <li key={i} style={{ fontSize: 13, color: '#374151', marginBottom: 3 }}>{s}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Download Report ──────────────────────────────────────────────────────────

function downloadReport(result: ScorerResult, program: string) {
  const { color, label } = bandInfo(result.overall_score)
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })

  const metricRows = (
    [
      { id: 'hook', label: 'Hook & Specialty Motivation', weight: '15%' },
      { id: 'acgme', label: 'Human Qualities & ACGME Alignment', weight: '60%' },
      { id: 'redflags', label: 'Red Flag Acknowledgment', weight: '10%' },
      { id: 'closing', label: 'Closing & Program Fit', weight: '10%' },
      { id: 'writing', label: 'Clarity, Tone & Authenticity', weight: '5%' },
    ] as const
  )
    .map(({ id, label: mLabel, weight }) => {
      const m = result.metrics[id as keyof typeof result.metrics]
      const mc = bandInfo(m.score).color
      const acgmeSection =
        'acgme_competencies_found' in m && m.acgme_competencies_found && m.acgme_competencies_found.length
          ? `<p><strong>ACGME Competencies:</strong> ${m.acgme_competencies_found.map((c) => `<span style="background:#ede9fe;color:#5b21b6;padding:2px 8px;border-radius:12px;font-size:12px">${c}</span>`).join(' ')}</p>`
          : ''
      const rfSection =
        'redflags_found' in m && (m as MetricResult).redflags_found && (m as MetricResult).redflags_found!.length
          ? `<p><strong>Red Flags:</strong> ${(m as MetricResult).redflags_found!.map((f) => `<span style="background:#fee2e2;color:#991b1b;padding:2px 8px;border-radius:12px;font-size:12px">${f}</span>`).join(' ')}</p>`
          : ''
      return `<div style="background:#fff;border-radius:12px;padding:20px;margin-bottom:16px;box-shadow:0 2px 6px rgba(0,0,0,0.06)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <div><strong style="font-size:16px">${mLabel}</strong> <span style="color:#64748b;font-size:12px">(${weight})</span></div>
          <div style="font-size:28px;font-weight:800;color:${mc}">${m.score}/10</div>
        </div>
        <p style="color:#475569;font-size:14px">${m.feedback}</p>
        ${m.human_note ? `<p style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:10px;font-size:13px;color:#166534"><strong>Mentor Note:</strong> ${m.human_note}</p>` : ''}
        ${acgmeSection}
        ${rfSection}
        ${m.strengths.length ? `<p><strong style="color:#059669">Strengths:</strong></p><ul>${m.strengths.map((s) => `<li style="font-size:13px">${s}</li>`).join('')}</ul>` : ''}
        ${m.improvements.length ? `<p><strong style="color:#d97706">Areas to Improve:</strong></p><ul>${m.improvements.map((s) => `<li style="font-size:13px">${s}</li>`).join('')}</ul>` : ''}
      </div>`
    })
    .join('')

  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PS Evaluation Report</title>
<style>body{font-family:Segoe UI,system-ui,sans-serif;background:#f1f5f9;margin:0;padding:24px}h1{color:#1e3a5f}h2{color:#334155;border-bottom:2px solid #e2e8f0;padding-bottom:6px}</style></head>
<body>
<div style="max-width:780px;margin:0 auto">
  <div style="background:linear-gradient(135deg,#1e3a5f,#2563eb);border-radius:18px;padding:28px;color:#fff;margin-bottom:28px;text-align:center">
    <h1 style="margin:0;font-size:28px">PS Scorer 🩺</h1>
    <p style="margin:6px 0 0;opacity:0.85">Residency Personal Statement Evaluation Report</p>
    ${program ? `<p style="margin:4px 0 0;opacity:0.7;font-size:13px">Program: ${program}</p>` : ''}
  </div>

  <div style="background:#fff;border-radius:16px;padding:28px;margin-bottom:20px;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,0.06)">
    <div style="font-size:64px;font-weight:900;color:${color}">${result.overall_score}</div>
    <div style="font-size:22px;font-weight:700;color:${color};margin-bottom:8px">${label}</div>
    <p style="font-style:italic;color:#475569;border-left:4px solid ${color};padding-left:14px;text-align:left;margin:16px 0">${result.overall_summary}</p>
    ${result.ready_to_submit ? '<div style="background:#dcfce7;color:#16a34a;border-radius:20px;display:inline-block;padding:6px 18px;font-weight:700;font-size:14px">✓ Ready to Submit</div>' : ''}
  </div>

  ${result.human_impression ? `<div style="background:#eef2ff;border-radius:14px;padding:18px;margin-bottom:16px"><strong style="color:#4338ca">Human Impression:</strong><p style="color:#3730a3;margin:6px 0 0">${result.human_impression}</p></div>` : ''}
  ${result.program_note ? `<div style="background:#eff6ff;border-radius:14px;padding:18px;margin-bottom:20px"><strong style="color:#1d4ed8">Program Fit Note:</strong><p style="color:#1e40af;margin:6px 0 0">${result.program_note}</p></div>` : ''}

  <h2>Metric Breakdown</h2>
  ${metricRows}

  <div style="background:#fef3c7;border-radius:14px;padding:18px;margin-bottom:28px">
    <strong style="color:#92400e">Top Priority Fix:</strong>
    <p style="color:#78350f;margin:6px 0 0">${result.top_priority_fix}</p>
  </div>

  <div style="text-align:center;color:#94a3b8;font-size:12px;margin-top:24px">
    Generated by PS Scorer · ${date} · Created by <a href="https://www.linkedin.com/in/amnaiqbal011" style="color:#2563eb">Amna Iqbal</a>
  </div>
</div>
</body></html>`

  const blob = new Blob([html], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'PS_Evaluation_Report.html'
  a.click()
  URL.revokeObjectURL(url)
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function PSScorer() {
  const [ps, setPs] = useState('')
  const [program, setProgram] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ScorerResult | null>(null)
  const [activeMetric, setActiveMetric] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [pdfData, setPdfData] = useState('')
  const [pdfName, setPdfName] = useState('')
  const [inputMode, setInputMode] = useState<InputMode>('text')
  const fileRef = useRef<HTMLInputElement>(null)

  const wordCount = ps.trim() ? ps.trim().split(/\s+/).length : 0

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    setPdfData('')

    if (file.size > MAX_PDF_BYTES) {
      setPdfName('')
      if (fileRef.current) {
        fileRef.current.value = ''
      }
      setError('Please upload a PDF smaller than 4 MB, or paste the text instead.')
      return
    }

    setPdfName(file.name)
    const reader = new FileReader()
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string
      // Strip the data:application/pdf;base64, prefix
      const base64 = dataUrl.split(',')[1]
      setPdfData(base64)
    }
    reader.readAsDataURL(file)
  }

  async function analyze() {
    setError('')
    setResult(null)

    if (inputMode === 'text' && !ps.trim()) {
      setError('Please paste your personal statement or switch to PDF upload.')
      return
    }
    if (inputMode === 'pdf' && !pdfData) {
      setError('Please upload a PDF file.')
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/analyze-ps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: inputMode === 'text' ? ps : undefined,
          pdfData: inputMode === 'pdf' ? pdfData : undefined,
          program: program.trim(),
        }),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error((err as { error?: string }).error || `Request failed (${res.status})`)
      }

      const raw = await res.json()
      setResult(recalc(raw as ScorerResult))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const metrics = [
    { id: 'hook', label: 'Hook & Specialty Motivation', weight: '15%' },
    { id: 'acgme', label: 'Human Qualities & ACGME Alignment', weight: '60%' },
    { id: 'redflags', label: 'Red Flag Acknowledgment', weight: '10%' },
    { id: 'closing', label: 'Closing & Program Fit', weight: '10%' },
    { id: 'writing', label: 'Clarity, Tone & Authenticity', weight: '5%' },
  ] as const

  const bands = [
    { range: '0–2', label: 'Needs Full Revision', color: '#ef4444' },
    { range: '3–5', label: 'Developing — Keep Going', color: '#f97316' },
    { range: '6–8', label: 'Good — Almost There', color: '#eab308' },
    { range: '9–10', label: 'Stellar — Ready to Shine', color: '#22c55e' },
  ]

  return (
    <div style={{ background: '#f1f5f9', minHeight: '100vh', padding: '20px 16px', fontFamily: 'Segoe UI, system-ui, sans-serif' }}>
      <div style={{ maxWidth: 760, margin: '0 auto' }}>

        {/* Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #1e3a5f 0%, #2563eb 100%)',
            borderRadius: 18,
            padding: '20px 24px',
            marginBottom: 24,
            display: 'flex',
            alignItems: 'center',
            gap: 20,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ flexShrink: 0 }}>
            <iframe
              src="https://www.canva.com/design/DAG1iKUp0zw/jkPMl-W77IsTebdBezpwWA/view?embed"
              width={200}
              height={90}
              style={{ border: 'none', borderRadius: 10, pointerEvents: 'none', display: 'block' }}
              title="Logo"
              allowFullScreen
            />
          </div>
          <div style={{ flex: 1, color: '#fff' }}>
            <h1 style={{ margin: '0 0 4px', fontSize: 26, fontWeight: 800 }}>PS Scorer 🩺</h1>
            <p style={{ margin: 0, opacity: 0.85, fontSize: 14, lineHeight: 1.5 }}>
              AI-powered residency personal statement feedback scored against 5 weighted rubric metrics using the ACGME competency framework.
            </p>
          </div>
          <div
            style={{
              width: '100%',
              borderTop: '1px solid rgba(255,255,255,0.2)',
              paddingTop: 10,
              fontSize: 12,
              color: 'rgba(255,255,255,0.75)',
              textAlign: 'right',
            }}
          >
            Created by{' '}
            <a
              href="https://www.linkedin.com/in/amnaiqbal011"
              target="_blank"
              rel="noreferrer"
              style={{ color: '#93c5fd', fontWeight: 600 }}
            >
              Amna Iqbal
            </a>
          </div>
        </div>

        {/* Input Card */}
        <div style={{ background: '#fff', borderRadius: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.06)', padding: 24, marginBottom: 20 }}>
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#475569', marginBottom: 6 }}>
              Target Program (optional)
            </label>
            <input
              type="text"
              value={program}
              onChange={(e) => setProgram(e.target.value)}
              placeholder="e.g. Johns Hopkins Internal Medicine, UCSF Psychiatry…"
              style={{
                width: '100%',
                padding: '10px 14px',
                border: '1.5px solid #e2e8f0',
                borderRadius: 10,
                fontSize: 14,
                outline: 'none',
                boxSizing: 'border-box',
                fontFamily: 'inherit',
              }}
            />
          </div>

          {/* Mode toggle */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            {(['text', 'pdf'] as InputMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setInputMode(mode)}
                style={{
                  padding: '8px 20px',
                  borderRadius: 20,
                  border: '2px solid',
                  borderColor: inputMode === mode ? '#2563eb' : '#e2e8f0',
                  background: inputMode === mode ? '#eff6ff' : '#fff',
                  color: inputMode === mode ? '#2563eb' : '#64748b',
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                {mode === 'text' ? '📝 Paste Text' : '📄 Upload PDF'}
              </button>
            ))}
          </div>

          {inputMode === 'text' ? (
            <>
              <textarea
                value={ps}
                onChange={(e) => setPs(e.target.value)}
                placeholder="Paste your personal statement here…"
                rows={12}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  border: '1.5px solid #e2e8f0',
                  borderRadius: 10,
                  fontSize: 14,
                  lineHeight: 1.7,
                  fontFamily: 'Georgia, serif',
                  resize: 'vertical',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
              <div style={{ marginTop: 6, fontSize: 12, color: wordCount > 850 ? '#ef4444' : '#94a3b8' }}>
                {wordCount} words{wordCount > 850 ? ' — ⚠️ Over the recommended 850-word limit' : ''}
              </div>
            </>
          ) : (
            <div
              onClick={() => fileRef.current?.click()}
              style={{
                border: '2px dashed #cbd5e1',
                borderRadius: 12,
                padding: '36px 20px',
                textAlign: 'center',
                cursor: 'pointer',
                background: '#f8fafc',
              }}
            >
              <div style={{ fontSize: 36, marginBottom: 8 }}>📄</div>
              {pdfName ? (
                <p style={{ color: '#2563eb', fontWeight: 600, margin: 0 }}>{pdfName}</p>
              ) : (
                <p style={{ color: '#64748b', margin: 0 }}>Click to select a PDF file</p>
              )}
              <input ref={fileRef} type="file" accept=".pdf,application/pdf" onChange={handleFile} style={{ display: 'none' }} />
            </div>
          )}

          {error && (
            <div style={{ marginTop: 12, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 14px', color: '#dc2626', fontSize: 13 }}>
              {error}
            </div>
          )}

          <button
            onClick={analyze}
            disabled={loading}
            style={{
              marginTop: 16,
              width: '100%',
              padding: '14px',
              background: loading ? '#94a3b8' : 'linear-gradient(135deg, #1e3a5f, #2563eb)',
              color: '#fff',
              border: 'none',
              borderRadius: 12,
              fontSize: 16,
              fontWeight: 700,
              cursor: loading ? 'not-allowed' : 'pointer',
              transition: 'opacity 0.2s',
              fontFamily: 'inherit',
            }}
          >
            {loading ? '🔍 Analyzing…' : '🚀 Analyze My Personal Statement'}
          </button>
        </div>

        {/* Results */}
        {result && (
          <>
            {/* Overall Score */}
            <div
              style={{
                background: '#fff',
                borderRadius: 16,
                boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
                padding: 28,
                marginBottom: 16,
                textAlign: 'center',
              }}
            >
              <ScoreRing score={result.overall_score} size={140} />
              <h2 style={{ margin: '12px 0 4px', fontSize: 22, color: bandInfo(result.overall_score).color }}>
                {result.overall_band}
              </h2>
              <p style={{ margin: '0 0 16px', color: '#64748b', fontSize: 14 }}>
                {bandInfo(result.overall_score).description}
              </p>

              {result.overall_summary && (
                <p
                  style={{
                    fontStyle: 'italic',
                    color: '#475569',
                    borderLeft: `4px solid ${bandInfo(result.overall_score).color}`,
                    paddingLeft: 14,
                    textAlign: 'left',
                    lineHeight: 1.6,
                    marginBottom: 16,
                  }}
                >
                  {result.overall_summary}
                </p>
              )}

              {result.human_impression && (
                <div style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 12, padding: '14px 18px', marginBottom: 12, textAlign: 'left' }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#4338ca', marginBottom: 4 }}>Human Impression</div>
                  <p style={{ margin: 0, color: '#3730a3', fontSize: 14, lineHeight: 1.6 }}>{result.human_impression}</p>
                </div>
              )}

              {result.program_note && (
                <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 12, padding: '14px 18px', marginBottom: 12, textAlign: 'left' }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#1d4ed8', marginBottom: 4 }}>Program Fit Note</div>
                  <p style={{ margin: 0, color: '#1e40af', fontSize: 14, lineHeight: 1.6 }}>{result.program_note}</p>
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 8 }}>
                {result.ready_to_submit && (
                  <span style={{ background: '#dcfce7', color: '#16a34a', borderRadius: 20, padding: '6px 18px', fontWeight: 700, fontSize: 13 }}>
                    ✓ Ready to Submit
                  </span>
                )}
                {result.top_priority_fix && (
                  <span style={{ background: '#fef3c7', color: '#92400e', borderRadius: 20, padding: '6px 18px', fontWeight: 600, fontSize: 13 }}>
                    ⚡ {result.top_priority_fix}
                  </span>
                )}
              </div>

              <button
                onClick={() => downloadReport(result, program)}
                style={{
                  marginTop: 18,
                  padding: '11px 24px',
                  background: '#1e293b',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 10,
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                ⬇ Download Full Evaluation Report
              </button>
            </div>

            {/* Metric Cards */}
            <div style={{ marginBottom: 16 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 17, color: '#1e293b' }}>Metric Breakdown</h3>
              {metrics.map(({ id, label, weight }) => (
                <MetricCard
                  key={id}
                  label={label}
                  weight={weight}
                  metric={result.metrics[id as keyof typeof result.metrics]}
                  active={activeMetric === id}
                  onToggle={() => setActiveMetric(activeMetric === id ? null : id)}
                />
              ))}
            </div>

            {/* Scoring Guide */}
            <div style={{ background: '#fff', borderRadius: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.06)', padding: 20 }}>
              <h3 style={{ margin: '0 0 14px', fontSize: 15, color: '#334155' }}>Scoring Guide</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                {bands.map((b) => (
                  <div
                    key={b.range}
                    style={{
                      border: `2px solid ${b.color}`,
                      borderRadius: 10,
                      padding: '10px 14px',
                      background: `${b.color}10`,
                    }}
                  >
                    <div style={{ fontWeight: 800, color: b.color, fontSize: 16 }}>{b.range}</div>
                    <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>{b.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
