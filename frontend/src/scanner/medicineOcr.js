export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024

const SUPPORTED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

function clean(value) {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').replace(/^[\s:;,.-]+|[\s:;,.-]+$/g, '').trim()
}

function capture(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match?.[1]) {
      const value = clean(match[1])
      if (value) return value
    }
  }
  return ''
}

function parseDateWithPrecision(text, labelPattern) {
  const match = text.match(
    new RegExp(`\\b(?:${labelPattern})\\s*[:.]?\\s*([^\\n,;]+)`, 'i'),
  )
  if (!match) return { date: '', exactDay: false }

  const value = match[1].trim()
  let day = null
  let month = null
  let year = null
  let exactDay = true

  const isoFull = value.match(/^\s*(\d{4})[./-](0?[1-9]|1[0-2])[./-]([0-3]?\d)\s*$/)
  if (isoFull) {
    year = Number(isoFull[1])
    month = Number(isoFull[2])
    day = Number(isoFull[3])
  } else {
    const isoMonth = value.match(/^\s*(\d{4})[./-](0?[1-9]|1[0-2])\s*$/)
    if (isoMonth) {
      year = Number(isoMonth[1])
      month = Number(isoMonth[2])
      day = 31
      exactDay = false
    } else {
      const numeric = value.match(/\b([0-3]?\d)[./-]([0-3]?\d)[./-](\d{2}|\d{4})\b/)
      if (numeric) {
        const first = Number(numeric[1])
        const second = Number(numeric[2])
        year = Number(numeric[3])
        if (first > 12 && second <= 12) {
          day = first
          month = second
        } else if (first <= 12 && second <= 31) {
          month = first
          day = second
        } else {
          return { date: '', exactDay: false }
        }
      } else {
        const monthYear = value.match(/\b(0?[1-9]|1[0-2])[./-](\d{2}|\d{4})\b/)
        if (monthYear) {
          month = Number(monthYear[1])
          year = Number(monthYear[2])
          day = 31
          exactDay = false
        } else {
          const names = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec'
          const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
          const dayFirst = value.match(
            new RegExp(`\\b(0?[1-9]|[12]\\d|3[01])\\s+(${names})[a-z]*[\\s,./-]+(\\d{2}|\\d{4})\\b`, 'i'),
          )
          if (dayFirst) {
            day = Number(dayFirst[1])
            month = months.indexOf(dayFirst[2].toLowerCase().slice(0, 3)) + 1
            year = Number(dayFirst[3])
          } else {
            const named = value.match(new RegExp(`\\b(${names})[a-z]*[\\s./-]*(\\d{2}|\\d{4})\\b`, 'i'))
            if (named) {
              month = months.indexOf(named[1].toLowerCase().slice(0, 3)) + 1
              year = Number(named[2])
              day = 31
              exactDay = false
            }
          }
        }
      }
    }
  }
  if (!month || !year) return { date: '', exactDay: false }
  year = year < 100 ? 2000 + year : year
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  day = Math.min(day || lastDay, lastDay)
  return {
    date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    exactDay,
  }
}

function parseDate(text, labelPattern) {
  return parseDateWithPrecision(text, labelPattern).date
}

const STRENGTH_PATTERN =
  /\b(\d+(?:[.,]\d+)?)\s*(mcg|µg|μg|mg|g|ml|iu|units?|%)\b/i

