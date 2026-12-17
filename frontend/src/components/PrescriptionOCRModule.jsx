import React, { useState, useEffect, useRef } from 'react'
import Tesseract from 'tesseract.js'
import api from '../services/api'
import { sound } from '../utils/sound'
import {
  Camera, Upload, FileText, Sparkles, CheckCircle2, AlertCircle,
  Loader2, Plus, Trash2, Clock, Pill, History, Eye, Wand2, Check
} from 'lucide-react'

const SAMPLE_PRESCRIPTIONS = [
  {
    label: 'Diabetes & Blood Pressure Rx',
    text: `Dr. Ramesh Sharma, MD (Internal Medicine)
Patient Prescription - Date: 2026-12-15
1. Tab. Metformin 500 mg — Twice daily (1-0-1) After food — Qty: 60 tablets
2. Tab. Amlodipine 5 mg — Once daily (Afternoon) After food — Qty: 30 tablets
3. Cap. Vitamin D3 1000 IU — At bedtime (HS) With food — Qty: 30 capsules`,
  },
  {
    label: 'Cardiac & Thyroid Care Rx',
    text: `City Heart & Endocrine Clinic
Rx:
1. Tab. Atorvastatin 20 mg — Once daily at night (HS) After food — #30
2. Tab. Levothyroxine 50 mcg — Once daily morning Before food (empty stomach) — Qty: 60
3. Tab. Aspirin 75 mg — Once daily (OD) After meal — Qty: 30`,
  },
  {
    label: 'Acute Infection Course Rx',
    text: `Clinic Outpatient Slip
1. Tab. Kefuclav 500 mg — Three times daily (TID) After meal — Qty: 15 tablets
2. Cap. Omeprazole 20 mg — Once daily Before breakfast — Qty: 14 capsules`,
  },
]

