import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { createMyMedicine, getMedicineInfo } from '../api/client.js'
import './MedicineDetailsPage.css'

const EMPTY = 'Not available'

function missing(value) {
  return value === null || value === undefined || value === ''
}

function localDateString() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export default function MedicineDetailsPage() {
  const { token } = useAuth()
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const name = params.get('name') || ''
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')
  const [addMessage, setAddMessage] = useState('')

  useEffect(() => {
    if (!name || !token) return
    let cancelled = false
    setLoading(true)
    setError('')
    getMedicineInfo(token, name)
      .then((result) => { if (!cancelled) setData(result) })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Failed to load medicine information.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [name, token])

  const info = data?.info
  const completeness = data?.info?.data_completeness

  async function handleAddToMyMedications() {
    setAddError('')
    setAddMessage('')

    if (!info) {
      setAddError('No medicine information available to add.')
      setAdding(false)
      return
    }

    const extracted = location.state?.extracted || {}
    const medicineType = extracted.dosage_form || info.dosage_form || ''
    const dosage = extracted.dosage || info.strength || ''
    const totalQuantity = String(extracted.total_quantity || '').match(/^\s*([0-9]+(?:\.[0-9]+)?)/)?.[1] || ''
    const frequency = extracted.frequency || ''
    if (!medicineType || !dosage || !totalQuantity || !extracted.quantity_unit || !frequency) {
      setAddError('The scan or reference does not provide all required medication details. Review the package in Scan Medicine and enter any missing quantity or prescription frequency there; no values have been guessed.')
      return
    }

    const rawInstructions = String(extracted.usage_instructions || '').trim()
    const medicine = {
      medicine_name: (extracted.medicine_name || info.medicine_name || name).slice(0, 150),
      medicine_type: medicineType.slice(0, 50),
      dosage: dosage.slice(0, 100),
      total_quantity: totalQuantity,
      quantity_unit: extracted.quantity_unit,
      frequency: String(frequency),
      health_condition: null,
      start_date: localDateString(),
      end_date: null,
      instructions: rawInstructions ? rawInstructions.slice(0, 4000) : null,
      is_active: true,
    }

    setAdding(true)
    try {
      const result = await createMyMedicine(token, medicine)
      sessionStorage.setItem('pillsync:schedule-medicine-id', String(result.id))
      setAddMessage(`${result.medicine_name} added to My Medicines.`)
      setAdding(false)
      navigate('/patient#schedule')
    } catch (requestError) {
      setAddError(requestError.message || 'Unable to add medicine to My Medications.')
      setAdding(false)
    }
  }

  if (loading) {
    return (
      <main className="page medicine-details-page">
        <button type="button" onClick={() => navigate(-1)} className="back-button">Back</button>
        <div className="loading-banner">Loading medicine information…</div>
      </main>
    )
  }

  if (error) {
    return (
      <main className="page medicine-details-page">
        <button type="button" onClick={() => navigate(-1)} className="back-button">Back</button>
        <div className="error-banner">{error}</div>
      </main>
    )
  }

  if (!info) {
    return (
      <main className="page medicine-details-page">
        <button type="button" onClick={() => navigate(-1)} className="back-button">Back</button>
        <h1 className="page-title">Medicine Details</h1>
        <p className="page-subtitle">No medicine name was provided. Search for a medicine from the scanner or dashboard.</p>
      </main>
    )
  }

  const populateRate = completeness
    ? Math.round((completeness.populated_count / completeness.total_count) * 100)
    : 0

  return (
    <main className="page medicine-details-page">
      <div className="page-header">
        <button type="button" onClick={() => navigate(-1)} className="back-button">Back</button>
        <div>
          <h1 className="page-title">Medicine Details</h1>
          <p className="page-subtitle">Reference information from OpenFDA. It may not match the exact product you scanned.</p>
        </div>
      </div>

      {addError && <div className="error-banner">{addError}</div>}
      {addMessage && <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', padding: '12px 16px', borderRadius: '6px', marginBottom: '20px', fontSize: '14px' }}>{addMessage}</div>}

      <article className="medicine-card">
        {location.state?.extracted && (
          <section className="section scanner-extracted-result" aria-labelledby="extracted-result-title">
            <h3 className="section-title" id="extracted-result-title">From your scanned package</h3>
            <p className="disclaimer-box">
              These values were read from the image and are not verified medical
              information. Check them against the physical package.
            </p>
            <div className="detail-grid">
              {[
                ['Medicine name', 'medicine_name'],
                ['Brand', 'brand_name'],
                ['Active ingredient / composition', 'generic_name'],
                ['Medical uses / indications from package', 'indications'],
                ['Strength', 'dosage'],
                ['Dosage form', 'dosage_form'],
                ['Manufacturer', 'manufacturer'],
                ['Expiry date', 'expiry_date'],
                ['Batch number', 'batch_number'],
                ['Printed instructions', 'usage_instructions'],
              ].map(([label, key]) => (
                <div className="detail-item" key={key}>
                  <span className="detail-label">{label}</span>
                  <span className={`detail-value ${missing(location.state.extracted[key]) ? 'missing' : ''}`}>
                    {location.state.extracted[key] || EMPTY}
                  </span>
                  {(location.state.confidence?.[key] || (key === 'dosage' ? location.state.confidence?.strength : 0)) > 0 && (
                    <small className="scanner-confidence">
                      OCR parser estimate: {Math.round((location.state.confidence[key] || location.state.confidence.strength) * 100)}%. This is not a verified probability.
                    </small>
                  )}
                </div>
              ))}
            </div>
            {location.state.imageQuality?.warnings?.length > 0 && (
              <p className="disclaimer-box" role="status">
                Image quality warning: {location.state.imageQuality.warnings.join(' ')}
              </p>
            )}
            {location.state.rawText && (
              <details className="scanner-recognized-text">
                <summary>Review recognized text</summary>
                <pre>{location.state.rawText}</pre>
              </details>
            )}
          </section>
        )}
        <section className="section" aria-labelledby="reference-result-title">
          <h3 className="section-title" id="reference-result-title">Database reference information</h3>
          <p className="disclaimer-box">
            This lookup is supplied by OpenFDA and can be incomplete or describe
            a different product. It is not confirmation of the scanned package
            or a recommendation for use.
          </p>
        <h2 className="medicine-name">{info.medicine_name || name}</h2>
        <p className="medicine-brand">
          {(info.brand_name || info.generic_name) ? (
            <>
              {info.brand_name && (
                <>
                  <span style={{ fontWeight: 600, color: '#0f172a' }}>Brand:</span> {info.brand_name}
                </>
              )}
              {info.brand_name && info.generic_name && <> &nbsp;·&nbsp; </>}
              {info.generic_name && (
                <>
                  <span style={{ fontWeight: 600, color: '#0f172a' }}>Generic:</span> {info.generic_name}
                </>
              )}
            </>
          ) : (
            <span style={{ color: '#94a3b8' }}>Brand and generic name not available.</span>
          )}
        </p>

        <div className="detail-grid">
          <div className="detail-item">
            <span className="detail-label">Active Ingredients</span>
            <span className={`detail-value ${missing(info.active_ingredients) ? 'missing' : ''}`}>
              {info.active_ingredients || EMPTY}
            </span>
          </div>
          <div className="detail-item">
            <span className="detail-label">Strength</span>
            <span className={`detail-value ${missing(info.strength) ? 'missing' : ''}`}>
              {info.strength || EMPTY}
            </span>
          </div>
          <div className="detail-item">
            <span className="detail-label">Dosage Form</span>
            <span className={`detail-value ${missing(info.dosage_form) ? 'missing' : ''}`}>
              {info.dosage_form || EMPTY}
            </span>
          </div>
          <div className="detail-item">
            <span className="detail-label">Manufacturer</span>
            <span className={`detail-value ${missing(info.manufacturer) ? 'missing' : ''}`}>
              {info.manufacturer || EMPTY}
            </span>
          </div>
        </div>

        <section className="section">
          <h3 className="section-title">Medical Uses</h3>
          <div className={`section-content ${missing(info.indications) ? 'missing' : ''}`}>
            {info.indications || EMPTY}
          </div>
        </section>

        <section className="section">
          <h3 className="section-title">How It Works</h3>
          <div className={`section-content ${missing(info.how_it_works) ? 'missing' : ''}`}>
            {info.how_it_works || EMPTY}
          </div>
        </section>

        <section className="section">
          <h3 className="section-title">Common Side Effects</h3>
          <div className={`section-content ${missing(info.side_effects_common) ? 'missing' : ''}`}>
            {info.side_effects_common || EMPTY}
          </div>
        </section>

        <section className="section">
          <h3 className="section-title">Serious Side Effects & Warnings</h3>
          <div className={`section-content ${missing(info.serious_side_effects) ? 'missing' : ''}`}>
            {info.serious_side_effects || EMPTY}
          </div>
        </section>

        <section className="section">
          <h3 className="section-title">Precautions & Contraindications</h3>
          <div className="detail-grid">
            <div className="detail-item" style={{ gridColumn: 'span 2' }}>
              <span className="detail-label">Precautions</span>
              <span className={`detail-value ${missing(info.precautions) ? 'missing' : ''}`}>
                {info.precautions || EMPTY}
              </span>
            </div>
            <div className="detail-item" style={{ gridColumn: 'span 2' }}>
              <span className="detail-label">Contraindications</span>
              <span className={`detail-value ${missing(info.contraindications) ? 'missing' : ''}`}>
                {info.contraindications || EMPTY}
              </span>
            </div>
          </div>
        </section>

        <section className="section">
          <h3 className="section-title">Drug Interactions</h3>
          <div className={`section-content ${missing(info.drug_interactions) ? 'missing' : ''}`}>
            {info.drug_interactions || EMPTY}
          </div>
        </section>

        <section className="section">
          <h3 className="section-title">Storage Instructions</h3>
          <div className={`section-content ${missing(info.storage_instructions) ? 'missing' : ''}`}>
            {info.storage_instructions || EMPTY}
          </div>
        </section>

        {completeness && (
          <div className="source-attribution">
            <div className="data-completeness">
              <div className="completeness-bar">
                <div className="completeness-fill" style={{ width: `${populateRate}%` }} />
              </div>
              <span className="completeness-text">{completeness.populated_count} of {completeness.total_count} fields available</span>
            </div>
            {completeness.missing_fields.length > 0 && (
              <p className="missing-fields">
                Not available: {completeness.missing_fields.join(', ')}
              </p>
            )}
            <p className="source-label">Information source</p>
            <p className="source-value">{info.source}</p>
            <p className="retrieved-date">Retrieved: {new Date(info.retrieved_at).toLocaleString()} &nbsp;·&nbsp; <a href={info.source_url} target="_blank" rel="noopener noreferrer">View source</a></p>
          </div>
        )}

        <div className="disclaimer-box">
          <p className="disclaimer-title">Important</p>
          <p>{info.disclaimer}</p>
        </div>
        </section>
      </article>

      <div className="action-bar">
        <button
          className="add-medicine-button"
          type="button"
          disabled={adding || !info}
          onClick={handleAddToMyMedications}
        >
          {adding ? 'Adding…' : 'Add to My Medications'}
        </button>
        <button
          className="view-medicines-button"
          type="button"
          onClick={() => navigate('/patient#medications')}
        >
          View My Medicines
        </button>
      </div>
    </main>
  )
}
