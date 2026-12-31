import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api, { errorMessage } from '../api'
import { EmptyState } from '../components/decor'
import Icon from '../components/icons'
import { Alert, Button, Card, Chip, Field, PageHeader, Select } from '../components/ui'

const CONDITIONS = ['Blood Pressure', 'Diabetes', 'Thyroid', 'Antibiotics', 'Vitamins', 'Heart', 'Pain & Fever', 'Stomach', 'Allergy & Asthma', 'Other']
const TYPES = ['tablet', 'capsule', 'syrup', 'injection', 'drops', 'inhaler', 'ointment', 'other']
const STATE = { valid: ['ok', 'Valid'], expiring: ['warn', 'Expiring soon'], expired: ['bad', 'Expired'], none: ['neutral', 'No expiry date'] }

export default function Scan() {
  const nav = useNavigate()
  const [status, setStatus] = useState(null)
  const [kind, setKind] = useState('prescription')
  const [busy, setBusy] = useState('')
  const [res, setRes] = useState(null)
  const [items, setItems] = useState([])
  const [meta, setMeta] = useState({ doctor_name: '', issued_date: '', valid_until: '' })
  const [text, setText] = useState('')
  const [pres, setPres] = useState([])
  const [msg, setMsg] = useState({ kind: 'error', text: '' })
  const [preview, setPreview] = useState('')
  const fileRef = useRef(null)

  const loadPres = () => api.get('/prescriptions').then((r) => setPres(r.data)).catch(() => {})
  useEffect(() => { api.get('/ocr/status').then((r) => setStatus(r.data)).catch(() => {}); loadPres() }, [])

  const show = (data) => {
    setRes(data)
    setText(data.text || '')
    setMeta({ doctor_name: data.doctor_name || '', issued_date: data.issued_date || '', valid_until: data.valid_until || data.pack_expiry || data.suggested_valid_until || '' })
    setItems(data.items.map((i) => ({ ...i, keep: true, times: (i.times || []).join(', '), total_quantity: i.total_quantity ?? 30, create_schedule: !i.as_needed && (i.times || []).length > 0 })))
    if (!data.items.length) setMsg({ kind: 'error', text: 'I could read the text but found no medicines in it. Check the text below, fix it, and press "Find medicines again".' })
  }

  const upload = async (file) => {
    if (!file) return
    setMsg({ kind: 'error', text: '' }); setRes(null)
    setPreview(file.type.startsWith('image/') ? URL.createObjectURL(file) : '')
    setBusy('Reading your file…')
    try {
      const fd = new FormData(); fd.append('file', file); fd.append('kind', kind)
      const r = await api.post('/ocr/scan', fd)
      show(r.data)
    } catch (e) {
      if (e?.response?.status === 503 && file.type.startsWith('image/')) {
        // The server has no Tesseract: read the image inside the browser instead, then use the same parser.
        try {
          setBusy('Server OCR is not installed. Reading in your browser (first time downloads ~10 MB)…')
          const { createWorker } = await import('tesseract.js')
          const w = await createWorker('eng')
          const { data } = await w.recognize(file)
          await w.terminate()
          const r2 = await api.post('/ocr/parse-text', { text: data.text, kind })
          show({ ...r2.data, engine: 'browser' })
        } catch (e2) { setMsg({ kind: 'error', text: `Could not read the image: ${errorMessage(e2)}` }) }
      } else setMsg({ kind: 'error', text: errorMessage(e) })
    } finally { setBusy('') }
  }

  const reparse = async () => {
    setBusy('Finding medicines…')
    try { const r = await api.post('/ocr/parse-text', { text, kind }); show({ ...r.data, upload_id: res?.upload_id, original_name: res?.original_name }) }
    catch (e) { setMsg({ kind: 'error', text: errorMessage(e) }) } finally { setBusy('') }
  }

  const upd = (i, k, v) => setItems((a) => a.map((x, j) => (j === i ? { ...x, [k]: v } : x)))

  const save = async () => {
    const chosen = items.filter((i) => i.keep && i.name.trim())
    if (!chosen.length) return setMsg({ kind: 'error', text: 'Select at least one medicine.' })
    setBusy('Saving…'); setMsg({ kind: 'error', text: '' })
    try {
      await api.post('/ocr/confirm', {
        doctor_name: meta.doctor_name || null, issued_date: meta.issued_date || null, valid_until: meta.valid_until || null,
        extracted_text: text, upload_id: res?.upload_id || null, original_name: res?.original_name || null,
        items: chosen.map((i) => ({
          name: i.name.trim(), medicine_type: i.medicine_type, dosage: i.dosage || '-', dose_amount: i.dose_amount || '1 tablet',
          total_quantity: Number(i.total_quantity) || 0, health_condition: i.health_condition, instructions: i.instructions || null,
          times: String(i.times).split(',').map((t) => t.trim()).filter(Boolean), duration_days: i.duration_days || null, create_schedule: i.create_schedule,
        })),
      })
      window.dispatchEvent(new Event('pillsync:changed'))
      nav('/patient/medicines')
    } catch (e) { setMsg({ kind: 'error', text: errorMessage(e) }); setBusy('') }
  }

  const openFile = async (p) => {
    try { const r = await api.get(`/prescriptions/${p.id}/file`, { responseType: 'blob' }); window.open(URL.createObjectURL(r.data), '_blank') }
    catch (e) { setMsg({ kind: 'error', text: errorMessage(e) }) }
  }
  const del = async (p) => { if (confirm('Delete this prescription record? Medicines already created are kept.')) { await api.delete(`/prescriptions/${p.id}`); loadPres() } }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Medication recognition" title="Scan a prescription" subtitle="Take a photo or upload a prescription, medicine strip or PDF. PillSync reads it and fills in your medicines for you." />
      <Alert kind={msg.kind}>{msg.text}</Alert>

      <Card>
        <div className="flex flex-wrap items-center gap-3">
          {[['prescription', 'Prescription'], ['medicine', 'Medicine strip / box']].map(([k, l]) => (
            <button key={k} onClick={() => setKind(k)} className={`rounded-full px-4 py-2 text-sm font-bold ${kind === k ? 'bg-gradient-to-r from-[#7c3aed] to-[#0d9488] text-white' : 'bg-[#f1eefc] text-muted'}`}>{l}</button>
          ))}
          {status && <Chip tone={status.ready ? 'ok' : 'warn'}>{status.ready ? 'Server OCR ready' : 'Browser OCR will be used'}</Chip>}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <button onClick={() => fileRef.current?.click()} className="flex flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-[#c4b5fd] bg-[#faf9ff] p-8 text-center hover:bg-[#f3f0ff]">
            <Icon name="scan" className="size-10 text-[#7c3aed]" /><b>Upload image or PDF</b><span className="text-sm text-muted">PNG, JPG, WEBP, PDF up to 10 MB</span>
          </button>
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-[#99f6e4] bg-[#f4fffd] p-8 text-center hover:bg-[#e8fdf9]">
            <Icon name="pill" className="size-10 text-[#0d9488]" /><b>Take a photo</b><span className="text-sm text-muted">Opens the camera on your phone</span>
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
          </label>
        </div>
        <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
        {busy && <p className="mt-4 animate-pulse font-semibold text-[#7c3aed]">{busy}</p>}
        <p className="mt-3 text-[13px] text-muted">Tips: good light, keep the page flat, and fill the frame. Always check the result below before saving. OCR can misread handwriting.</p>
      </Card>

      {res && (
        <>
          <Card title={`Found ${items.length} medicine${items.length === 1 ? '' : 's'}`}>
            <div className="mb-4 grid gap-3 sm:grid-cols-3">
              <Field id="doc" label="Doctor" value={meta.doctor_name} onChange={(e) => setMeta({ ...meta, doctor_name: e.target.value })} />
              <Field id="iss" type="date" label="Issued on" value={meta.issued_date} onChange={(e) => setMeta({ ...meta, issued_date: e.target.value })} />
              <Field id="val" type="date" label={kind === 'medicine' ? 'Pack expiry date' : 'Valid until'} value={meta.valid_until} onChange={(e) => setMeta({ ...meta, valid_until: e.target.value })} hint="You will be reminded before it expires." />
            </div>
            <div className="flex flex-col gap-4">
              {items.map((it, i) => (
                <div key={i} className={`rounded-2xl border p-4 ${it.keep ? 'border-[#c4b5fd] bg-[#faf9ff]' : 'border-line opacity-60'}`}>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 font-bold"><input type="checkbox" className="size-5 accent-[#7c3aed]" checked={it.keep} onChange={(e) => upd(i, 'keep', e.target.checked)} />Add this medicine</label>
                    <div className="flex gap-2">{!it.known && <Chip tone="warn">Not in my list: check the name</Chip>}<Chip tone={it.confidence >= 0.8 ? 'ok' : 'warn'}>{Math.round(it.confidence * 100)}% sure</Chip></div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Field id={`n${i}`} label="Name" value={it.name} onChange={(e) => upd(i, 'name', e.target.value)} />
                    <Field id={`d${i}`} label="Strength" value={it.dosage} onChange={(e) => upd(i, 'dosage', e.target.value)} />
                    <Field id={`a${i}`} label="Dose each time" value={it.dose_amount} onChange={(e) => upd(i, 'dose_amount', e.target.value)} />
                    <Select id={`t${i}`} label="Type" value={it.medicine_type} onChange={(e) => upd(i, 'medicine_type', e.target.value)}>{TYPES.map((t) => <option key={t}>{t}</option>)}</Select>
                    <Select id={`c${i}`} label="Condition" value={it.health_condition || 'Other'} onChange={(e) => upd(i, 'health_condition', e.target.value)}>{CONDITIONS.map((t) => <option key={t}>{t}</option>)}</Select>
                    <Field id={`q${i}`} type="number" min="0" label="Quantity (tablets)" value={it.total_quantity} onChange={(e) => upd(i, 'total_quantity', e.target.value)} />
                    <Field id={`tm${i}`} label="Times (24h, comma separated)" value={it.times} onChange={(e) => upd(i, 'times', e.target.value)} hint={it.frequency ? `Read as ${it.frequency}` : it.as_needed ? 'Only when needed' : 'Frequency not found'} />
                    <Field id={`in${i}`} label="Instructions" value={it.instructions || ''} onChange={(e) => upd(i, 'instructions', e.target.value)} />
                  </div>
                  <label className="mt-3 flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-4 accent-[#7c3aed]" checked={it.create_schedule} onChange={(e) => upd(i, 'create_schedule', e.target.checked)} />Also create a reminder schedule from these times</label>
                  {it.source_line && <p className="mt-2 text-xs text-muted">From: “{it.source_line}”</p>}
                </div>
              ))}
              {!items.length && <EmptyState title="No medicines found" text="Fix the text below and try again, or add the medicine by hand." />}
            </div>
            <div className="mt-5 flex flex-wrap gap-3"><Button onClick={save} disabled={!!busy || !items.length}>Save to my medicines</Button></div>
          </Card>
          <Card title="Text that was read">
            <div className="grid gap-4 md:grid-cols-[200px_1fr]">
              {preview && <img src={preview} alt="Your upload" className="max-h-60 w-full rounded-xl object-contain md:max-h-none" />}
              <div className={preview ? '' : 'md:col-span-2'}>
                <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} className="w-full rounded-xl border-[1.5px] border-field p-3 font-mono text-sm" />
                <Button variant="secondary" className="mt-2" onClick={reparse} disabled={!!busy}>Find medicines again</Button>
                <span className="ml-3 text-xs text-muted">Engine: {res.engine}{res.parser === 'openai' ? ' + AI' : ''}</span>
              </div>
            </div>
          </Card>
        </>
      )}

      <Card title="Saved prescriptions">
        {!pres.length && <p className="text-sm text-muted">No prescriptions saved yet. Scan one above and it will be kept here, with expiry reminders.</p>}
        {pres.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-0">
            <div className="min-w-0">
              <b>{p.doctor_name || 'Prescription'} <span className="font-medium text-muted">{p.issued_date || new Date(p.created_at).toLocaleDateString()}</span></b>
              <p className="truncate text-sm text-muted">{p.medicines.map((m) => m.name).join(', ') || 'No medicines'}</p>
              <p className="text-xs text-muted">{p.valid_until ? `Valid until ${p.valid_until}${p.days_left >= 0 ? ` (${p.days_left} days left)` : ''}` : 'No expiry date'}</p>
            </div>
            <div className="flex items-center gap-2"><Chip tone={STATE[p.state][0]}>{STATE[p.state][1]}</Chip>
              {p.has_file && <Button variant="secondary" className="!h-9 !px-3 !text-sm" onClick={() => openFile(p)}>View file</Button>}
              <Button variant="secondary" className="!h-9 !px-3 !text-sm" onClick={() => del(p)}>Delete</Button></div>
          </div>
        ))}
      </Card>
    </div>
  )
}
