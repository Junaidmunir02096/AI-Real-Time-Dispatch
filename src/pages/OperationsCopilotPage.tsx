import { Bot, ExternalLink, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { appServices } from '../services'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { InlineNotice } from '../components/ui/InlineNotice'
import type { CopilotAnswer } from '../types/dispatch'

const suggestions = ['Which deliveries are delayed?', 'Summarize active incidents', 'Give me an end-of-day operational summary']

export function OperationsCopilotPage() {
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState<CopilotAnswer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (question.trim().length < 2) return
    setError(null)
    setIsLoading(true)
    try { setAnswer(await appServices.copilot.query(question.trim())) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'The Copilot request failed.') }
    finally { setIsLoading(false) }
  }
  return <section aria-labelledby="copilot-title">
    <header><h1 id="copilot-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Operations Copilot</h1><p className="mt-2 max-w-3xl text-[13px] text-text-secondary">Ask questions about dispatch operations. Answers are grounded in the records your account is authorized to view; the Copilot cannot change orders, assignments, drivers, or incidents.</p></header>
    <Card className="mt-[18px]" padding="lg">
      <div className="flex items-start gap-3"><div className="rounded-control bg-brand-primary/10 p-2 text-brand-primary"><Bot size={20} aria-hidden="true" /></div><div><h2 className="font-semibold text-text-primary">Ask a read-only question</h2><p className="mt-1 text-xs text-text-secondary">Try a delivery, driver, incident, KPI, or recommendation question.</p></div></div>
      <form className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" onSubmit={(event) => void handleSubmit(event)}><Input label="Operational question" name="question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="What needs attention right now?" maxLength={500} /><Button type="submit" isLoading={isLoading} disabled={question.trim().length < 2}>Ask Copilot</Button></form>
      <div className="mt-4 flex flex-wrap gap-2" aria-label="Suggested questions">{suggestions.map((suggestion) => <button key={suggestion} type="button" className="rounded-full border border-border-default px-3 py-1.5 text-xs text-text-secondary hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand-primary" onClick={() => setQuestion(suggestion)}>{suggestion}</button>)}</div>
    </Card>
    {error && <div className="mt-4"><InlineNotice tone="danger" onDismiss={() => setError(null)}>{error}</InlineNotice></div>}
    {answer && <Card className="mt-4" padding="lg"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-text-primary">Verified operational answer</h2><span className="flex items-center gap-1 text-xs text-status-online"><ShieldCheck size={14} aria-hidden="true" />Read-only grounded response</span></div><p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-text-primary">{answer.answer}</p><div className="mt-5 border-t border-border-default pt-4"><p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Relevant records</p>{answer.references.length === 0 ? <p className="mt-2 text-sm text-text-secondary">No matching records were available.</p> : <ul className="mt-2 grid gap-2 sm:grid-cols-2">{answer.references.map((reference) => <li key={`${reference.type}-${reference.id}`}><Link className="flex items-center justify-between rounded-control bg-surface-muted px-3 py-2 text-sm text-brand-primary hover:underline" to={reference.path}>{reference.label}<ExternalLink size={14} aria-hidden="true" /></Link></li>)}</ul>}<p className="mt-4 text-[11px] text-text-secondary">Method: {answer.method} · Generated {new Date(answer.generatedAt).toLocaleString()} · Latency {answer.usage.latencyMs} ms</p></div></Card>}
  </section>
}
