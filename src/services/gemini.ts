import { GoogleGenAI, Type } from "@google/genai";
import { ExamQuestion } from "../types";

export async function processExamPdf(file: File): Promise<ExamQuestion[]> {
  const apiKey = ((import.meta as any).env?.VITE_GEMINI_API_KEY || 
                 (typeof process !== 'undefined' && process.env?.GEMINI_API_KEY) || 
                 "").trim();

  if (!apiKey) {
    throw new Error("Gemini API anahtarı bulunamadı. Lütfen Vercel ayarlarından VITE_GEMINI_API_KEY değişkenini eklediğinizden emin olun.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const base64Data = await fileToBase64(file);

  const response = await ai.models.generateContent({
    model: "gemini-flash-latest",
    contents: [
      {
        parts: [
          {
            inlineData: {
              mimeType: "application/pdf",
              data: base64Data,
            },
          },
          {
            text: `
You are an expert exam parser and mathematician. Your task is to extract all questions from the provided PDF and format them into a structured JSON array.

STEP 1: Extraction
Extract every question and its options (A, B, C, D, E) from the PDF.

CRITICAL: Mathematical Expressions
- Use professional mathematical notation that looks clean and readable in Excel, mimicking the PDF's visual style.
- Multiplication: Use "×" (Unicode U+00D7) or "·" (Unicode U+00B7) instead of "*".
- Division: Use "÷" or "/" for fractions.
- Exponents: Use superscript Unicode characters for simple powers (e.g., x², y³) or "^" for complex ones (e.g., 2^(x+1)).
- Roots: Use the square root symbol "√" (e.g., √2, √(x+y)).
- Fractions: Use a clear linear format: (pay)/(payda).
- Symbols: Use proper Unicode for all math symbols: ±, ∞, π, θ, ∑, Δ, ∫, ≤, ≥, ≠, ≈, ≡, ∈, ⊂, ∪, ∩, ⊥, ‖, ∠.
- Do NOT use LaTeX commands (e.g., \frac, \sqrt) or dollar signs ($).

CRITICAL: Options & Format Consistency
1. Multiple Choice Questions:
   - Extract options (A, B, C, D, E) EXACTLY as they appear in the PDF.
   - Do NOT generate extra options for these.
   - If the PDF generally uses 4 options (A-D), set "E" to "".
   - If the PDF generally uses 5 options (A-E), fill all fields.

2. Open-Ended Questions (No options in PDF):
   - If a question has NO options in the PDF (open-ended), you MUST generate plausible distractors.
   - The number of generated options must match the overall format of the exam:
     - If other questions have 4 options, generate 4 options (A-D) and set "E" to "".
     - If other questions have 5 options, generate 5 options (A-E).
   - Ensure the correct answer is placed in one of these generated options and "Doğru Cevap" reflects it.

3. General Rule:
   - Only generate options for questions that are physically missing them in the PDF.
   - For questions that already have options, stick to the PDF content strictly.

CRITICAL: Question Numbering
- Use the ACTUAL question number/ID from the PDF.

STEP 2: Answer Verification
- Identify the correct answer from the PDF if available.
- Solve the question to verify the answer.
- "Doğru Cevap" must be exactly one of: A, B, C, D, E.

Output must be a JSON array of objects with these keys: "Soru ID", "Soru", "A", "B", "C", "D", "E", "Doğru Cevap".
`.trim(),
          },
        ],
      },
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            "Soru ID": { type: Type.STRING },
            "Soru": { type: Type.STRING },
            "A": { type: Type.STRING },
            "B": { type: Type.STRING },
            "C": { type: Type.STRING },
            "D": { type: Type.STRING },
            "E": { type: Type.STRING },
            "Doğru Cevap": { type: Type.STRING },
          },
          required: ["Soru ID", "Soru", "A", "B", "C", "D", "E", "Doğru Cevap"],
        },
      },
    },
  });

  const text = response.text;
  if (!text) throw new Error("No response from AI");

  try {
    return JSON.parse(text);
  } catch (e) {
    console.error("Failed to parse AI response:", text);
    throw new Error("Invalid response format from AI");
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const base64String = (reader.result as string).split(",")[1];
      resolve(base64String);
    };
    reader.onerror = (error) => reject(error);
  });
}
