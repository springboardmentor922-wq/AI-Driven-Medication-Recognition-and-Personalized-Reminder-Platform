import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Clipboard,
  FileImage,
  ImagePlus,
  LoaderCircle,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import api from '../services/api'
import './MedicationRecognition.css'

const MAX_FILE_SIZE = 8 * 1024 * 1024
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function getErrorMessage(error) {
  const detail = error?.response?.data?.detail

  if (typeof detail === 'string') return detail

  if (Array.isArray(detail)) {
    return detail.map(item => item.msg).filter(Boolean).join(', ')
  }

  if (error?.code === 'ERR_NETWORK') {
    return 'Could not reach the PillSync server. Check that the backend is running and try again.'
  }

  return error?.message || 'Something went wrong while scanning the image.'
}

export default function MedicationRecognition({ onGoToMedicines }) {
  const uploadRef = useRef(null)
  const cameraRef = useRef(null)

  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [recognition, setRecognition] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [copied, setCopied] = useState(false)
  const [drafts, setDrafts] = useState([])
  const [savingMedication, setSavingMedication] = useState(false)
  const [savedMedications, setSavedMedications] = useState([])
  const [saveErrors, setSaveErrors] = useState([])
  useEffect(() => {
    let active = true
    let url = ''

    Promise.resolve().then(() => {
      if (!active) return

      if (!file) {
        setPreview('')
        return
      }

      url = URL.createObjectURL(file)
      setPreview(url)
    })

    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [file])

  function chooseFile(nextFile) {
    setError('')
    setRecognition(null)
    setDrafts([])
    setSavedMedications([])
    setSaveErrors([])
    setConfirmed(false)
    setCopied(false)

    if (!nextFile) return

    if (!ACCEPTED_TYPES.includes(nextFile.type)) {
      setFile(null)
      setError('Please choose a JPEG, PNG or WebP image.')
      return
    }

    if (nextFile.size > MAX_FILE_SIZE) {
      setFile(null)
      setError('The image is larger than 8 MB. Please choose a smaller image.')
      return
    }

    if (nextFile.size === 0) {
      setFile(null)
      setError('The selected image is empty. Please choose another image.')
      return
    }

    setFile(nextFile)
  }

  function handleInputChange(event) {
    chooseFile(event.target.files?.[0])
    event.target.value = ''
  }

  function clearSelection() {
    setFile(null)
    setRecognition(null)
    setError('')
    setConfirmed(false)
    setCopied(false)
  }

  async function scanImage() {
    if (!file || loading) return

    setLoading(true)
    setError('')
    setRecognition(null)
    setDrafts([])
    setSavedMedications([])
    setSaveErrors([])
    setConfirmed(false)
    setCopied(false)

    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await api.post(
        '/api/medication-recognition/scan',
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        },
      )

      const result = response.data?.recognition

      if (!result || typeof result.extracted_text !== 'string') {
        throw new Error('The server returned an unexpected recognition response.')
      }

      setRecognition(result)
      const detectedMedicines =
        Array.isArray(result.suggestions?.medicines) && result.suggestions.medicines.length > 0
          ? result.suggestions.medicines
          : [result.suggestions || {}]

      setDrafts(detectedMedicines.map((medicine, index) => ({
        id: `ocr-${index + 1}`,
        name: medicine.name || '',
        dosage: medicine.dosage || '',
        medicine_type: medicine.medicine_type || '',
        frequency: medicine.frequency || '',
        quantity: medicine.quantity == null ? '' : String(medicine.quantity),
        health_condition: medicine.health_condition || '',
        start_date: medicine.start_date || '',
        end_date: medicine.end_date || '',
        instructions: medicine.instructions || '',
      })))
      setSavedMedications([])
      setSaveErrors([])
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  async function saveVerifiedMedication() {
    if (!drafts.length || savingMedication) return

    if (!confirmed) {
      setError('Please confirm that you reviewed and verified every medicine against the original packaging or prescription.')
      return
    }

    const pendingDrafts = drafts.filter(
      draft => !savedMedications.some(saved => saved.draftId === draft.id),
    )

    if (!pendingDrafts.length) return

    for (const draft of pendingDrafts) {
      if (!draft.name.trim() || !draft.dosage.trim() || !draft.frequency.trim() || !draft.start_date) {
        setError(`Complete the required name, dosage, frequency and start date for ${draft.name.trim() || 'every medicine'}.`)
        return
      }

      if (draft.end_date && draft.end_date < draft.start_date) {
        setError(`End date cannot be earlier than start date for ${draft.name}.`)
        return
      }

      if (
        draft.quantity !== '' &&
        (!Number.isSafeInteger(Number(draft.quantity)) || Number(draft.quantity) < 0)
      ) {
        setError(`Opening quantity must be a non-negative whole number for ${draft.name}.`)
        return
      }
    }

    setSavingMedication(true)
    setError('')
    setSaveErrors([])

    const successfulSaves = []
    const failedSaves = []

    try {
      for (const draft of pendingDrafts) {
        const payload = {
          name: draft.name.trim(),
          dosage: draft.dosage.trim(),
          frequency: draft.frequency.trim(),
          medicine_type: draft.medicine_type?.trim() || null,
          quantity: draft.quantity === '' ? null : Number(draft.quantity),
          health_condition: draft.health_condition?.trim() || null,
          start_date: draft.start_date,
          end_date: draft.end_date || null,
          instructions: draft.instructions?.trim() || null,
        }

        try {
          const response = await api.post('/api/medications/', payload)

          successfulSaves.push({
            draftId: draft.id,
            medication: response.data,
          })
        } catch (saveError) {
          failedSaves.push({
            draftId: draft.id,
            name: draft.name,
            message: getErrorMessage(saveError),
          })
        }
      }

      if (successfulSaves.length > 0) {
        setSavedMedications(current => [...current, ...successfulSaves])
      }

      setSaveErrors(failedSaves)

      if (failedSaves.length > 0) {
        setError(
          `${successfulSaves.length} medicine(s) saved; ${failedSaves.length} could not be saved. Review the errors and retry.`,
        )
      } else {
        setError('')
      }
    } finally {
      setSavingMedication(false)
    }
  }

  function updateDraft(id, field, value) {
    setDrafts(current =>
      current.map(draft =>
        draft.id === id ? { ...draft, [field]: value } : draft,
      ),
    )

    setConfirmed(false)
    setError('')
    setSaveErrors([])
  }

  function removeDraft(id) {
    if (savingMedication) return
    if (savedMedications.some(saved => saved.draftId === id)) return

    setDrafts(current => current.filter(draft => draft.id !== id))
    setSaveErrors(current => current.filter(item => item.draftId !== id))
    setConfirmed(false)
  }

  async function copyText() {
    if (!recognition?.extracted_text) return

    try {
      await navigator.clipboard.writeText(recognition.extracted_text)
      setCopied(true)
    } catch {
      setError('Clipboard access was unavailable. You can still select and copy the extracted text manually.')
    }
  }

  const confidence = Number(recognition?.average_confidence)
  const hasConfidence = Number.isFinite(confidence)
  const hasIncompleteDrafts = drafts.some(draft =>
    !draft.name.trim() || !draft.dosage.trim() || !draft.frequency.trim() || !draft.start_date,
  )
  return (
    <main className="mr-page">
      <header className="mr-heading">
        <div>
          <span className="mr-eyebrow">
            <Sparkles size={14} />
            SMART MEDICATION TOOLS
          </span>
          <h1>Medicine scanner</h1>
          <p>
            Turn a medicine label or prescription image into readable text
            that you can review before entering your medicine details.
          </p>
        </div>

        <span className="mr-secure-chip">
          <ShieldCheck size={15} />
          Private image processing
        </span>
      </header>

      <section className="mr-intro">
        <div className="mr-intro-copy">
          <span className="mr-intro-kicker">
            <ScanLine size={15} />
            OCR-POWERED TEXT RECOGNITION
          </span>
          <h2>A clearer view of your medicine information.</h2>
          <p>
            Upload a clear image of the medicine packaging or prescription.
            PillSync will extract visible text for you to check.
          </p>

          <div className="mr-intro-points">
            <span><CheckCircle2 size={15} /> Review before entering details</span>
            <span><CheckCircle2 size={15} /> No automatic medicine creation</span>
          </div>
        </div>

        <div className="mr-intro-art" aria-hidden="true">
          <div className="mr-art-orbit mr-art-orbit-one" />
          <div className="mr-art-orbit mr-art-orbit-two" />
          <div className="mr-art-icon">
            <FileImage size={53} strokeWidth={1.5} />
            <span><ScanLine size={19} /></span>
          </div>
        </div>
      </section>

      <div className="mr-workspace">
        <section className="mr-panel mr-upload-panel">
          <div className="mr-panel-heading">
            <div>
              <span className="mr-step">STEP 01</span>
              <h2>Choose an image</h2>
              <p>Upload a photo or capture one using your camera.</p>
            </div>
            <span className="mr-panel-icon"><ImagePlus size={20} /></span>
          </div>

          {!file ? (
            <div className="mr-dropzone">
              <span className="mr-upload-icon"><Upload size={25} /></span>
              <h3>Start with a clear image</h3>
              <p>Choose a medicine label, box or prescription image.</p>

              <div className="mr-upload-actions">
                <button
                  type="button"
                  className="mr-button mr-button-primary"
                  onClick={() => uploadRef.current?.click()}
                >
                  <Upload size={16} />
                  Browse files
                </button>

                <button
                  type="button"
                  className="mr-button mr-button-secondary"
                  onClick={() => cameraRef.current?.click()}
                >
                  <Camera size={16} />
                  Use camera
                </button>
              </div>

              <div className="mr-file-hint">
                JPEG, PNG or WebP <span>·</span> Maximum 8 MB
              </div>
            </div>
          ) : (
            <div className="mr-preview-wrap">
              <div className="mr-preview-top">
                <span className="mr-selected-label">
                  <CheckCircle2 size={15} />
                  Image selected
                </span>
                <button
                  type="button"
                  className="mr-remove-button"
                  onClick={clearSelection}
                  disabled={loading}
                >
                  <X size={15} /> Remove
                </button>
              </div>

              <div className="mr-image-frame">
                <img src={preview} alt="Selected medicine or prescription preview" />
              </div>

              <div className="mr-file-details">
                <span className="mr-file-symbol"><FileImage size={19} /></span>
                <span className="mr-file-name">
                  <strong>{file.name}</strong>
                  <small>{formatBytes(file.size)}</small>
                </span>
              </div>

              <button
                type="button"
                className="mr-button mr-button-primary mr-scan-button"
                onClick={scanImage}
                disabled={loading}
              >
                {loading ? (
                  <>
                    <LoaderCircle className="mr-spin" size={17} />
                    Reading image...
                  </>
                ) : (
                  <>
                    <ScanLine size={17} />
                    Scan medicine image
                  </>
                )}
              </button>
            </div>
          )}

          <input
            ref={uploadRef}
            className="mr-hidden-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleInputChange}
          />

          <input
            ref={cameraRef}
            className="mr-hidden-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={handleInputChange}
          />

          {error && (
            <div className="mr-error" role="alert">
              <AlertCircle size={17} />
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} aria-label="Dismiss error">
                <X size={15} />
              </button>
            </div>
          )}
        </section>

        <section className="mr-panel mr-result-panel">
          <div className="mr-panel-heading">
            <div>
              <span className="mr-step">STEP 02</span>
              <h2>Recognition result</h2>
              <p>Check the text carefully against your original image.</p>
            </div>
            <span className="mr-panel-icon"><Clipboard size={20} /></span>
          </div>

          {!recognition ? (
            <div className="mr-result-empty">
              <span className="mr-result-empty-icon">
                {loading ? (
                  <LoaderCircle className="mr-spin" size={28} />
                ) : (
                  <ScanLine size={29} />
                )}
              </span>
              <h3>{loading ? 'Reading your image...' : 'Your result will appear here'}</h3>
              <p>
                {loading
                  ? 'PillSync is processing the image. This may take a few moments.'
                  : 'Select an image and start a scan to see the extracted text.'}
              </p>
              {loading && <span className="mr-processing-tag">OCR PROCESSING</span>}
            </div>
          ) : (
            <div className="mr-result-content">
              <div className="mr-result-status">
                <span><CheckCircle2 size={16} /> Text extraction complete</span>
                <span className="mr-review-tag">Review required</span>
              </div>

              <div className="mr-metrics">
                <article>
                  <small>OCR confidence</small>
                  <strong>{hasConfidence ? `${confidence.toFixed(1)}%` : 'N/A'}</strong>
                </article>
                <article>
                  <small>Words detected</small>
                  <strong>{recognition.word_count ?? 'N/A'}</strong>
                </article>
                <article>
                  <small>Language</small>
                  <strong>{recognition.language || 'N/A'}</strong>
                </article>
              </div>

              <div className="mr-extracted-heading">
                <strong>Extracted text</strong>
                <button type="button" onClick={copyText}>
                  {copied ? <Check size={14} /> : <Clipboard size={14} />}
                  {copied ? 'Copied' : 'Copy text'}
                </button>
              </div>

              <pre className="mr-extracted-text">{recognition.extracted_text || 'No readable text was detected.'}</pre>

              <section className="mr-review-form" aria-labelledby="mr-review-title">
                <div className="mr-review-form-heading">
                  <div>
                    <span className="mr-step">STEP 03</span>
                    <h3 id="mr-review-title">Review medicine details</h3>
                    <p>OCR hints are editable. Blank fields must be entered and verified by you.</p>
                  </div>
                  <span className="mr-review-tag">Manual verification</span>
                </div>

                                {drafts.length > 0 && (
                  <div className="mr-medicine-drafts">
                    {drafts.map((draft, index) => {
                      const isSaved = savedMedications.some(saved => saved.draftId === draft.id)

                      return (
                        <article className="mr-medicine-card" key={draft.id}>
                          <div className="mr-medicine-card-heading">
                            <div>
                              <span className="mr-medicine-number">MEDICINE {index + 1}</span>
                              <strong>{draft.name.trim() || 'Medicine details'}</strong>
                              <small>{isSaved ? 'Saved to My Medicines' : 'Review and complete the details'}</small>
                            </div>

                            {isSaved ? (
                              <span className="mr-medicine-saved">
                                <CheckCircle2 size={14} /> Saved
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="mr-remove-medicine"
                                onClick={() => removeDraft(draft.id)}
                                disabled={savingMedication}
                                aria-label={`Remove medicine ${index + 1}`}
                              >
                                <X size={14} /> Remove
                              </button>
                            )}
                          </div>

                          <div className="mr-review-grid">
                            <label className="mr-review-field mr-review-wide">
                              Medicine name *
                              <input
                                maxLength="150"
                                disabled={savingMedication || isSaved}
                                value={draft.name}
                                onChange={event => updateDraft(draft.id, 'name', event.target.value)}
                                placeholder="Enter the medicine name"
                              />
                            </label>

                            <label className="mr-review-field">
                              Dosage / strength *
                              <input
                                maxLength="100"
                                disabled={savingMedication || isSaved}
                                value={draft.dosage}
                                onChange={event => updateDraft(draft.id, 'dosage', event.target.value)}
                                placeholder="e.g. 500 mg"
                              />
                            </label>

                            <label className="mr-review-field">
                              Medicine type
                              <select
                                disabled={savingMedication || isSaved}
                                value={draft.medicine_type}
                                onChange={event => updateDraft(draft.id, 'medicine_type', event.target.value)}
                              >
                                <option value="">Not specified</option>
                                {['Tablet', 'Capsule', 'Syrup', 'Injection', 'Inhaler', 'Drops', 'Cream', 'Other'].map(type => (
                                  <option key={type}>{type}</option>
                                ))}
                              </select>
                            </label>

                            <label className="mr-review-field">
                              Frequency *
                              <input
                                maxLength="100"
                                disabled={savingMedication || isSaved}
                                value={draft.frequency}
                                onChange={event => updateDraft(draft.id, 'frequency', event.target.value)}
                                placeholder="Enter exactly as prescribed"
                              />
                            </label>

                            <label className="mr-review-field">
                              Opening quantity
                              <input
                                type="number"
                                min="0"
                                step="1"
                                disabled={savingMedication || isSaved}
                                value={draft.quantity}
                                onChange={event => updateDraft(draft.id, 'quantity', event.target.value)}
                                placeholder="Optional"
                              />
                            </label>

                            <label className="mr-review-field">
                              Start date *
                              <input
                                type="date"
                                disabled={savingMedication || isSaved}
                                value={draft.start_date}
                                onChange={event => updateDraft(draft.id, 'start_date', event.target.value)}
                              />
                            </label>

                            <label className="mr-review-field">
                              End date
                              <input
                                type="date"
                                min={draft.start_date || undefined}
                                disabled={savingMedication || isSaved}
                                value={draft.end_date}
                                onChange={event => updateDraft(draft.id, 'end_date', event.target.value)}
                              />
                            </label>

                            <label className="mr-review-field">
                              Health condition
                              <input
                                maxLength="150"
                                disabled={savingMedication || isSaved}
                                value={draft.health_condition}
                                onChange={event => updateDraft(draft.id, 'health_condition', event.target.value)}
                                placeholder="Optional"
                              />
                            </label>

                            <label className="mr-review-field mr-review-wide">
                              Instructions (optional)
                              <textarea
                                rows="2"
                                maxLength="500"
                                disabled={savingMedication || isSaved}
                                value={draft.instructions}
                                onChange={event => updateDraft(draft.id, 'instructions', event.target.value)}
                                placeholder="Only enter instructions confirmed from your prescription or healthcare professional."
                              />
                            </label>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                )}

                {hasIncompleteDrafts && drafts.length > 0 && (
                  <p className="mr-required-note">
                    Complete every medicine's name, dosage, frequency and start date before saving. Missing details must be verified by you.
                  </p>
                )}

                {saveErrors.length > 0 && (
                  <div className="mr-batch-errors" role="alert">
                    <strong>Some medicines need attention</strong>
                    {saveErrors.map(item => (
                      <p key={item.draftId}>
                        <span>{item.name || 'Medicine'}:</span> {item.message}
                      </p>
                    ))}
                  </div>
                )}
              </section>

              <div className="mr-warning">
                <AlertCircle size={18} />
                <div>
                  <strong>Please verify every detail</strong>
                  <p>
                    OCR can misread medicine names, strengths, numbers and
                    instructions. Compare the extracted text with the original
                    packaging or prescription. Do not rely on this result to
                    decide how or when to take a medicine.
                  </p>
                </div>
              </div>

              <label className="mr-confirm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={event => setConfirmed(event.target.checked)}
                />
                <span>
                  I have reviewed the extracted text and will manually verify
                  the medicine details before saving them.
                </span>
              </label>

                            {drafts.length > 0 && savedMedications.length < drafts.length && (
                <button
                  type="button"
                  className="mr-button mr-button-primary mr-continue-button"
                  disabled={!confirmed || hasIncompleteDrafts || savingMedication}
                  onClick={saveVerifiedMedication}
                >
                  {savingMedication ? (
                    <LoaderCircle className="mr-spin" size={17} />
                  ) : (
                    <CheckCircle2 size={17} />
                  )}
                  {savingMedication
                    ? 'Saving verified medicines...'
                    : savedMedications.length > 0
                      ? 'Retry unsaved medicines'
                      : `Add ${drafts.length} verified medicine${drafts.length === 1 ? '' : 's'} to My Medicines`}
                </button>
              )}

              {savedMedications.length > 0 && (
                <div className="mr-saved-success" role="status">
                  <CheckCircle2 size={19} />
                  <div>
                    <strong>{savedMedications.length} of {drafts.length} medicines saved to My Medicines</strong>
                    <span>Each saved medicine has its own record. No reminder schedules were created.</span>
                  </div>
                  {savedMedications.length === drafts.length && (
                    <button
                      type="button"
                      className="mr-button mr-button-primary"
                      onClick={onGoToMedicines}
                    >
                      View My medicines <ArrowRight size={16} />
                    </button>
                  )}
                </div>
              )}

              <p className="mr-next-note">
                OCR never fills frequency or reminder timing. After saving, create a reminder schedule separately and enter its time and recurrence yourself.
              </p>

              <button
                type="button"
                className="mr-rescan-button"
                onClick={() => {
                  setRecognition(null)
                  setConfirmed(false)
                  setCopied(false)
                  setError('')
                }}
              >
                <RotateCcw size={14} />
                Scan this image again
              </button>
            </div>
          )}
        </section>
      </div>

      <section className="mr-safety-note">
        <span className="mr-safety-icon"><ShieldCheck size={19} /></span>
        <div>
          <strong>Recognition is not medical advice</strong>
          <p>
            PillSync only extracts visible text from your image. It does not
            prescribe medicines, determine dosage, recommend treatment or
            automatically add medicines to your account.
          </p>
        </div>
      </section>
    </main>
  )
}
