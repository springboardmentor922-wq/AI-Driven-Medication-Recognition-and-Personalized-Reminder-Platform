import {
  Camera,
  CheckCircle2,
  Clock3,
  Image,
  Package,
  ScanLine,
  Upload,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  confirmMyMedicineScan,
  createMyMedicationSchedule,
  extractMedicineScanText,
  getMyMedicineScans,
  getPatientHealthConditions,
} from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import { Panel } from '../components/DashboardComponents.jsx'
import Notice from '../components/Notice.jsx'
import {
  recognizeMedicineImage,
  validateMedicineImage,
} from '../scanner/medicineOcr.js'
import './ScanMedicinePage.css'

const SCHEDULE_MEDICINE_HANDOFF_KEY = 'pillsync:schedule-medicine-id'

const MEDICINE_TYPES = [
  'tablet',
  'capsule',
  'syrup',
  'liquid',
  'injection',
  'drops',
  'cream',
  'inhaler',
  'patch',
  'other',
]

function localDateString() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function createEmptyForm() {
  return {
    medicine_name: '',
    medicine_type: '',
    dosage: '',
    generic_name: '',
    dosage_form: '',
    total_quantity: '',
    quantity_unit: '',
    frequency: '',
    health_condition: '',
    health_condition_text: '',
    start_date: localDateString(),
    instructions: '',
    brand_name: '',
    expiry_date: '',
    manufacturing_date: '',
    batch_number: '',
    manufacturer: '',
    storage_instructions: '',
    usage_instructions: '',
    indications: '',
    dosage_per_dose: '',
    schedule_frequency: '',
    scheduled_times: [''],
    schedule_end_date: '',
    food_instructions: '',
    save_schedule: false,
  }
}

function hasExtractedValue(value) {
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'string') return Boolean(value.trim())
  return value !== null && value !== undefined
}

function extractionEntries(result) {
  if (Array.isArray(result.medicines) && result.medicines.length) {
    return result.medicines
  }
  return [{ fields: result.fields || {}, confidence: result.confidence || {} }]
}

function mergeExtractionResults(localResult, apiResult) {
  const localEntries = extractionEntries(localResult)
  const apiEntries = extractionEntries(apiResult)
  const count = Math.max(localEntries.length, apiEntries.length)
  const medicines = Array.from({ length: count }, (_, index) => {
    const local = localEntries[index] || { fields: {}, confidence: {} }
    const remote = apiEntries[index] || { fields: {}, confidence: {} }
    const fields = { ...local.fields }
    const confidence = { ...local.confidence }
    for (const [key, value] of Object.entries(remote.fields || {})) {
      if (hasExtractedValue(value)) fields[key] = value
    }
    for (const [key, value] of Object.entries(remote.confidence || {})) {
      if (value > 0) confidence[key] = value
    }
    return { fields, confidence }
  })

  return {
    ...localResult,
    fields: medicines[0]?.fields || {},
    confidence: medicines[0]?.confidence || {},
    medicines,
  }
}

