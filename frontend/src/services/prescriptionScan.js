import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import tesseractWorkerUrl from "tesseract.js/dist/worker.min.js?url";

async function createOcrWorker(onProgress) {
  const { createWorker } = await import("tesseract.js");
  return createWorker("eng", 1, {
    workerPath: tesseractWorkerUrl,
    logger: ({ status, progress }) => onProgress?.(status, progress),
  });
}

async function readPdf(file, onProgress) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer() });
  let document;
  let ocrWorker;

  try {
    document = await loadingTask.promise;
    const pageCount = Math.min(document.numPages, 5);
    const pages = [];
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      onProgress?.(`Reading page ${pageNumber} of ${pageCount}`, null);
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const embeddedText = content.items
        .filter((item) => "str" in item)
        .map((item) => `${item.str}${item.hasEOL ? "\n" : " "}`)
        .join(" ")
        .trim();
      if (embeddedText) {
        pages.push(embeddedText);
        continue;
      }

      ocrWorker ||= await createOcrWorker(onProgress);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = window.document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser could not prepare the PDF page for scanning.");
      await page.render({ canvasContext: context, viewport }).promise;
      try {
        const result = await ocrWorker.recognize(canvas);
        pages.push(result.data.text);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    if (document.numPages > pageCount) {
      pages.push(`Only the first ${pageCount} pages of this PDF were scanned.`);
    }
    return pages.join("\n");
  } finally {
    await ocrWorker?.terminate();
    await loadingTask.destroy();
  }
}

async function readDocx(file) {
  const mammothModule = await import("mammoth");
  const mammoth = mammothModule.default || mammothModule;
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return result.value;
}

function extractLegacyDocText(blocks) {
  return blocks.flatMap((block) => {
    if (block.type === "paragraph") return [block.text];
    if (block.type === "table") {
      return block.rows.flatMap((row) => row.cells.flatMap((cell) => cell.paragraphs.map((paragraph) => paragraph.text)));
    }
    return [];
  }).join("\n");
}

async function readLegacyDoc(file) {
  const { parseMsDoc } = await import("@file-viewer/doc");
  const parsed = parseMsDoc(await file.arrayBuffer());
  return extractLegacyDocText(parsed.blocks);
}

export async function scanPrescriptionFile(file, onProgress) {
  const extension = file.name.toLowerCase().split(".").pop();
  if (file.type === "application/pdf" || extension === "pdf") {
    return readPdf(file, onProgress);
  }
  if (file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || extension === "docx") {
    onProgress?.("Reading Word document", null);
    return readDocx(file);
  }
  if (file.type === "application/msword" || extension === "doc") {
    onProgress?.("Reading Word document", null);
    return readLegacyDoc(file);
  }
  const imageTypes = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
  };
  const imageType = imageTypes[file.type] || (["jpg", "jpeg", "png", "webp"].includes(extension) ? extension : "");
  if (!imageType) {
    throw new Error("Choose a PDF, DOC, DOCX, PNG, JPEG, or WebP prescription file.");
  }
  const worker = await createOcrWorker(onProgress);
  try {
    const result = await worker.recognize(file);
    return result.data.text;
  } finally {
    await worker.terminate();
  }
}
