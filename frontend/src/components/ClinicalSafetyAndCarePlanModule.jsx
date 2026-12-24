import React, { useState, useEffect } from 'react'
import api from '../services/api'
import { sound } from '../utils/sound'
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Download,
  HeartPulse,
  Sparkles,
  Siren,
  MapPin,
  Search,
  Edit3,
  Check,
  Clock,
  RefreshCw,
} from 'lucide-react'

const SAMPLE_CONSULTATION_NOTES = `Patient presented with elevated BP (146/92 mmHg) and post-meal glucose spikes.
1. Tab. Metformin 500 mg Twice daily After food Qty: 60
2. Tab. Lisinopril 10 mg Once daily Morning Before food Qty: 30
Lifestyle: Follow low-salt diet, check blood glucose twice weekly, walk 30 minutes daily and stay hydrated.
Follow up in 14 days for BP and HbA1c review.`

export default function ClinicalSafetyAndCarePlanModule({
  role = 'PATIENT',
  onRefresh,
  showToast,
  initialTab = 'care_plans',
}) {
  const [activeTab, setActiveTab] = useState(initialTab) // 'care_plans' | 'safety' | 'sos' | 'pdf_report'
  const isClinician = role === 'CAREGIVER' || role === 'ADMIN'

  // Care Plan states
  const [carePlans, setCarePlans] = useState([])
  const [careMetrics, setCareMetrics] = useState(null)
  const [notesInput, setNotesInput] = useState('')
  const [planTitle, setPlanTitle] = useState('Post-Consultation Care Plan')
  const [generatingPlan, setGeneratingPlan] = useState(false)
  const [editingPlanId, setEditingPlanId] = useState(null)
  const [editSummary, setEditSummary] = useState('')
  const [editFollowUp, setEditFollowUp] = useState('')

  // Safety engine states
  const [safetyReport, setSafetyReport] = useState(null)
  const [loadingSafety, setLoadingSafety] = useState(false)
  const [candidateDrug, setCandidateDrug] = useState('')
  const [checkingCandidate, setCheckingCandidate] = useState(false)

  // SOS states
  const [sosAlerts, setSosAlerts] = useState([])
  const [locationLabel, setLocationLabel] = useState('')
  const [sosNote, setSosNote] = useState('Urgent medication or health emergency — please contact me immediately.')
  const [triggeringSos, setTriggeringSos] = useState(false)

  // PDF states
  const [downloadingPdf, setDownloadingPdf] = useState(false)

  const loadCarePlans = async () => {
    try {
      const [plansRes, metricsRes] = await Promise.all([
        api.get('/care-plans'),
        api.get('/care-plans/metrics'),
      ])
      setCarePlans(Array.isArray(plansRes.data) ? plansRes.data : [])
      setCareMetrics(metricsRes.data || null)
    } catch (err) {
      console.error('Failed to load care plans:', err)
    }
  }

  const loadSafety = async (checkOpenFda = false) => {
    setLoadingSafety(true)
    try {
      const res = await api.get(`/safety/interactions?check_openfda=${checkOpenFda ? 'true' : 'false'}`)
      setSafetyReport(res.data)
    } catch (err) {
      console.error('Failed to load safety report:', err)
    } finally {
      setLoadingSafety(false)
    }
  }

  const loadSosHistory = async () => {
    try {
      const res = await api.get('/safety/sos')
      setSosAlerts(Array.isArray(res.data) ? res.data : [])
    } catch (err) {
      console.error('Failed to load SOS history:', err)
    }
  }

  useEffect(() => {
    loadCarePlans()
    loadSafety(false)
    loadSosHistory()
  }, [role])

  const handleGenerateCarePlan = async (e) => {
    e.preventDefault()
    if (!notesInput.trim() || notesInput.trim().length < 10) {
      showToast && showToast('Please enter at least 10 characters of consultation notes.')
      return
    }
    setGeneratingPlan(true)
    try {
      await api.post('/care-plans/generate', {
        title: planTitle.trim() || 'Post-Consultation Care Plan',
        consultation_notes: notesInput.trim(),
      })
      sound.playSuccessChime()
      setNotesInput('')
      showToast &&
        showToast(
          isClinician
            ? '✓ Draft care plan generated — review & click Approve to share with patient.'
            : '✓ Draft submitted for clinician review before sharing.'
        )
      loadCarePlans()
    } catch (err) {
      showToast && showToast(err.response?.data?.detail || 'Failed to generate care plan.')
    } finally {
      setGeneratingPlan(false)
    }
  }

  const handleSavePlanEdit = async (planId) => {
    try {
      await api.put(`/care-plans/${planId}`, {
        patient_summary: editSummary,
        follow_up_date: editFollowUp,
      })
      setEditingPlanId(null)
      sound.playSuccessChime()
      showToast && showToast('✓ Draft care plan updated.')
      loadCarePlans()
    } catch (err) {
      showToast && showToast(err.response?.data?.detail || 'Only caregivers/admins can edit drafts.')
    }
  }

  const handleApprovePlan = async (planId) => {
    try {
      await api.post(`/care-plans/${planId}/approve`)
      sound.playSuccessChime()
      showToast && showToast('✓ Care plan approved and shared with patient!')
      loadCarePlans()
    } catch (err) {
      showToast && showToast(err.response?.data?.detail || 'Failed to approve care plan.')
    }
  }

  const handleSyncToTracker = async (planId) => {
    try {
      const res = await api.post(`/care-plans/${planId}/sync-to-tracker`)
      sound.playSuccessChime()
      showToast && showToast(`✓ ${res.data.message || 'Care plan synced to tracker!'}`)
      loadCarePlans()
      onRefresh && onRefresh()
    } catch (err) {
      showToast && showToast(err.response?.data?.detail || 'Failed to sync care plan.')
    }
  }

  const handleCheckCandidate = async (e) => {
    e.preventDefault()
    if (!candidateDrug.trim()) return
    setCheckingCandidate(true)
    try {
      const res = await api.post('/safety/check-candidate', {
        candidate_drug: candidateDrug.trim(),
      })
      setSafetyReport(res.data)
      showToast && showToast(`Checked interactions if adding "${candidateDrug.trim()}".`)
    } catch (err) {
      showToast && showToast('Failed to check candidate drug interaction.')
    } finally {
      setCheckingCandidate(false)
    }
  }

  const handleTriggerSos = async () => {
    setTriggeringSos(true)
    const sendSos = async (lat = null, lng = null) => {
      try {
        const res = await api.post('/safety/sos', {
          latitude: lat,
          longitude: lng,
          location_label: locationLabel.trim() || 'Patient Registered Residence',
          note: sosNote.trim(),
        })
        sound.playReminderAlarm()
        showToast &&
          showToast(
            `🚨 EMERGENCY SOS DISPATCHED! Notified ${res.data.caregivers_notified_count} caregiver(s).`
          )
        loadSosHistory()
      } catch (err) {
        showToast && showToast(err.response?.data?.detail || 'Failed to dispatch SOS alert.')
      } finally {
        setTriggeringSos(false)
      }
    }

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => sendSos(pos.coords.latitude, pos.coords.longitude),
        () => sendSos(null, null),
        { timeout: 2500 }
      )
    } else {
      sendSos(null, null)
    }
  }

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true)
    try {
      const res = await api.get('/safety/report/pdf', { responseType: 'blob' })
      const blob = new Blob([res.data], { type: 'application/pdf' })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `PillSync_Clinical_Report_${new Date().toISOString().slice(0, 10)}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      sound.playSuccessChime()
      showToast && showToast('✓ Downloaded Physician Consultation Clinical PDF Report!')
    } catch (err) {
      showToast && showToast('Failed to generate clinical PDF report.')
    } finally {
      setDownloadingPdf(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-rose-700 via-indigo-900 to-[#0B1437] rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 relative z-10">
          <div>
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-white/10 text-rose-200 text-[11px] font-semibold mb-2 backdrop-blur-md border border-white/15">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-300" />
              <span>Milestone 5 • Clinical Safety, AI Care Plans, SOS &amp; Physician Reports</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Clinical Safety &amp; Care Plan Center
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 mt-1 max-w-2xl">
              Generate clinician-reviewed post-consultation care plans, detect Drug-Drug &amp; Food-Drug contraindications, trigger 1-touch Emergency SOS, and export consultation PDFs.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleTriggerSos}
              disabled={triggeringSos}
              className="flex items-center space-x-1.5 px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-lg shadow-rose-900/40"
            >
              <Siren className="w-4 h-4" />
              <span>{triggeringSos ? 'Sending SOS...' : '🚨 Emergency SOS'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="flex items-center space-x-1.5 px-4 py-2.5 rounded-2xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-extrabold shadow-lg"
            >
              <Download className="w-4 h-4 text-indigo-700" />
              <span>{downloadingPdf ? 'Generating PDF...' : 'Doctor PDF Report'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-slate-200/80 shadow-xs">
        {[
          { id: 'care_plans', label: 'AI Care Plans (Post-Consultation)', icon: Sparkles },
          { id: 'safety', label: 'Drug & Food Safety Engine', icon: ShieldAlert },
          { id: 'sos', label: 'Emergency SOS Alerts', icon: Siren },
          { id: 'pdf_report', label: 'Physician PDF Export', icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                active
                  ? 'bg-[#0B1437] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* TAB 1: AI POST-CONSULTATION CARE PLANS */}
      {activeTab === 'care_plans' && (
        <div className="space-y-6">
          {/* Workflow Metrics */}
          {careMetrics && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="text-[11px] text-slate-400 font-semibold">Approved Plans</div>
                <div className="text-2xl font-extrabold text-emerald-600">{careMetrics.approved_count}</div>
                <div className="text-[10px] text-slate-400">Approval Rate: {careMetrics.approval_rate_pct}%</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="text-[11px] text-slate-400 font-semibold">Pending Review</div>
                <div className="text-2xl font-extrabold text-amber-600">{careMetrics.draft_count}</div>
                <div className="text-[10px] text-slate-400">Hidden until clinician sign-off</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="text-[11px] text-slate-400 font-semibold">Avg Clinician Edits</div>
                <div className="text-2xl font-extrabold text-blue-600">{careMetrics.avg_edits_per_plan}</div>
                <div className="text-[10px] text-slate-400">Revisions before sharing</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="text-[11px] text-slate-400 font-semibold">Clinician Time Saved</div>
                <div className="text-2xl font-extrabold text-purple-600">{careMetrics.total_estimated_minutes_saved}m</div>
                <div className="text-[10px] text-slate-400">Post-visit documentation</div>
              </div>
            </div>
          )}

          {/* Consultation Notes -> Care Plan Generator */}
          <form
            onSubmit={handleGenerateCarePlan}
            className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center space-x-2">
                  <Sparkles className="w-4 h-4 text-purple-600" />
                  <span>Post-Consultation Care Plan Generator</span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  Converts consultation notes into patient-friendly schedules, follow-up dates, &amp; lifestyle tips (requires clinician approval before patient sharing)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNotesInput(SAMPLE_CONSULTATION_NOTES)}
                className="px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-[11px] font-bold"
              >
                Load Sample Consultation Notes
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Care Plan Title</label>
                <input
                  type="text"
                  value={planTitle}
                  onChange={(e) => setPlanTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Doctor Consultation Notes *</label>
                <textarea
                  rows="3"
                  required
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Paste consultation summary, prescribed drugs, follow-up timing, and diet/exercise instructions..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={generatingPlan}
                className="px-5 py-2.5 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md shadow-purple-500/20"
              >
                {generatingPlan ? 'Generating Care Plan...' : 'Generate Draft Care Plan'}
              </button>
            </div>
          </form>

          {/* Care Plans List */}
          <div className="space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900">
              {isClinician ? `All Care Plans (${carePlans.length})` : `Clinician-Approved Care Plans (${carePlans.length})`}
            </h3>

            {carePlans.length === 0 ? (
              <div className="bg-white rounded-3xl p-8 text-center border border-slate-200/80 text-xs text-slate-400">
                {isClinician
                  ? 'No care plans created yet. Generate one from consultation notes above.'
                  : 'No clinician-approved care plans shared yet. Draft plans remain hidden until reviewed and approved by a Caregiver or Admin.'}
              </div>
            ) : (
              carePlans.map((cp) => {
                const isApproved = cp.status === 'APPROVED_SHARED'
                const isEditingThis = editingPlanId === cp.id
                return (
                  <div
                    key={cp.id}
                    className={`bg-white rounded-3xl p-6 border shadow-xs space-y-4 ${
                      isApproved ? 'border-emerald-200' : 'border-amber-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <div className="flex items-center space-x-2">
                          <h4 className="text-sm font-extrabold text-slate-900">{cp.title}</h4>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isApproved
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {isApproved ? '✓ Approved & Shared' : 'Draft — Pending Clinician Review'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Follow-Up Date: <strong className="text-slate-700">{cp.follow_up_date || 'Not set'}</strong>
                          {cp.approved_by_email && ` • Signed off by ${cp.approved_by_email}`}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {isClinician && !isApproved && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPlanId(cp.id)
                                setEditSummary(cp.patient_summary)
                                setEditFollowUp(cp.follow_up_date || '')
                              }}
                              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center space-x-1"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit Draft</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApprovePlan(cp.id)}
                              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center space-x-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve &amp; Share with Patient</span>
                            </button>
                          </>
                        )}
                        {isApproved && cp.medications?.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleSyncToTracker(cp.id)}
                            disabled={cp.imported_to_tracker}
                            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-emerald-50 disabled:text-emerald-700 text-white text-xs font-bold"
                          >
                            {cp.imported_to_tracker ? '✓ Synced to Tracker' : 'Sync Meds to Tracker'}
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditingThis ? (
                      <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Patient Instructions Summary</label>
                          <textarea
                            rows="3"
                            value={editSummary}
                            onChange={(e) => setEditSummary(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <input
                            type="date"
                            value={editFollowUp}
                            onChange={(e) => setEditFollowUp(e.target.value)}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white"
                          />
                          <div className="space-x-2">
                            <button
                              type="button"
                              onClick={() => setEditingPlanId(null)}
                              className="px-3 py-1.5 rounded-xl bg-slate-200 text-slate-700 font-bold"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSavePlanEdit(cp.id)}
                              className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-bold"
                            >
                              Save Draft Edits
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                        {cp.patient_summary}
                      </p>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 rounded-2xl bg-blue-50/50 border border-blue-100 space-y-1">
                        <div className="font-bold text-blue-900">Medications ({cp.medications?.length || 0})</div>
                        {(cp.medications || []).map((m, idx) => (
                          <div key={idx} className="text-[11px] text-slate-700">
                            • <strong>{m.name}</strong> ({m.dosage}) — {m.frequency}
                          </div>
                        ))}
                      </div>

                      <div className="p-3 rounded-2xl bg-emerald-50/50 border border-emerald-100 space-y-1">
                        <div className="font-bold text-emerald-900">Lifestyle Recommendations</div>
                        {(cp.lifestyle_recommendations || []).map((tip, idx) => (
                          <div key={idx} className="text-[11px] text-slate-700">• {tip}</div>
                        ))}
                      </div>

                      <div className="p-3 rounded-2xl bg-rose-50/50 border border-rose-100 space-y-1">
                        <div className="font-bold text-rose-900">When to Seek Urgent Care</div>
                        {(cp.red_flag_symptoms || []).map((rf, idx) => (
                          <div key={idx} className="text-[11px] text-slate-700">• {rf}</div>
                        ))}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DRUG & FOOD SAFETY ENGINE */}
      {activeTab === 'safety' && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Polypharmacy Drug &amp; Food Interaction Scanner</h3>
                <p className="text-[11px] text-slate-400">
                  Checks your active regimen against contraindication pairs &amp; dietary triggers (plus optional openFDA lookup)
                </p>
              </div>
              <div className="flex items-center space-x-2">
                {safetyReport && (
                  <span className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                    safetyReport.polypharmacy_risk === 'HIGH'
                      ? 'bg-rose-100 text-rose-800 border-rose-200'
                      : safetyReport.polypharmacy_risk === 'MODERATE'
                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                  }`}>
                    Risk Level: {safetyReport.polypharmacy_risk}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => loadSafety(true)}
                  disabled={loadingSafety}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center space-x-1"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingSafety ? 'animate-spin' : ''}`} />
                  <span>Check with openFDA</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleCheckCandidate} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={candidateDrug}
                  onChange={(e) => setCandidateDrug(e.target.value)}
                  placeholder="Test adding a new drug (e.g. Ibuprofen, Warfarin, Clarithromycin, Calcium)..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={checkingCandidate}
                className="px-4 py-2 rounded-xl bg-[#0B1437] hover:bg-slate-800 text-white text-xs font-bold shrink-0"
              >
                {checkingCandidate ? 'Checking...' : 'Check Candidate Drug'}
              </button>
            </form>

            {safetyReport && (
              <div className="space-y-4">
                <div className="text-[11px] text-slate-500">
                  Checked Medicines: <strong className="text-slate-800">{safetyReport.checked_medicines.join(', ') || 'None active'}</strong>
                  {' • '}Source Status: <span className="font-mono">{safetyReport.openfda_status}</span>
                </div>

                {safetyReport.total_interactions === 0 ? (
                  <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>No Drug-Drug or Food-Drug interactions flagged across checked medications.</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[...safetyReport.drug_drug_interactions, ...safetyReport.food_drug_interactions].map((item, idx) => (
                      <div
                        key={idx}
                        className={`p-4 rounded-2xl border space-y-2 ${
                          item.severity === 'HIGH'
                            ? 'bg-rose-50/70 border-rose-200'
                            : item.severity === 'MODERATE'
                            ? 'bg-amber-50/70 border-amber-200'
                            : 'bg-blue-50/60 border-blue-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-900">
                            {item.primary_drug} + {item.interacting_with}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.severity === 'HIGH'
                              ? 'bg-rose-600 text-white'
                              : item.severity === 'MODERATE'
                              ? 'bg-amber-500 text-white'
                              : 'bg-blue-600 text-white'
                          }`}>
                            {item.interaction_type === 'DRUG_DRUG' ? 'Drug-Drug' : 'Food-Drug'} • {item.severity}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-700">{item.clinical_effect}</p>
                        <p className="text-[11px] font-semibold text-slate-900 bg-white/80 p-2 rounded-xl border border-slate-200/70">
                          Advice: {item.recommendation}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: EMERGENCY SOS & CAREGIVER ALERT SYSTEM */}
      {activeTab === 'sos' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-3xl p-6 border-2 border-rose-200 shadow-xs space-y-4">
            <h3 className="text-sm font-extrabold text-rose-800 flex items-center space-x-2">
              <Siren className="w-4 h-4 text-rose-600" />
              <span>1-Touch Emergency SOS Dispatch</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Immediately shares your current location (browser GPS when allowed) and emergency contact info with all assigned caregivers, bypassing quiet hours.
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  <MapPin className="w-3 h-3 inline mr-1" />Location / Address Label
                </label>
                <input
                  type="text"
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                  placeholder="e.g. Home — Bedroom, 2nd Floor"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Emergency Note</label>
                <textarea
                  rows="2"
                  value={sosNote}
                  onChange={(e) => setSosNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <button
                type="button"
                onClick={handleTriggerSos}
                disabled={triggeringSos}
                className="w-full py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-lg shadow-rose-500/25"
              >
                {triggeringSos ? 'Dispatching SOS Alert...' : '🚨 SEND EMERGENCY SOS NOW'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900">Emergency SOS Alert Log ({sosAlerts.length})</h3>
            {sosAlerts.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No Emergency SOS alerts triggered.</p>
            ) : (
              <div className="space-y-2.5">
                {sosAlerts.map((al) => (
                  <div key={al.id} className="p-3.5 rounded-2xl bg-rose-50/60 border border-rose-200 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-rose-900">
                        {al.patient_name || `Patient #${al.patient_user_id}`} — {al.status}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {al.created_at ? new Date(al.created_at).toLocaleString() : '-'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-700">{al.note}</div>
                    <div className="text-[10px] text-slate-500">
                      Location: {al.location_label || 'N/A'}
                      {al.latitude != null && al.longitude != null && ` (${al.latitude.toFixed(4)}, ${al.longitude.toFixed(4)})`}
                      {' • '}Caregivers Notified: <strong>{al.caregivers_notified_count}</strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: PHYSICIAN PDF REPORT */}
      {activeTab === 'pdf_report' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center space-x-2">
              <FileText className="w-5 h-5 text-indigo-600" />
              <span>Physician Consultation Clinical Summary Report (.pdf)</span>
            </h3>
            <p className="text-xs text-slate-500 max-w-2xl">
              Generates a formatted PDF summary containing patient demographics, blood group, chronic conditions, 30-day medication adherence rate, active prescriptions &amp; stock levels, Drug-Drug/Food-Drug interaction flags, and clinician-approved post-consultation care plans for doctor appointments.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs shadow-md shrink-0 flex items-center space-x-2"
          >
            <Download className="w-4 h-4" />
            <span>{downloadingPdf ? 'Generating PDF...' : 'Download Clinical PDF'}</span>
          </button>
        </div>
      )}
    </div>
  )
}
