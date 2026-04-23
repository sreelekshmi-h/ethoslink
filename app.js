// ⚠️ FOR PROTOTYPE/DEMO ONLY — move to a backend before going public
const GEMINI_API_KEY = "AIzaSyAI84jP0mh3q_1q_Ogsb-8bI54iMjm7TzM";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${GEMINI_API_KEY}`;
// const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-04-17:generateContent?key=${GEMINI_API_KEY}`;

let uploadedImageBase64 = null;
let uploadedImageMimeType = null;

// Step 1: Handle file selection → show preview
function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  uploadedImageMimeType = file.type;

  const reader = new FileReader();
  reader.onload = function (e) {
    uploadedImageBase64 = e.target.result.split(",")[1]; // strip data URL prefix

    // Show preview
    document.getElementById("preview-img").src = e.target.result;
    document.getElementById("preview-section").style.display = "block";
    document.getElementById("dashboard").style.display = "none";
    document.getElementById("raw-text-section").style.display = "none";
    document.getElementById("status-msg").textContent = "";
  };
  reader.readAsDataURL(file);
}

// Step 2: Send image to Gemini for OCR
async function extractTextFromImage(base64Image, mimeType) {
  const body = {
    contents: [{
      parts: [
        {
          inline_data: {
            mime_type: mimeType,
            data: base64Image
          }
        },
        {
          text: "This is a handwritten community survey form. Please read and transcribe ALL the text you can see in this image, exactly as written. Include every word, number, and phrase visible. Do not summarize — just transcribe."
        }
      ]
    }]
  };

  const res = await fetch(GEMINI_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.candidates[0].content.parts[0].text;
}

// Step 3: Send extracted text to Gemini for issue analysis
async function extractIssuesFromText(surveyText) {
  const prompt = `
You are an AI assistant helping an NGO analyze community survey responses.

Below is the transcribed text from a handwritten paper survey collected from a community resident:

"""
${surveyText}
"""

Your task:
1. Identify every distinct community problem or issue mentioned.
2. For each issue, assign an urgency level:
   - HIGH: anything related to health, water, safety, disease, or affecting many people
   - MEDIUM: infrastructure problems (roads, electricity, buildings)
   - LOW: general quality of life issues (noise, minor inconveniences)

Respond ONLY with a valid JSON array. No explanation, no markdown, no code block. Just raw JSON like this:
[
  {
    "issue": "Lack of clean drinking water",
    "urgency": "HIGH",
    "detail": "Mentioned water source is contaminated"
  },
  {
    "issue": "Street light broken",
    "urgency": "MEDIUM",
    "detail": "Near the school entrance"
  }
]

If no clear issues are found, return an empty array: []
`;

  const body = {
    contents: [{
      parts: [{ text: prompt }]
    }]
  };

  const res = await fetch(GEMINI_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  const data = await res.json();
  if (data.error) throw new Error(data.error.message);

  let raw = data.candidates[0].content.parts[0].text.trim();
  // Strip accidental markdown code blocks if Gemini adds them
  raw = raw.replace(/```json/g, "").replace(/```/g, "").trim();
  return JSON.parse(raw);
}

// Step 4: Render issues to the dashboard
function renderDashboard(issues) {
  const list = document.getElementById("issues-list");
  list.innerHTML = "";

  if (issues.length === 0) {
    list.innerHTML = `<p style="color:#888;font-size:0.9rem;">No specific issues detected in this survey.</p>`;
  } else {
    issues.forEach(item => {
      const card = document.createElement("div");
      card.className = `issue-card ${item.urgency}`;
      card.innerHTML = `
        <div>
          <div class="issue-title">${item.issue}</div>
          <div class="issue-detail">${item.detail}</div>
        </div>
        <span class="badge ${item.urgency}">${item.urgency}</span>
      `;
      list.appendChild(card);
    });
  }

  document.getElementById("dashboard").style.display = "block";
}

// Main: orchestrate all steps
async function analyzeSurvey() {
  if (!uploadedImageBase64) return;

  const btn = document.getElementById("analyze-btn");
  const status = document.getElementById("status-msg");

  btn.disabled = true;
  btn.textContent = "Analyzing...";

  try {
    // Step A: OCR
    status.textContent = "Step 1/2 — Reading handwritten text from survey...";
    const extractedText = await extractTextFromImage(uploadedImageBase64, uploadedImageMimeType);

    // Show raw text
    document.getElementById("raw-text").textContent = extractedText;
    document.getElementById("raw-text-section").style.display = "block";

    // Step B: AI analysis
    status.textContent = "Step 2/2 — Identifying community issues...";
    const issues = await extractIssuesFromText(extractedText);

    // Render
    renderDashboard(issues);
    status.textContent = `Done. Found ${issues.length} issue(s).`;

  } catch (err) {
    status.textContent = "Error: " + err.message;
    console.error(err);
  } finally {
    btn.disabled = false;
    btn.textContent = "Analyze Survey";
  }
}