function createFormFromExtraction(fields, conditions) {
  const times = Array.isArray(fields.scheduled_times)
    ? fields.scheduled_times.filter(Boolean)
    : []
  const frequency = fields.frequency || ''
  const scheduleFrequency =
    fields.schedule_frequency ||
    ({
      once: 'once',
      'once daily': 'once',
      twice: 'twice',
      'twice daily': 'twice',
      three_times_daily: 'three_times_daily',
      'three times daily': 'three_times_daily',
    }[frequency.toLowerCase()] || '')
  const conditionName = (fields.health_condition || '').trim().toLowerCase()
  const matchingCondition = conditions.find(
    (condition) => condition.name.trim().toLowerCase() === conditionName,
  )
  const quantity = /^\s*(\d+(?:\.\d+)?)/.exec(fields.total_quantity || '')?.[1] || ''
  const rawQuantityUnit = /\d+(?:[.,]\d+)?\s*([a-zA-Z]+)/.exec(fields.total_quantity || '')?.[1]?.toLowerCase() || ''
  const quantityUnitAliases = {
    tablets: 'tablet', tabs: 'tablet', tab: 'tablet',
    capsules: 'capsule', caps: 'capsule', cap: 'capsule',
    milliliters: 'ml', millilitres: 'ml', milliliter: 'ml', millilitre: 'ml',
    milligrams: 'mg', milligram: 'mg', micrograms: 'mcg', microgram: 'mcg',
    grams: 'g', gram: 'g', doses: 'dose', patches: 'patch', puffs: 'puff',
    drops: 'drop', sachets: 'sachet', units: 'unit',
  }
  const quantityUnit = quantityUnitAliases[rawQuantityUnit] || rawQuantityUnit

  return {
    ...createEmptyForm(),
    medicine_name: fields.medicine_name || '',
    medicine_type: fields.medicine_type || fields.dosage_form || '',
    dosage: fields.strength || fields.dosage || '',
    brand_name: fields.brand_name || '',
    expiry_date: fields.expiry_date || '',
    batch_number: fields.batch_number || '',
    manufacturer: fields.manufacturer || '',
    generic_name: fields.generic_name || '',
    dosage_form: fields.dosage_form || fields.medicine_type || '',
    manufacturing_date: fields.manufacturing_date || '',
    storage_instructions: fields.storage_instructions || '',
    usage_instructions: fields.usage_instructions || '',
    indications: fields.indications || '',
    instructions: fields.usage_instructions || '',
    total_quantity: quantity,
    quantity_unit: quantityUnit,
    frequency,
    health_condition: matchingCondition ? String(matchingCondition.id) : '',
    health_condition_text: fields.health_condition || '',
    dosage_per_dose: fields.dosage_per_dose || '',
    schedule_frequency: scheduleFrequency,
    scheduled_times: times.length ? times : [''],
    schedule_end_date: fields.duration_end_date || '',
    food_instructions: fields.food_instructions || '',
    save_schedule: Boolean(
      fields.dosage_per_dose &&
        scheduleFrequency &&
        times.length,
    ),
  }
}

function sourceLabel(source) {
  return source === 'camera'
    ? 'Camera'
    : source === 'upload'
      ? 'Image upload'
      : 'Manual entry'
}

function confidenceLabel(confidence) {
  if (!confidence) return ''
  if (confidence >= 0.85) return 'Strong extraction estimate ? verify'
  if (confidence >= 0.65) return 'Extraction estimate ? review'
  return 'Weak extraction estimate ? verify'
}