const MEDICINE_LABEL_PATTERN =
  /^\s*(?:medicine|product|drug)(?:\s+name)?(?:\s*#?\s*\d+)?\s*[:#-]?\s*(.+)$/i

const METADATA_LINE_PATTERN =
  /^\s*(?:brand|generic|active|contains|each\b|composition|manufacturer|manufactured|marketed|batch|lot\b|mfg\b|dom\b|exp\b|expiry|use\s+before|best\s+before|storage|store\b|pack\s*size|quantity|total\s+content|strength|directions?|dosage|take\b|indication|condition|warning|caution|ingredients?)\b/i

const COMPANY_PATTERN =
  /\b(?:pharma(?:ceuticals?)?|laborator(?:y|ies)|healthcare|industr(?:y|ies)|pvt\.?|limited|ltd\.?|inc\.?|corporation|manufacturer|manufactured|marketed)\b/i

const PATIENT_HEADER_PATTERN =
  /^\s*(?:patient|name|address|age|sex|dob|date of birth|mrn|hospital|clinic|prescription|ref[.:]?)\b[^A-Za-z]{0,3}/i

const RX_PREFIX_PATTERN = /^\s*rx\s*[:#-]?\s*/i

const FORM_PREFIX_PATTERN =
  /^\s*(?:tab(?:let)?s?|cap(?:sule)?s?|syr(?:up)?|inj(?:ection)?|susp(?:ension)?)\.?\s+/i

const NUMBER_WORDS = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  half: '0.5',
}

const PHYSICIAN_PATTERN =
  /^\s*(?:dr\.?\s|physician|license|reg(?:istration)?\s*(?:no|number)?|council|signature|signed\s+by|prescribing\s+doctor|qualification)\b/i

const RULED_LINE_PATTERN = /^[\s\-=_•●★★*]{5,}$/

const HOSPITAL_HEADER_PATTERN =
  /^\s*(?:hospital|clinic|medical\s+center|health\s+care|pharmacy)\b/i

function isNonMedicineLine(line) {
  if (!line || !line.trim()) return true
  if (PATIENT_HEADER_PATTERN.test(line)) return true
  if (RX_PREFIX_PATTERN.test(line)) {
    const remainder = line.replace(RX_PREFIX_PATTERN, '').trim()
    if (!remainder || /^(?:#?\d+|date\b|no\.?\b)/i.test(remainder)) return true
  }
  if (PHYSICIAN_PATTERN.test(line)) return true
  if (RULED_LINE_PATTERN.test(line.trim())) return true
  if (HOSPITAL_HEADER_PATTERN.test(line)) return true
  return false
}

function isProductLine(line) {
  const formOnly = [
    'tablet',
    'capsule',
    'syrup',
    'liquid',
    'injection',
    'drops',
    'cream',
    'ointment',
    'inhaler',
    'patch',
  ].some((form) => new RegExp(`^${form}s?$`, 'i').test(line.trim()))
  return Boolean(
    line &&
      line.length <= 100 &&
      !METADATA_LINE_PATTERN.test(line) &&
      !COMPANY_PATTERN.test(line) &&
      !formOnly &&
      /[A-Za-z]{2,}/.test(line),
  )
}

function candidateName(line) {
  const labeled = line.match(MEDICINE_LABEL_PATTERN)
  if (labeled) return clean(labeled[1])

  const unnumbered = line
    .replace(/^\s*\d+\s*[.)-]\s*/, '')
    .replace(RX_PREFIX_PATTERN, '')
    .replace(FORM_PREFIX_PATTERN, '')
  const strengthIndex = unnumbered.search(STRENGTH_PATTERN)
  if (strengthIndex >= 0) {
    const name = clean(unnumbered.slice(0, strengthIndex).replace(/[-*:]+$/, ''))
    if (isProductLine(name)) return name
    return ''
  }
  return isProductLine(unnumbered) ? clean(unnumbered) : ''
}

function medicineSections(text) {
  const lines = text.split(/\r?\n/)

  function isGenuineMedicineAnchor(line) {
    const name = candidateName(line)
    if (!name) return false
    const stripped = line.trim()
    const numbered = /^\s*\d+\s*[.)-]\s/.test(stripped)
    const labelled = MEDICINE_LABEL_PATTERN.test(stripped)
    const hasStrength = STRENGTH_PATTERN.test(stripped)
    return numbered || labelled || (hasStrength && isProductLine(stripped))
  }

  const anchors = []
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    if (isNonMedicineLine(line)) continue
    const name = candidateName(line)
    if (name && isGenuineMedicineAnchor(line)) {
      anchors.push({ index, name })
    }
  }

  if (anchors.length < 2) {
    const name = anchors[0]?.name || lines.map(candidateName).find(Boolean) || ''
    return [{ text, name }]
  }

  return anchors.map(({ index, name }, anchorIndex) => {
    const end = anchors[anchorIndex + 1]?.index ?? lines.length
    return { text: lines.slice(index, end).join('\n'), name }
  })
}