export default function PrescriptionOCRModule({ onRefresh, showToast, targetPatientId = null }) {
  const fileInputRef = useRef(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [enhancedPreviewUrl, setEnhancedPreviewUrl] = useState('')
  const [useHighContrast, setUseHighContrast] = useState(true)

  const [rawText, setRawText] = useState('')
  const [ocrProgress, setOcrProgress] = useState(0)
  const [scanning, setScanning] = useState(false)
  const [ocrEngineUsed, setOcrEngineUsed] = useState('')
  const [scanResult, setScanResult] = useState(null)
  const [editableMeds, setEditableMeds] = useState([])
  const [selectedIndices, setSelectedIndices] = useState(new Set())
  const [importing, setImporting] = useState(false)
  const [scanHistory, setScanHistory] = useState([])
  const [error, setError] = useState('')
  const [showVisionKeyBox, setShowVisionKeyBox] = useState(false)
  const [visionApiKey, setVisionApiKey] = useState(() => {
    try {
      const k = localStorage.getItem('pillsync_vision_key') || ''
      return (k.startsWith('AIza') || k.startsWith('sk-')) ? k : ''
    } catch { return '' }
  })
  const [visionProvider, setVisionProvider] = useState('gemini')
  const isValidVisionKey = (k) => {
    const trimmed = (k || '').trim()
    return trimmed.startsWith('AIza') || trimmed.startsWith('sk-')
  }

  const loadScanHistory = async () => {
    try {
      const q = targetPatientId ? `?patient_id=${targetPatientId}` : ''
      const res = await api.get(`/ocr/scans${q}`)
      setScanHistory(res.data || [])
    } catch (err) {
      console.error('Failed to load OCR scan history:', err)
    }
  }

  useEffect(() => {
    loadScanHistory()
  }, [targetPatientId])

  // Preprocess image with 3x upscaling + grayscale + adaptive ink contrast boost for handwritten prescriptions
  const preprocessImageToCanvas = (file) => {
    return new Promise((resolve) => {
      const reader = new FileReader()
      reader.onload = (ev) => {
        const img = new Image()
        img.onload = () => {
          const scale = img.width < 1400 ? Math.min(3, Math.ceil(1600 / Math.max(1, img.width))) : 1
          const canvas = document.createElement('canvas')
          const ctx = canvas.getContext('2d')
          canvas.width = img.width * scale
          canvas.height = img.height * scale
          ctx.imageSmoothingEnabled = true
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
          const data = imageData.data

          // Compute image luminance mean to adaptively isolate dark pen ink from paper/ruling noise
          let sumLum = 0
          const count = data.length / 4
          for (let i = 0; i < data.length; i += 4) {
            sumLum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
          }
          const meanLum = sumLum / Math.max(1, count)
          const threshold = Math.max(95, Math.min(195, meanLum - 22))

          for (let i = 0; i < data.length; i += 4) {
            const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
            // Soft adaptive ink isolation: darken pen strokes, lighten ruled/paper background
            const val = lum < threshold ? Math.max(0, lum * 0.45) : Math.min(255, lum + 55)
            data[i] = val
            data[i + 1] = val
            data[i + 2] = val
          }
          ctx.putImageData(imageData, 0, 0)
          resolve(canvas.toDataURL('image/png'))
        }
        img.src = ev.target.result
      }
      reader.readAsDataURL(file)
    })
  }

  const handleFileSelected = async (file) => {
    if (!file) return
    setError('')
    setSelectedFile(file)
    setScanResult(null)
    setEditableMeds([])

    let enhancedDataUrl = ''
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file)
      setPreviewUrl(url)
      try {
        enhancedDataUrl = await preprocessImageToCanvas(file)
        setEnhancedPreviewUrl(enhancedDataUrl)
      } catch {
        setEnhancedPreviewUrl('')
      }
    } else {
      setPreviewUrl('')
      setEnhancedPreviewUrl('')
    }

    // Automatically run extraction pipeline on file selection, passing enhanced image directly
    await runFileOCR(file, enhancedDataUrl)
  }

  const runFileOCR = async (file, enhancedDataUrl = '') => {
    setScanning(true)
    setError('')
    setOcrProgress(5)

    try {
      let clientExtractedText = ''

      if (file.type.startsWith('image/')) {
        const hasRealVisionKey = isValidVisionKey(visionApiKey)
        if (hasRealVisionKey) {
          setOcrEngineUsed(`${visionProvider === 'openai' ? 'OpenAI' : 'Gemini'} Vision AI (Handwriting)`)
          setOcrProgress(55)
        } else {
          setOcrEngineUsed('Tesseract.js Ink OCR + Clinical NLP')
        }

        // Always run Tesseract as local OCR / backup in case Vision key is missing or fails
        if (!hasRealVisionKey) {
          const activeEnhanced = enhancedDataUrl || enhancedPreviewUrl
          const sourceForOcr = useHighContrast && activeEnhanced ? activeEnhanced : file
          try {
            const result = await Tesseract.recognize(sourceForOcr, 'eng', {
              logger: (m) => {
                if (m.status === 'recognizing text' && typeof m.progress === 'number') {
                  setOcrProgress(Math.round(m.progress * 85) + 10)
                }
              },
            })
            clientExtractedText = result?.data?.text?.trim() || ''
          } catch (tessErr) {
            console.warn('Tesseract.js fallback notice:', tessErr)
          }
        }
      }

      setOcrProgress(92)
      const formData = new FormData()
      formData.append('file', file)
      if (clientExtractedText) {
        formData.append('extracted_text', clientExtractedText)
      }
      if (isValidVisionKey(visionApiKey)) {
        formData.append('vision_api_key', visionApiKey.trim())
        formData.append('vision_provider', visionProvider)
      }

      const q = targetPatientId ? `?patient_id=${targetPatientId}` : ''
      const res = await api.post(`/ocr/upload${q}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })

      applyScanResponse(res.data)
      sound.playSuccessChime()
      showToast && showToast(`✓ Scanned ${file.name}: extracted ${res.data.extracted_medicines.length} medicine(s)!`)
    } catch (err) {
      console.error('File OCR failed:', err)
      setError(err.response?.data?.detail || 'Failed to process prescription file.')
    } finally {
      setOcrProgress(100)
      setScanning(false)
    }
  }

  const runTextParse = async (textOverride = null, labelName = 'prescription_text.txt') => {
    const textToParse = (textOverride !== null ? textOverride : rawText).trim()
    if (!textToParse) {
      setError('Please paste prescription text or upload a prescription image/PDF first.')
      return
    }
    setScanning(true)
    setError('')
    setOcrProgress(45)

    try {
      const q = targetPatientId ? `?patient_id=${targetPatientId}` : ''
      const res = await api.post(`/ocr/parse${q}`, {
        raw_text: textToParse,
        filename: labelName,
        file_type: 'text',
        ocr_engine: 'Clinical NLP Extractor',
      })
      applyScanResponse(res.data)
      sound.playSuccessChime()
      showToast && showToast(`✓ Extracted ${res.data.extracted_medicines.length} medication(s) from prescription!`)
    } catch (err) {
      console.error('Text OCR parse failed:', err)
      setError(err.response?.data?.detail || 'Could not parse prescription text.')
    } finally {
      setOcrProgress(100)
      setScanning(false)
    }
  }

  const applyScanResponse = (data) => {
    setScanResult(data)
    setRawText(data.raw_text || '')
    const meds = data.extracted_medicines || []
    setEditableMeds(meds)
    setSelectedIndices(new Set(meds.map((_, i) => i)))
    loadScanHistory()
  }

  const updateMedField = (idx, field, value) => {
    setEditableMeds((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, [field]: value } : m))
    )
  }

  const toggleSelectMed = (idx) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else next.add(idx)
      return next
    })
  }

  const handleImportSelected = async () => {
    const medsToImport = editableMeds.filter((_, i) => selectedIndices.has(i))
    if (medsToImport.length === 0) {
      setError('Select at least one extracted medicine to import.')
      return
    }

    setImporting(true)
    setError('')
    try {
      const payload = {
        scan_id: scanResult?.scan_id || null,
        patient_id: targetPatientId || null,
        medicines: medsToImport.map((m) => ({
          ...m,
          quantity: parseInt(m.quantity, 10) || 30,
          schedule_times: Array.isArray(m.schedule_times)
            ? m.schedule_times
            : String(m.schedule_times || '08:00').split(',').map((s) => s.trim()).filter(Boolean),
        })),
      }
      const res = await api.post('/ocr/import', payload)
      sound.playSuccessChime()
      showToast && showToast(`✓ ${res.data.message}`)
      loadScanHistory()
      onRefresh && onRefresh()
    } catch (err) {
      console.error('Import failed:', err)
      setError(err.response?.data?.detail || 'Failed to import scanned medicines.')
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-purple-800 via-indigo-900 to-[#0B1437] rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 relative z-10">
          <div>
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-white/10 text-purple-200 text-[11px] font-semibold mb-2 backdrop-blur-md border border-white/15">
              <Camera className="w-3.5 h-3.5 text-purple-300" />
              <span>Milestone 3 • AI Prescription Recognition (OCR)</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              AI Prescription Scanner & Drug Extractor
            </h2>
            <p className="text-xs sm:text-sm text-purple-100/90 mt-1 max-w-2xl">
              Upload a photo of a prescription slip, PDF medical summary, or paste prescription text. Tesseract OCR + Clinical NLP automatically extracts medication names, dosages, quantities, and daily schedules.
            </p>
          </div>
          <span className="px-3.5 py-1.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-xs font-bold self-start sm:self-auto">
            ● OCR Engine Active
          </span>
        </div>
      </div>

      {error && (
        <div className="flex items-center space-x-2 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Upload + Sample Slips Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Upload / Camera Dropzone & Preprocessing Preview */}
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#0B1437] flex items-center space-x-2">
              <Upload className="w-4 h-4 text-purple-600" />
              <span>1. Upload Prescription (Image / PDF / Txt)</span>
            </h3>
            <label className="flex items-center space-x-1.5 text-[11px] font-semibold text-slate-500 cursor-pointer">
              <input
                type="checkbox"
                checked={useHighContrast}
                onChange={(e) => setUseHighContrast(e.target.checked)}
                className="rounded text-purple-600"
              />
              <span>Contrast Boost</span>
            </label>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const f = e.dataTransfer.files?.[0]
              if (f) handleFileSelected(f)
            }}
            className="border-2 border-dashed border-purple-300 hover:border-purple-500 bg-purple-50/40 hover:bg-purple-50/80 rounded-2xl p-6 text-center cursor-pointer transition-all space-y-2"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf,.txt"
              className="hidden"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />
            <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center mx-auto">
              {scanning ? <Loader2 className="w-6 h-6 animate-spin" /> : <Camera className="w-6 h-6" />}
            </div>
            <div className="text-xs font-bold text-slate-800">
              {selectedFile ? selectedFile.name : 'Click or Drag Prescription Image / PDF'}
            </div>
            <p className="text-[11px] text-slate-400">
              Supports PNG, JPG, PDF prescriptions & text slips
            </p>
          </div>

          {scanning && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-purple-700">
                <span>Running {ocrEngineUsed || 'OCR Pipeline'}...</span>
                <span>{ocrProgress}%</span>
              </div>
              <div className="w-full h-2 bg-purple-100 rounded-full overflow-hidden">
                <div
                  className="bg-purple-600 h-full transition-all duration-300"
                  style={{ width: `${ocrProgress}%` }}
                />
              </div>
            </div>
          )}

          {(previewUrl || enhancedPreviewUrl) && (
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-slate-500 flex items-center justify-between">
                <span>{useHighContrast && enhancedPreviewUrl ? 'Preprocessed OCR Image (Ink Isolation):' : 'Uploaded Prescription Preview:'}</span>
                {selectedFile && !scanning && (
                  <button
                    type="button"
                    onClick={() => runFileOCR(selectedFile, enhancedPreviewUrl)}
                    className="text-[11px] font-bold text-purple-600 hover:text-purple-800 underline"
                  >
                    ↻ Re-Scan Image
                  </button>
                )}
              </div>
              <img
                src={useHighContrast && enhancedPreviewUrl ? enhancedPreviewUrl : previewUrl}
                alt="Prescription Preview"
                className="w-full max-h-48 object-contain rounded-2xl border border-slate-200 bg-slate-50 p-2"
              />
            </div>
          )}

          {/* Optional Multimodal Vision AI Key for Cursive Doctor Handwriting */}
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-600 flex items-center space-x-1">
                <Wand2 className="w-3.5 h-3.5 text-purple-600" />
                <span>Handwriting AI Vision (Gemini / OpenAI)</span>
              </span>
              <button
                type="button"
                onClick={() => setShowVisionKeyBox(!showVisionKeyBox)}
                className="text-[11px] font-bold text-purple-600 hover:text-purple-800 underline"
              >
                {isValidVisionKey(visionApiKey) ? '✓ Vision Key Ready' : showVisionKeyBox ? 'Hide' : '+ Add Gemini / OpenAI Key'}
              </button>
            </div>

            {showVisionKeyBox && (
              <div className="p-3 rounded-2xl bg-purple-50/70 border border-purple-200 space-y-2">
                <p className="text-[10px] text-purple-800 leading-normal">
                  For messy cursive doctor handwriting (which offline Tesseract cannot read accurately), paste a <strong>Google Gemini API key</strong> (<code className="bg-white px-1 rounded">AIza...</code>) or <strong>OpenAI key</strong> (<code className="bg-white px-1 rounded">sk-...</code>) below and click <strong>Re-Scan Image</strong>.
                </p>
                <div className="flex items-center space-x-2">
                  <select
                    value={visionProvider}
                    onChange={(e) => setVisionProvider(e.target.value)}
                    className="px-2 py-1.5 rounded-xl border border-purple-200 bg-white text-[11px] font-bold text-slate-700"
                  >
                    <option value="gemini">Gemini Vision</option>
                    <option value="openai">OpenAI Vision</option>
                  </select>
                  <input
                    type="text"
                    name="pillsync_vision_api_key_input"
                    autoComplete="off"
                    data-lpignore="true"
                    value={visionApiKey}
                    onChange={(e) => {
                      const v = e.target.value
                      setVisionApiKey(v)
                      try {
                        if (isValidVisionKey(v)) localStorage.setItem('pillsync_vision_key', v.trim())
                        else localStorage.removeItem('pillsync_vision_key')
                      } catch {}
                    }}
                    placeholder="AIzaSy... or sk-..."
                    style={{ WebkitTextSecurity: 'disc' }}
                    className="flex-1 px-2.5 py-1.5 rounded-xl border border-purple-200 bg-white text-xs font-mono"
                  />
                  {visionApiKey && (
                    <button
                      type="button"
                      onClick={() => {
                        setVisionApiKey('')
                        try { localStorage.removeItem('pillsync_vision_key') } catch {}
                      }}
                      className="px-2 py-1.5 rounded-xl bg-white border border-purple-200 text-rose-600 text-[10px] font-bold hover:bg-rose-50"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {visionApiKey && !isValidVisionKey(visionApiKey) && (
                  <p className="text-[10px] text-rose-600 font-semibold">
                    Notice: Key must start with &quot;AIza&quot; (Gemini) or &quot;sk-&quot; (OpenAI). Ignoring invalid key and using local Tesseract.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Quick-Test Clinical Prescription Samples */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-[11px] font-bold text-slate-500 flex items-center space-x-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Or Try 1-Click Sample Prescription Slips:</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_PRESCRIPTIONS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setRawText(s.text)
                    runTextParse(s.text, `${s.label.toLowerCase().replace(/\s+/g, '_')}.txt`)
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-purple-100 text-slate-700 hover:text-purple-800 text-[11px] font-bold transition-colors border border-slate-200"
                >
                  📄 {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Raw Extracted OCR Text Editor */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3 flex-1 flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#0B1437] flex items-center space-x-2">
                <FileText className="w-4 h-4 text-blue-600" />
                <span>2. Transcribed OCR Text & Clinical NLP Input</span>
              </h3>
              {scanResult && (
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                  Confidence: {Math.round((scanResult.overall_confidence || 0) * 100)}%
                </span>
              )}
            </div>

            <textarea
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Paste or edit OCR text here, e.g.:\n1. Tab. Metformin 500 mg Twice daily (1-0-1) After food Qty: 60\n2. Tab. Amlodipine 5 mg Once daily Afternoon After food Qty: 30`}
              className="w-full flex-1 p-4 rounded-2xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-purple-500 focus:outline-none text-xs font-mono text-slate-800 leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-slate-100">
            <span className="text-[11px] text-slate-400">
              Detects drug names, strengths (`mg/IU/ml`), `OD/BD/TID/1-0-1`, meal timings, & supply count.
            </span>
            <button
              type="button"
              disabled={scanning || !rawText.trim()}
              onClick={() => runTextParse()}
              className="flex items-center space-x-2 px-5 py-2.5 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md shadow-purple-500/20 disabled:opacity-50 transition-all"
            >
              <Wand2 className="w-4 h-4" />
              <span>{scanning ? 'Extracting...' : 'Extract Medications (NLP)'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Backend / Vision AI Warnings */}
      {scanResult?.warnings?.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
          <div className="font-bold flex items-center space-x-1.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Scanner Notices ({scanResult.warnings.length})</span>
          </div>
          <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
            {scanResult.warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Low-match guidance banner for blurry/cursive handwritten slips */}
      {scanResult && editableMeds.length === 0 && (
        <div className="p-5 rounded-3xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-extrabold text-amber-900 flex items-center space-x-1.5">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span>Handwritten / Cursive Text Detected ({scanResult.filename})</span>
            </div>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              Tesseract OCR read the printed headers, but cursive handwritten drug lines had low clarity. You can fix the medicine name/dosage in the text box above (e.g. <code className="bg-white px-1 rounded">Tab. Metformin 500 mg Twice daily Qty: 30</code>) and click <strong>Extract Medications</strong>, test a printed prescription sample, or add a medicine row manually.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const blankMed = {
                name: 'Metformin',
                dosage: '500 mg',
                form: 'Tablet',
                quantity: 30,
                frequency: 'Twice daily',
                disease_category: 'Diabetes',
                meal_relation: 'After Meal',
                schedule_times: ['08:00', '20:00'],
                confidence: 1.0,
              }
              setEditableMeds([blankMed])
              setSelectedIndices(new Set([0]))
            }}
            className="px-4 py-2 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 shadow-xs transition-colors"
          >
            + Add Medicine Row Manually
          </button>
        </div>
      )}

      {/* Extracted Medicines Verification Drawer */}
      {editableMeds.length > 0 && (
        <div className="bg-white rounded-3xl p-6 border-2 border-purple-200 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-extrabold text-[#0B1437] flex items-center space-x-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span>3. Verify Extracted Medications ({editableMeds.length} Found)</span>
              </h3>
              <p className="text-xs text-slate-500">
                Review or edit extracted dosages and schedules before saving to My Medicines.
              </p>
            </div>
            <button
              type="button"
              disabled={importing || selectedIndices.size === 0}
              onClick={handleImportSelected}
              className="flex items-center space-x-2 px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md shadow-emerald-500/20 disabled:opacity-50 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>
                {importing
                  ? 'Saving...'
                  : `Import ${selectedIndices.size} Medicine(s) & Auto-Schedule`}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {editableMeds.map((med, idx) => {
              const isSelected = selectedIndices.has(idx)
              return (
                <div
                  key={idx}
                  className={`p-4 rounded-2xl border transition-all space-y-3 ${
                    isSelected
                      ? 'border-purple-400 bg-purple-50/30 shadow-xs'
                      : 'border-slate-200 bg-slate-50/50 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectMed(idx)}
                        className="rounded text-purple-600"
                      />
                      <span className="text-xs font-extrabold text-slate-900">
                        💊 {med.name}
                      </span>
                    </label>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      (med.confidence || 0.9) < 0.78
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {(med.confidence || 0.9) < 0.78
                        ? `Cursive Candidate (${Math.round((med.confidence || 0.7) * 100)}%) — Verify Name`
                        : `${Math.round((med.confidence || 0.9) * 100)}% Match`}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Medicine Name</label>
                      <input
                        type="text"
                        value={med.name}
                        onChange={(e) => updateMedField(idx, 'name', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Dosage Strength</label>
                      <input
                        type="text"
                        value={med.dosage}
                        onChange={(e) => updateMedField(idx, 'dosage', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Quantity (Units)</label>
                      <input
                        type="number"
                        min={1}
                        value={med.quantity}
                        onChange={(e) => updateMedField(idx, 'quantity', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Frequency</label>
                      <input
                        type="text"
                        value={med.frequency}
                        onChange={(e) => updateMedField(idx, 'frequency', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Disease Category</label>
                      <select
                        value={med.disease_category}
                        onChange={(e) => updateMedField(idx, 'disease_category', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                      >
                        {['Diabetes', 'Blood Pressure', 'Heart Health', 'Thyroid', 'Antibiotics', 'Vitamins', 'General'].map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Schedule Times (24h)</label>
                      <input
                        type="text"
                        value={Array.isArray(med.schedule_times) ? med.schedule_times.join(', ') : med.schedule_times}
                        onChange={(e) => updateMedField(idx, 'schedule_times', e.target.value.split(',').map((s) => s.trim()))}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-mono bg-white"
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Past OCR Scan History */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <h3 className="text-sm font-extrabold text-[#0B1437] flex items-center space-x-2">
          <History className="w-4 h-4 text-slate-500" />
          <span>Recent Prescription Scans ({scanHistory.length})</span>
        </h3>

        {scanHistory.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            No scans yet. Upload a prescription or run a sample slip above to test OCR extraction.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
                  <th className="py-2 pr-3">File / Source</th>
                  <th className="py-2 px-3">OCR Engine</th>
                  <th className="py-2 px-3">Detected</th>
                  <th className="py-2 px-3">Imported</th>
                  <th className="py-2 px-3">Confidence</th>
                  <th className="py-2 pl-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scanHistory.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-bold text-slate-800">{s.filename}</td>
                    <td className="py-2.5 px-3 text-slate-500">{s.ocr_engine}</td>
                    <td className="py-2.5 px-3 font-semibold text-purple-700">{s.extracted_count} meds</td>
                    <td className="py-2.5 px-3 font-semibold text-emerald-700">{s.medicines_imported_count} saved</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">
                        {Math.round((s.overall_confidence || 0) * 100)}%
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-slate-400 font-mono text-[11px]">
                      {new Date(s.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