function formatScannedAt(value) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function ScanMedicinePage() {
  const { token, user } = useAuth()
  const navigate = useNavigate()
  const videoRef = useRef(null)
  const fileInputRef = useRef(null)
  const [cameraStream, setCameraStream] = useState(null)
  const [cameraReady, setCameraReady] = useState(false)
  const [isCameraStarting, setIsCameraStarting] = useState(false)
  const [selectedImage, setSelectedImage] = useState(null)
  const [imagePreview, setImagePreview] = useState('')
  const [source, setSource] = useState('manual')
  const [forms, setForms] = useState([createEmptyForm()])
  const [activeMedicineIndex, setActiveMedicineIndex] = useState(0)
  const [isFormVisible, setIsFormVisible] = useState(false)
  const [ocrProgress, setOcrProgress] = useState(null)
  const [ocrText, setOcrText] = useState('')
  const [ocrConfidenceByMedicine, setOcrConfidenceByMedicine] = useState([])
  const [ocrQuality, setOcrQuality] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [duplicateMedicine, setDuplicateMedicine] = useState(null)
  const [savedMedicine, setSavedMedicine] = useState(null)
  const [confirmedMedicineIndices, setConfirmedMedicineIndices] = useState([])
  const [conditions, setConditions] = useState([])
  const [conditionError, setConditionError] = useState('')
  const [scanHistory, setScanHistory] = useState([])
  const [historyError, setHistoryError] = useState('')
  const [isHistoryLoading, setIsHistoryLoading] = useState(true)
  const activeForm = forms[activeMedicineIndex] || createEmptyForm()
  const matchingHealthCondition = conditions.find(
    (condition) =>
      condition.name.trim().toLowerCase() ===
      activeForm.health_condition_text.trim().toLowerCase(),
  )
  const form =
    !activeForm.health_condition && matchingHealthCondition
      ? {
          ...activeForm,
          health_condition: String(matchingHealthCondition.id),
        }
      : activeForm
  const ocrConfidence = ocrConfidenceByMedicine[activeMedicineIndex] || {}

  function updateActiveForm(updater) {
    setForms((currentForms) =>
      currentForms.map((currentForm, index) =>
        index === activeMedicineIndex
          ? typeof updater === 'function'
            ? updater(currentForm)
            : updater
          : currentForm,
      ),
    )
  }

  useEffect(() => {
    let active = true
    getPatientHealthConditions(token, user.id)
      .then((records) => {
        if (active) setConditions(records)
      })
      .catch((requestError) => {
        if (active) {
          setConditionError(
            requestError.message || 'Unable to load health conditions.',
          )
        }
      })
    return () => {
      active = false
    }
  }, [token, user.id])

  useEffect(() => {
    let active = true
    setIsHistoryLoading(true)
    getMyMedicineScans(token)
      .then((records) => {
        if (active) {
          setScanHistory(records)
          setHistoryError('')
        }
      })
      .catch((requestError) => {
        if (active) {
          setHistoryError(
            requestError.message || 'Unable to load your scan history.',
          )
        }
      })
      .finally(() => {
        if (active) setIsHistoryLoading(false)
      })
    return () => {
      active = false
    }
  }, [token])

  useEffect(() => {
    if (!cameraStream || !videoRef.current) return undefined

    videoRef.current.srcObject = cameraStream
    videoRef.current.play().catch(() => {
      setError('The camera preview could not start. Check your camera permission.')
    })
    return () => {
      cameraStream.getTracks().forEach((track) => track.stop())
    }
  }, [cameraStream])

  useEffect(
    () => () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview)
    },
    [imagePreview],
  )

  function stopCamera() {
    setCameraStream(null)
    setCameraReady(false)
  }

  async function startCamera() {
    setError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        'Camera access is not available in this browser. Use an image upload or enter the details manually.',
      )
      return
    }

    setIsCameraStarting(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      setCameraStream(stream)
    } catch (cameraError) {
      setError(
        cameraError.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access in your browser settings, or upload an image instead.'
          : 'Unable to open the camera. Check that it is connected and not being used by another app.',
      )
    } finally {
      setIsCameraStarting(false)
    }
  }

  async function recognizeImage(file, imageSource) {
    const validationMessage = validateMedicineImage(file)
    if (validationMessage) {
      setError(validationMessage)
      return
    }

    stopCamera()
    setError('')
    setMessage('')
    setDuplicateMedicine(null)
    setSavedMedicine(null)
    setConfirmedMedicineIndices([])
    setSelectedImage(file)
    setImagePreview(URL.createObjectURL(file))
    setSource(imageSource)
    setForms([createEmptyForm()])
    setActiveMedicineIndex(0)
    setIsFormVisible(true)
    setOcrText('')
    setOcrConfidenceByMedicine([])
    setOcrQuality(null)
    setOcrProgress({ label: 'Starting text recognition', progress: 0 })

    try {
      setOcrProgress({ label: 'Preprocessing and reading the label', progress: 35 })
      const localResult = await recognizeMedicineImage(file)
      const recognizedText = localResult.raw_text
      setOcrQuality(localResult.quality || null)
      setOcrProgress({ label: 'Structuring extracted details', progress: 80 })

      let extracted = localResult
      let extractionWarning = ''
      try {
        if (recognizedText) {
          const apiResult = await extractMedicineScanText(token, recognizedText)
          extracted = mergeExtractionResults(localResult, apiResult)
        }
      } catch (requestError) {
        extractionWarning = ` Detail extraction service unavailable; using on-device results. ${requestError.message || ''}`.trim()
      }
      const entries = extractionEntries(extracted)
      const nextForms = entries.map((entry) =>
        createFormFromExtraction(entry.fields || {}, conditions),
      )
      setOcrText(recognizedText)
      setForms(nextForms.length ? nextForms : [createEmptyForm()])
      setActiveMedicineIndex(0)
      setOcrConfidenceByMedicine(
        entries.map((entry) => entry.confidence || {}),
      )
      setMessage(
        recognizedText
          ? `${entries.length > 1 ? `${entries.length} medicines detected. Review and confirm each one separately. ` : ''}Review every field and correct anything the scan did not identify accurately.${extractionWarning}`
          : 'The image could not be read. Retake it clearly or enter the medicine details manually.',
      )
    } catch (recognitionError) {
      setError(
        `Text recognition failed. You can still enter the details manually. ${recognitionError.message || ''}`.trim(),
      )
    } finally {
      setOcrProgress(null)
    }
  }

  async function captureCameraImage() {
    const video = videoRef.current
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setError('Wait for the camera preview before taking a picture.')
      return
    }

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    if (!context) {
      setError('This browser could not prepare the camera image.')
      return
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92),
    )
    if (!blob) {
      setError('The camera image could not be captured. Try taking another picture.')
      return
    }

    stopCamera()
    await recognizeImage(
      new File([blob], 'medicine-capture.jpg', {
        type: 'image/jpeg',
        lastModified: Date.now(),
      }),
      'camera',
    )
  }

  function handleImageSelection(event) {
    const [file] = event.target.files || []
    event.target.value = ''
    if (file) void recognizeImage(file, 'upload')
  }

  function startManualEntry() {
    setError('')
    setMessage('')
    setDuplicateMedicine(null)
    setSavedMedicine(null)
    setSelectedImage(null)
    setSource('manual')
    setOcrProgress(null)
    setOcrText('')
    setOcrConfidenceByMedicine([])
    setOcrQuality(null)
    setConfirmedMedicineIndices([])
    if (!isFormVisible) {
      setForms([createEmptyForm()])
      setActiveMedicineIndex(0)
    }
    setIsFormVisible(true)
    stopCamera()
  }

  function handleFieldChange(event) {
    const { name, value } = event.target
    const isScheduleField = [
      'dosage_per_dose',
      'schedule_frequency',
    ].includes(name)
    updateActiveForm((current) => ({
      ...current,
      [name]: value,
      ...(isScheduleField ? { save_schedule: true } : {}),
    }))
  }

  async function saveConfirmedMedicine(options = {}) {
    setError('')
    setMessage('')
    setIsSaving(true)

    const medicine = {
      medicine_name: form.medicine_name.trim(),
      medicine_type: form.medicine_type,
      dosage: form.dosage.trim(),
      total_quantity: form.total_quantity,
      quantity_unit: form.quantity_unit || null,
      frequency: form.frequency.trim(),
      health_condition: form.health_condition
        ? Number(form.health_condition)
        : null,
      start_date: form.start_date,
      end_date: null,
      instructions: form.instructions.trim() || null,
      is_active: true,
    }
    const scan = {
      medicine,
      scan_source: source,
      brand_name: form.brand_name.trim() || null,
      expiry_date: form.expiry_date || null,
      batch_number: form.batch_number.trim() || null,
      manufacturer: form.manufacturer.trim() || null,
      generic_name: form.generic_name.trim() || null,
      dosage_form: form.dosage_form.trim() || null,
      manufacturing_date: form.manufacturing_date || null,
      storage_instructions: form.storage_instructions.trim() || null,
      usage_instructions: form.usage_instructions.trim() || null,
      indications: form.indications.trim() || null,
      raw_ocr_text: ocrText || null,
      confidence: ocrConfidence,
      ...options,
    }

    let result
    try {
      result = await confirmMyMedicineScan(token, scan)
    } catch (requestError) {
      setError(requestError.message || 'Unable to save the confirmed medicine.')
      return
    } finally {
      setIsSaving(false)
    }

    if (result.duplicate_detected) {
      setDuplicateMedicine(result.existing_medicine)
      setMessage(result.message)
      return
    }

    setConfirmedMedicineIndices((current) =>
      current.includes(activeMedicineIndex)
        ? current
        : [...current, activeMedicineIndex],
    )
    setDuplicateMedicine(null)
    setMessage(result.message)

    if (
      !options.existing_medicine_id &&
      form.save_schedule &&
      form.dosage_per_dose.trim() &&
      form.scheduled_times.some(Boolean)
    ) {
      const scheduledTimes = form.scheduled_times.filter(Boolean)
      const frequencyCount = {
        once: 1,
        twice: 2,
        three_times_daily: 3,
      }[form.schedule_frequency]
      if (
        form.schedule_frequency === 'custom' ||
        (frequencyCount && scheduledTimes.length === frequencyCount)
      ) {
        try {
          await createMyMedicationSchedule(token, {
            medicine_id: result.medicine.id,
            dosage_per_dose: form.dosage_per_dose.trim(),
            frequency: form.schedule_frequency,
            scheduled_times: scheduledTimes,
            start_date: form.start_date,
            end_date: form.schedule_end_date || null,
            repeat_type: 'daily',
            repeat_days: [],
            food_instructions: form.food_instructions.trim() || null,
            is_active: true,
          })
          setMessage(`${result.message} Medication schedule was saved too.`)
        } catch (scheduleError) {
          setMessage(
            `${result.message} The schedule could not be saved automatically: ${scheduleError.message || 'Please add it manually.'}`,
          )
        }
      } else {
        setMessage(
          `${result.message} The schedule was not saved because the selected reminder frequency and times did not match.`,
        )
      }
    } else if (!options.existing_medicine_id && form.save_schedule) {
      setMessage(
        `${result.message} Complete dose per intake and reminder time on the dashboard to create its schedule.`,
      )
    }
    window.dispatchEvent(new Event('pillsync:medicines-changed'))
    try {
      const records = await getMyMedicineScans(token)
      setScanHistory(records)
      setHistoryError('')
    } catch (requestError) {
      setHistoryError(
        requestError.message || 'The scan was saved, but history did not refresh.',
      )
    }

    const confirmedIndices = new Set([
      ...confirmedMedicineIndices,
      activeMedicineIndex,
    ])
    const nextMedicineIndex = forms.findIndex(
      (_, index) => !confirmedIndices.has(index),
    )
    if (nextMedicineIndex >= 0) {
      setSavedMedicine(null)
      setActiveMedicineIndex(nextMedicineIndex)
      setMessage(
        `${form.medicine_name} was saved. Review and confirm medicine ${nextMedicineIndex + 1} of ${forms.length}.`,
      )
    } else {
      setSavedMedicine(result.medicine)
      setMessage(
        forms.length > 1
          ? `All ${forms.length} medicines were confirmed and saved.`
          : result.message,
      )
    }
  }

  function continueToSchedule() {
    if (!savedMedicine || !Number.isInteger(savedMedicine.id) || savedMedicine.id <= 0) {
      setError('The saved medicine could not be selected for scheduling.')
      return
    }
    sessionStorage.setItem(
      SCHEDULE_MEDICINE_HANDOFF_KEY,
      String(savedMedicine.id),
    )
    navigate('/patient#schedule')
  }

  function navigateToMedicineInfo() {
    const medicineName = form.medicine_name.trim()
    if (!medicineName) {
      setError('No medicine name available to look up.')
      return
    }
    navigate(`/patient/medicine-details?name=${encodeURIComponent(medicineName)}`, { state: { extracted: { ...form }, confidence: ocrConfidence, imageQuality: ocrQuality, rawText: ocrText } })
  }

  return (
    <DashboardLayout role="patient">
      <div className="medicine-scanner-page">
        <header className="page-heading scanner-page-heading">
          <div>
            <p className="page-eyebrow">Medicine tools</p>
            <h1>Scan Medicine</h1>
            <p>
              Read packaging with your camera or an image, then review and
              confirm every detail before it is saved.
            </p>
          </div>
          <span className="scanner-heading-icon" aria-hidden="true">
            <ScanLine size={23} />
          </span>
        </header>

        <div className="scanner-privacy-note" role="note">
          <Image size={17} />
          <span>
            Recognition runs in your browser. The medicine image is not uploaded
            to PillSync.
          </span>
        </div>

        {error && <Notice variant="error">{error}</Notice>}
        {message && (
          <Notice variant={savedMedicine ? 'success' : 'info'}>{message}</Notice>
        )}
        {conditionError && <Notice variant="error">{conditionError}</Notice>}
        {ocrQuality?.warnings?.length > 0 && (
          <Notice variant="warning">
            <strong>Image quality may affect recognition.</strong>{' '}
            {ocrQuality.warnings.join(' ')} Review every extracted value against the package before saving.
          </Notice>
        )}

        <Panel
          title="Capture medicine packaging"
          subtitle="Use a clear, well-lit image of the label or enter the details yourself."
          className="scanner-capture-panel"
        >
          <div className="scanner-capture-actions">
            {!cameraStream ? (
              <button
                className="button button-small"
                type="button"
                disabled={isCameraStarting}
                onClick={() => void startCamera()}
              >
                <Camera size={16} />
                {isCameraStarting ? 'Opening camera…' : 'Use camera'}
              </button>
            ) : (
              <button
                className="button button-small scanner-secondary-button"
                type="button"
                onClick={stopCamera}
              >
                Stop camera
              </button>
            )}
            <label className="button button-small scanner-secondary-button">
              <Upload size={16} /> Upload image
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageSelection}
                hidden
              />
            </label>
            {(selectedImage || isFormVisible) && (
              <button
                className="text-button scanner-manual-button"
                type="button"
                onClick={() => {
                  if (selectedImage) void recognizeImage(selectedImage, source)
                  else fileInputRef.current?.click()
                }}
              >
                Rescan
              </button>
            )}
            <button
              className="text-button scanner-manual-button"
              type="button"
              onClick={startManualEntry}
            >
              Enter details manually
            </button>
          </div>

          {cameraStream && (
            <div className="scanner-camera-frame">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                onCanPlay={() => setCameraReady(true)}
                aria-label="Live medicine camera preview"
              />
              <button
                className="button button-small"
                type="button"
                disabled={!cameraReady || Boolean(ocrProgress)}
                onClick={() => void captureCameraImage()}
              >
                <Camera size={15} /> Capture and scan
              </button>
            </div>
          )}

          {selectedImage && imagePreview && (
            <div className="scanner-image-preview">
              <img src={imagePreview} alt="Selected medicine packaging preview" />
              <span>{selectedImage.name}</span>
            </div>
          )}

          {ocrProgress && (
            <div className="scanner-progress" role="status" aria-live="polite">
              <span>
                {ocrProgress.label}
                {ocrProgress.progress > 0
                  ? ` · ${ocrProgress.progress}%`
                  : ''}
              </span>
              <progress max="100" value={ocrProgress.progress}>
                {ocrProgress.progress}%
              </progress>
            </div>
          )}
        </Panel>

        {isFormVisible && (
          <Panel
            title="Review and confirm"
            subtitle="Only the details you confirm here will be saved. Unknown information stays blank."
            className="scanner-confirm-panel"
          >
            {forms.length > 1 && (
              <label>
                Medicine to review
                <select
                  value={activeMedicineIndex}
                  onChange={(event) => {
                    setActiveMedicineIndex(Number(event.target.value))
                    setDuplicateMedicine(null)
                    setSavedMedicine(null)
                  }}
                >
                  {forms.map((medicineForm, index) => (
                    <option key={`${index}-${medicineForm.medicine_name}`} value={index}>
                      {index + 1}. {medicineForm.medicine_name || 'Unidentified medicine'}
                      {confirmedMedicineIndices.includes(index) ? ' (saved)' : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {ocrQuality && (
              <p className="scanner-quality-summary" role="status">
                OCR image quality: brightness {ocrQuality.brightness}/255, contrast {ocrQuality.contrast}/255. These measures describe the image only; extracted medicine details are unverified.
              </p>
            )}
            {ocrText && (
              <details className="scanner-recognized-text">
                <summary>Show recognized packaging text</summary>
                <pre>{ocrText}</pre>
              </details>
            )}
            {ocrConfidenceByMedicine.length > 0 && (
              <p className="scanner-confidence-note">
                Field indicators are parser estimates, not calibrated probabilities
                or verified medicine information. Compare every value with the
                package before saving.
              </p>
            )}
            <form
              className="scanner-confirm-form"
              onSubmit={(event) => {
                event.preventDefault()
                void saveConfirmedMedicine()
              }}
            >
              <div className="scanner-form-grid">
                <label>
                  Medicine name
                  <input
                    name="medicine_name"
                    required
                    maxLength={150}
                    value={form.medicine_name}
                    onChange={handleFieldChange}
                  />
                  {ocrConfidence.medicine_name > 0 && (
                    <small className="scanner-confidence">
                      {confidenceLabel(ocrConfidence.medicine_name)}
                    </small>
                  )}
                </label>
                <label>
                  Brand name
                  <input
                    name="brand_name"
                    maxLength={150}
                    value={form.brand_name}
                    onChange={handleFieldChange}
                  />
                  {ocrConfidence.brand_name > 0 && (
                    <small className="scanner-confidence">
                      {confidenceLabel(ocrConfidence.brand_name)}
                    </small>
                  )}
                </label>
                <label>
                  Generic name / active ingredient
                  <input
                    name="generic_name"
                    maxLength={150}
                    value={form.generic_name}
                    onChange={handleFieldChange}
                  />
                  {ocrConfidence.generic_name > 0 && (
                    <small className="scanner-confidence">
                      {confidenceLabel(ocrConfidence.generic_name)}
                    </small>
                  )}
                </label>
                <label>
                  Strength / dosage
                  <input
                    name="dosage"
                    required
                    maxLength={100}
                    placeholder="Enter the strength shown on the label"
                    value={form.dosage}
                    onChange={handleFieldChange}
                  />
                  {ocrConfidence.strength > 0 || ocrConfidence.dosage > 0 ? (
                    <small className="scanner-confidence">
                      {confidenceLabel(ocrConfidence.strength || ocrConfidence.dosage)}
                    </small>
                  ) : null}
                </label>
                <label>
                  Medicine type
                  <select
                    name="medicine_type"
                    required
                    value={form.medicine_type}
                    onChange={handleFieldChange}
                  >
                    <option value="">Select type</option>
                    {MEDICINE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type[0].toUpperCase() + type.slice(1)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Dosage form
                  <select
                    name="dosage_form"
                    value={form.dosage_form}
                    onChange={handleFieldChange}
                  >
                    <option value="">Select form</option>
                    {MEDICINE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type[0].toUpperCase() + type.slice(1)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Total quantity
                  <input
                    name="total_quantity"
                    type="number"
                    required
                    min="0.01"
                    max="99999999.99"
                    step="0.01"
                    value={form.total_quantity}
                    onChange={handleFieldChange}
                  />
                </label>
                <label>
                  Stock unit
                  <select
                    name="quantity_unit"
                    required
                    value={form.quantity_unit}
                    onChange={handleFieldChange}
                  >
                    <option value="">Select stock unit</option>
                    {['tablet', 'capsule', 'ml', 'mg', 'mcg', 'g', 'iu', 'dose', 'patch', 'puff', 'drop', 'sachet', 'unit'].map((unit) => (
                      <option key={unit} value={unit}>{unit}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Frequency description
                  <input
                    name="frequency"
                    required
                    maxLength={100}
                    placeholder="For example, once daily"
                    value={form.frequency}
                    onChange={handleFieldChange}
                  />
                </label>
                <label>
                  Dose per intake
                  <input
                    name="dosage_per_dose"
                    maxLength={100}
                    placeholder="For example, 1 tablet"
                    value={form.dosage_per_dose}
                    onChange={handleFieldChange}
                  />
                </label>
                <label>
                  Reminder frequency
                  <select
                    name="schedule_frequency"
                    value={form.schedule_frequency}
                    onChange={handleFieldChange}
                  >
                    <option value="">Select reminder frequency</option>
                    <option value="once">Once daily</option>
                    <option value="twice">Twice daily</option>
                    <option value="three_times_daily">Three times daily</option>
                    <option value="custom">Custom times</option>
                  </select>
                </label>
                {form.scheduled_times.map((scheduledTime, index) => (
                  <label key={index}>
                    Reminder time {index + 1}
                    <input
                      type="time"
                      value={scheduledTime}
                      onChange={(event) =>
                      updateActiveForm((current) => ({
                          ...current,
                          save_schedule: true,
                          scheduled_times: current.scheduled_times.map(
                            (value, timeIndex) =>
                              timeIndex === index ? event.target.value : value,
                          ),
                        }))
                      }
                    />
                  </label>
                ))}
                <button
                  className="text-button scanner-manual-button"
                  type="button"
                  onClick={() =>
                    updateActiveForm((current) => ({
                      ...current,
                      save_schedule: true,
                      scheduled_times: [...current.scheduled_times, ''],
                    }))
                  }
                >
                  Add reminder time
                </button>
                <label>
                  Schedule end date
                  <input
                    name="schedule_end_date"
                    type="date"
                    value={form.schedule_end_date}
                    onChange={handleFieldChange}
                  />
                </label>
                <label>
                  Food instructions
                  <input
                    name="food_instructions"
                    maxLength={300}
                    placeholder="Before or after food"
                    value={form.food_instructions}
                    onChange={handleFieldChange}
                  />
                </label>
                <label>
                  Expiry date
                  <input
                    name="expiry_date"
                    type="date"
                    value={form.expiry_date}
                    onChange={handleFieldChange}
                  />
                </label>
                <label>
                  Manufacturing date
                  <input
                    name="manufacturing_date"
                    type="date"
                    value={form.manufacturing_date}
                    onChange={handleFieldChange}
                  />
                </label>
                <label>
                  Batch number
                  <input
                    name="batch_number"
                    maxLength={100}
                    value={form.batch_number}
                    onChange={handleFieldChange}
                  />
                </label>
                <label>
                  Manufacturer
                  <input
                    name="manufacturer"
                    maxLength={150}
                    value={form.manufacturer}
                    onChange={handleFieldChange}
                  />
                </label>
                <label>
                  Start date
                  <input
                    name="start_date"
                    type="date"
                    required
                    value={form.start_date}
                    onChange={handleFieldChange}
                  />
                </label>
                <label>
                  Health condition
                  <select
                    name="health_condition"
                    value={form.health_condition}
                    onChange={handleFieldChange}
                  >
                    <option value="">None</option>
                    {conditions.map((condition) => (
                      <option key={condition.id} value={condition.id}>
                        {condition.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="scanner-form-instructions">
                  Storage instructions (optional)
                  <textarea
                    name="storage_instructions"
                    rows={2}
                    maxLength={4000}
                    value={form.storage_instructions}
                    onChange={handleFieldChange}
                  />
                </label>
                <label className="scanner-form-instructions">
                  Medical uses / indications printed on package (optional)
                  <textarea
                    name="indications"
                    rows={3}
                    maxLength={4000}
                    value={form.indications}
                    onChange={handleFieldChange}
                  />
                </label>
                <label className="scanner-form-instructions">
                  Printed usage instructions (optional)
                  <textarea
                    name="usage_instructions"
                    rows={3}
                    maxLength={4000}
                    value={form.usage_instructions}
                    onChange={(event) => {
                      handleFieldChange(event)
                      updateActiveForm((current) => ({
                        ...current,
                        instructions: event.target.value,
                      }))
                    }}
                  />
                </label>
                <label className="scanner-form-instructions">
                  Schedule instructions (optional)
                  <textarea
                    name="instructions"
                    rows={3}
                    maxLength={4000}
                    value={form.instructions}
                    onChange={handleFieldChange}
                  />
                </label>
              </div>

              {duplicateMedicine && (
                <div className="scanner-duplicate-alert" role="status">
                  <strong>
                    {duplicateMedicine.medicine_name} ({duplicateMedicine.dosage})
                    already exists in your medicines.
                  </strong>
                  <span>
                    Attach these confirmed package details to the existing
                    medicine, or explicitly save a separate record.
                  </span>
                  <div>
                    <button
                      className="button button-small"
                      type="button"
                      disabled={isSaving}
                      onClick={() =>
                        void saveConfirmedMedicine({
                          existing_medicine_id: duplicateMedicine.id,
                        })
                      }
                    >
                      Attach to existing medicine
                    </button>
                    <button
                      className="text-button"
                      type="button"
                      disabled={isSaving}
                      onClick={() =>
                        void saveConfirmedMedicine({ allow_duplicate: true })
                      }
                    >
                      Save separately
                    </button>
                  </div>
                </div>
              )}

              {!duplicateMedicine && (
                <div className="scanner-form-actions">
                  <button
                    className="button button-small"
                    type="button"
                    disabled={isSaving || Boolean(ocrProgress) || !form.medicine_name.trim()}
                    onClick={() => void navigateToMedicineInfo()}
                  >
                    Look up medicine information
                  </button>
                  <button
                    className="button button-small"
                    type="submit"
                    disabled={isSaving || Boolean(ocrProgress)}
                  >
                    {isSaving ? 'Saving…' : 'Save confirmed medicine'}
                  </button>
                  <span>Source: {sourceLabel(source)}</span>
                </div>
              )}
            </form>

            {savedMedicine && (
              <div className="scanner-saved-actions">
                <span>
                  <CheckCircle2 size={17} />
                  {savedMedicine.medicine_name} is now in My Medicines.
                </span>
                <button
                  className="button button-small"
                  type="button"
                  onClick={continueToSchedule}
                >
                  Set up medication schedule
                </button>
              </div>
            )}
          </Panel>
        )}

        <Panel
          title="Scanning history"
          subtitle="Previously confirmed medicine scans for your account."
          className="scanner-history-panel"
        >
          {historyError && <Notice variant="error">{historyError}</Notice>}
          {isHistoryLoading ? (
            <p className="scanner-empty-state">Loading your scan history…</p>
          ) : scanHistory.length === 0 ? (
            <div className="scanner-empty-state">
              <Package size={23} />
              <p>No confirmed medicine scans yet.</p>
            </div>
          ) : (
            <ul className="scanner-history-list">
              {scanHistory.map((scan) => (
                <li key={scan.id}>
                  <span className="scanner-history-icon">
                    <Package size={17} />
                  </span>
                  <div>
                    <strong>{scan.medicine_name_snapshot}</strong>
                    <span>
                      {scan.medicine_type_snapshot} · {scan.strength_snapshot}
                      {scan.brand_name ? ` · ${scan.brand_name}` : ''}
                    </span>
                    <small>
                      {scan.expiry_date ? `Expires ${scan.expiry_date} · ` : ''}
                      {scan.batch_number ? `Batch ${scan.batch_number} · ` : ''}
                      {scan.manufacturer ? `${scan.manufacturer} · ` : ''}
                      {sourceLabel(scan.scan_source)}
                    </small>
                  </div>
                  <time dateTime={scan.scanned_at}>
                    <Clock3 size={13} />
                    {formatScannedAt(scan.scanned_at)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </DashboardLayout>
  )
}

export default ScanMedicinePage