function normalizedStrengths(text) {
  const strengthPattern = /\b(\d+(?:[.,]\d+)?)\s*(mcg|µg|μg|mg|g|ml|iu|units?|%)\b/gi
  const unique = new Map()
  for (const match of text.matchAll(strengthPattern)) {
    const amount = match[1].replace(',', '.')
    const unit = match[2].toLowerCase().replace('µg', 'mcg').replace('μg', 'mcg')
    unique.set(`${amount} ${unit}`, `${amount} ${unit}`)
  }
  return [...unique.values()]
}

function extractMedicineType(text, candidateLine = '') {
  const forms = [
    ['injection', /\b(?:injections?|injectable|vials?|ampoules?|inj\.?)\b/i],
    ['capsule', /\b(?:capsules?|softgels?)\b/i],
    ['tablet', /\b(?:tablets?|tab(?:let)?s?|caplets?)\b/i],
    ['syrup', /\bsyrups?\b/i],
    ['liquid', /\b(?:liquids?|suspensions?|solutions?|elixirs?)\b/i],
    ['drops', /\bdrops?\b/i],
    ['cream', /\bcreams?\b/i],
    ['ointment', /\bointments?\b/i],
    ['inhaler', /\binhalers?\b/i],
    ['patch', /\bpatch(?:es)?\b/i],
  ]
  const labeledForm = capture(text, [/^\s*(?:dosage\s+)?form\s*[:#-]\s*(.+)$/im])
  if (labeledForm) {
    const explicitMatch = forms.find(([, pattern]) => pattern.test(labeledForm))
    if (explicitMatch) return { medicineType: explicitMatch[0], explicit: true }
  }
  const candidateMatch = forms.find(([, pattern]) => pattern.test(candidateLine))
  if (candidateMatch) return { medicineType: candidateMatch[0], explicit: true }
  const matches = forms.filter(([, pattern]) => pattern.test(text))
  return {
    medicineType: matches.length === 1 ? matches[0][0] : '',
    explicit: false,
  }
}

function extractMedicineFieldsFromText(text, nameHint = '') {
  const labeledMedicineName = capture(text, [
    MEDICINE_LABEL_PATTERN,
    /^\s*trade\s*(?:name)?\s*[:#-]\s*(.+)$/im,
  ])
  const brandName = capture(text, [
    /^\s*brand(?:\s+name)?\s*[:#-]?\s*(.+)$/im,
  ])
  let genericName = capture(text, [
    /^\s*(?:generic(?:\s+name)?|active\s*(?:ingredient|ingredients)?|composition)\s*[:#-]?\s*(.+)$/im,
    /^\s*(?:each\s+(?:tablet|capsule)\s+)?contains\s*[:#-]?\s*(.+)$/im,
  ])
  if (genericName && /^\d+\s*(?:tablets?|capsules?|sachets?|units?)\b/i.test(genericName)) {
    genericName = ''
  }
  const manufacturer = capture(text, [
    /^\s*(?:manufacturer|manufactured\s+by)\s*[:#-]?\s*(.+)$/im,
  ])
  const medicineName =
    labeledMedicineName || nameHint || brandName || genericName || ''
  const candidateLine = text
    .split(/\r?\n/)
    .find((line) => nameHint && line.toLowerCase().includes(nameHint.toLowerCase())) || ''
  const strengths = normalizedStrengths(candidateLine)
  const allStrengths = strengths.length ? strengths : normalizedStrengths(text)
  const labeledStrength = capture(text, [/^\s*strength\s*[:#-]\s*(.+)$/im])
  const dosage = labeledStrength || (
    allStrengths.length === 1 || strengths.length > 1
      ? allStrengths.join(' / ')
      : ''
  )
  const { medicineType, explicit: formExplicit } = extractMedicineType(text, candidateLine)

  const quantityMatch = text.match(
    /\b(?:total\s*(?:quantity|content)|(?:net\s*)?quantity|pack\s*size)\s*[:#-]?\s*(\d+(?:[.,]\d+)?)\s*(tablets?|capsules?|ml|mg|g|sachets?|ampoules?|vials?|patch(?:es)?|units?)?\b/i,
  ) || text.match(
    /^\s*pack\s+of\s+(\d+(?:[.,]\d+)?)\s*(tablets?|capsules?|sachets?|ampoules?|vials?|patch(?:es)?|units?)?\b/im,
  ) || text.match(
    /^\s*(\d+(?:[.,]\d+)?)\s*(tablets?|capsules?|sachets?|ampoules?|vials?|patch(?:es)?)\s*$/im,
  )
  const packageVolumeMatch = text.match(
    /\b(\d+(?:[.,]\d+)?)\s*(ml|mg|g)\s+(?:syrup|liquid|suspension|solution|tablets?|capsules?|injection)\b/i,
  )
  const manufacturingDate = parseDate(
    text,
    'mfg(?:\\.|\\s*date)?|manufacturing(?:\\s*date)?|dom',
  )
  const storageMatch = text.match(/\b(?:storage|store)\b[^\n.]*(?:\.[^\n]*)?/i)
  const usageMatch = text.match(
    /\b(?:directions?|dosage(?:\s*instructions)?|how\s*to\s*use|usage|instructions?\s*for\s*use)\s*[:#-]?\s*([^\n]{5,300})/i,
  )
  const indications = capture(text, [
    /^\s*(?:medical\s+)?(?:uses|indications?)(?:\s+and\s+usage)?\s*[:#-]\s*(.+)$/im,
  ])
  const doseMatch = text.match(
    /\b(?:take|dose|dosage)\s*[:#-]?\s*(\d+(?:[./]\d+)?\s*(?:tablets?|tabs?|capsules?|caps?|ml|drops?|puffs?))/i,
  )

  const frequencies = [
    [/\b(?:three\s+times?|thrice)\s+(?:daily|a\s+day)\b/i, 'three times daily', 'three_times_daily'],
    [/\b(?:twice|two\s+times?)\s+(?:daily|a\s+day)\b/i, 'twice daily', 'twice'],
    [/\b(?:once|one\s+time)\s+(?:daily|a\s+day)\b/i, 'once daily', 'once'],
    [/\b(?:every\s+\d+\s+hours?|q\s*\d+\s*h)\b/i, null, ''],
    [/\b(?:four\s+times?|qid)\s+(?:daily|a\s+day)?\b/i, 'four times daily', ''],
  ]
  let frequency = ''
  let scheduleFrequency = ''
  for (const [pattern, description, schedule] of frequencies) {
    const match = text.match(pattern)
    if (match) {
      frequency = description || clean(match[0])
      scheduleFrequency = schedule
      break
    }
  }
  if (!frequency) {
    const abbreviation = text.match(/\b(OD|BD|BID|TID)\b/i)
    if (abbreviation) {
      ;({ frequency, scheduleFrequency } = {
        od: { frequency: 'once daily', scheduleFrequency: 'once' },
        bd: { frequency: 'twice daily', scheduleFrequency: 'twice' },
        bid: { frequency: 'twice daily', scheduleFrequency: 'twice' },
        tid: { frequency: 'three times daily', scheduleFrequency: 'three_times_daily' },
      }[abbreviation[1].toLowerCase()])
    }
  }

  const scheduledTimes = [...text.matchAll(
    /\b(0?[1-9]|1[0-2]):([0-5]\d)\s*(am|pm)\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/gi,
  )].map((match) => {
    if (match[4]) return `${match[4].padStart(2, '0')}:${match[5]}`
    let hour = Number(match[1]) % 12
    if (match[3].toLowerCase() === 'pm') hour += 12
    return `${String(hour).padStart(2, '0')}:${match[2]}`
  })
  const foodMatch = text.match(
    /\b(?:before|after)\s+(?:food|meals?|eating)\b|\b(?:with\s+(?:food|meals))\b/i,
  )

  return {
    medicine_name: medicineName,
    medicine_type: medicineType,
    dosage,
    brand_name: brandName,
    expiry_date: parseDate(
      text,
      'exp(?:iry|iration)?(?:\\s*date)?|use\\s*before|best\\s*before',
    ),
    batch_number: capture(text, [
      /^\s*(?:batch|lot)\s*(?:no\.?|number|#)?\s*[:#-]\s*([A-Z0-9][A-Z0-9./-]*)\s*$/im,
      /\b(?:batch|lot)\s*(?:no\.?|number|#)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9./-]*)/i,
    ]),
    manufacturer: manufacturer,
    generic_name: genericName,
    strength: dosage,
    dosage_form: medicineType,
    total_quantity: quantityMatch
      ? `${quantityMatch[1].replace(',', '.')}${quantityMatch[2] ? ` ${quantityMatch[2].toLowerCase()}` : ''}`
      : packageVolumeMatch
        ? `${packageVolumeMatch[1].replace(',', '.')} ${packageVolumeMatch[2].toLowerCase()}`
        : '',
    manufacturing_date: manufacturingDate,
    storage_instructions: storageMatch ? clean(storageMatch[0]) : '',
    usage_instructions: usageMatch ? clean(usageMatch[1]) : '',
    indications,
    active_ingredients: genericName,
    dosage_per_dose: doseMatch ? clean(doseMatch[1]) : '',
    frequency,
    schedule_frequency: scheduleFrequency,
    scheduled_times: [...new Set(scheduledTimes)],
    food_instructions: foodMatch ? clean(foodMatch[0]) : '',
    health_condition: capture(text, [
      /^\s*(?:indication|health\s*condition|condition)\s*[:#-]\s*(.+)$/im,
    ]),
    duration_end_date: '',
  }
}

export function extractMedicineFields(text) {
  const normalizedText = typeof text === 'string' ? text : ''
  const section = medicineSections(normalizedText)[0]
  const fields = extractMedicineFieldsFromText(section.text, section.name)
  return {
    medicine_name: fields.medicine_name,
    medicine_type: fields.medicine_type,
    dosage: fields.dosage,
    brand_name: fields.brand_name,
    expiry_date: fields.expiry_date,
    batch_number: fields.batch_number,
    manufacturer: fields.manufacturer,
  }
}

export function extractMedicineResult(text) {
  const normalizedText = typeof text === 'string' ? text.trim() : ''
  const sections = medicineSections(normalizedText)
  const medicines = sections.map(({ text: sectionText, name }) => {
    const fields = extractMedicineFieldsFromText(sectionText, name)
    return {
      fields,
      confidence: Object.fromEntries(
        Object.entries(fields).map(([key, value]) => [
          key,
          value && (!Array.isArray(value) || value.length)
            ? ([
                'medicine_name',
                'brand_name',
                'generic_name',
                'active_ingredients',
                'indications',
                'manufacturer',
                'batch_number',
                'expiry_date',
                'manufacturing_date',
              ].includes(key) ? 0.92 : 0.78)
            : 0,
        ]),
      ),
    }
  })

  if (medicines.length > 1) {
    const packageFields = extractMedicineFieldsFromText(normalizedText)
    const packageKeys = [
      'expiry_date',
      'manufacturing_date',
      'batch_number',
      'manufacturer',
      'storage_instructions',
    ]
    for (const medicine of medicines) {
      for (const key of packageKeys) {
        if (!medicine.fields[key]) medicine.fields[key] = packageFields[key]
      }
    }
  }

  return {
    fields: medicines[0]?.fields || extractMedicineFieldsFromText(normalizedText),
    confidence: medicines[0]?.confidence || {},
    medicines,
    raw_text: normalizedText,
    warnings: [],
  }
}

function createVariantCanvas(sourceCanvas, variant) {
  const canvas = document.createElement('canvas')
  canvas.width = sourceCanvas.width
  canvas.height = sourceCanvas.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(sourceCanvas, 0, 0)
  if (variant === 'color') return canvas

  const image = context.getImageData(0, 0, canvas.width, canvas.height)
  const pixels = image.data
  for (let index = 0; index < pixels.length; index += 4) {
    const gray = 0.299 * pixels[index] + 0.587 * pixels[index + 1] + 0.114 * pixels[index + 2]
    let value = gray
    if (variant === 'contrast') value = ((gray - 128) * 1.55 + 128)
    if (variant === 'threshold') value = gray >= 150 ? 255 : 0
    pixels[index] = pixels[index + 1] = pixels[index + 2] = Math.max(0, Math.min(255, value))
  }
  context.putImageData(image, 0, 0)
  return canvas
}

export async function preprocessMedicineImage(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, 2600 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  if (typeof bitmap.close === 'function') bitmap.close()

  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
  let sum = 0
  let sumSquares = 0
  let samples = 0
  for (let index = 0; index < pixels.length; index += 64) {
    const gray = 0.299 * pixels[index] + 0.587 * pixels[index + 1] + 0.114 * pixels[index + 2]
    sum += gray
    sumSquares += gray * gray
    samples += 1
  }
  const mean = sum / Math.max(samples, 1)
  const contrast = Math.sqrt(Math.max(0, sumSquares / Math.max(samples, 1) - mean * mean))

  const warnings = []
  if (mean < 85) warnings.push('Image is too dark. Retake it with better lighting.')
  if (mean > 220) warnings.push('Image may be overexposed. Retake it with softer lighting.')
  if (contrast < 35) warnings.push('Low contrast detected. Use a sharper, closer image.')
  if (canvas.width < 600 || canvas.height < 600) warnings.push('Image resolution is low. Move closer and retry.')

  return {
    canvas,
    variants: ['contrast', 'threshold', 'color'].map((variant) => createVariantCanvas(canvas, variant)),
    quality: { brightness: Math.round(mean), contrast: Math.round(contrast), warnings },
  }
}

export async function recognizeMedicineImage(file) {
  const processed = await preprocessMedicineImage(file)
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('eng', 1, {
    logger: () => {},
  })
  try {
    const passes = []
    for (const variant of processed.variants) {
      const result = await worker.recognize(variant)
      const text = (result.data.text || '').trim()
      if (text) {
        passes.push({
          text,
          confidence: Number(result.data.confidence) || 0,
          length: text.replace(/\s/g, '').length,
        })
      }
    }
    passes.sort(
      (left, right) =>
        right.confidence - left.confidence || right.length - left.length,
    )
    const rawText = passes[0]?.text || ''
    const result = extractMedicineResult(rawText)
    result.quality = processed.quality
    return result
  } finally {
    await worker.terminate()
  }
}

export function validateMedicineImage(file) {
  if (!file) return 'Choose an image to scan.'
  if (!SUPPORTED_IMAGE_TYPES.has(file.type?.toLowerCase())) {
    return 'Use a JPEG, PNG, or WebP image.'
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return 'The image must be 10 MB or smaller.'
  }
  return ''
}
