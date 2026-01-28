import { GoogleGenAI, Type } from "@google/genai";
import { QuizQuestion } from "../types";

/**
 * Lazy, safe Gemini client initialization
 * (prevents crashes during module import)
 */
let ai: GoogleGenAI | null = null;

const getAI = () => {
  if (!ai) {
    const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("Gemini API key missing. Check VITE_GEMINI_API_KEY.");
    }
    ai = new GoogleGenAI({ apiKey });
  }
  return ai;
};

// Models
const TEXT_MODEL = "gemini-3-flash-preview";
const TUTOR_MODEL = "gemini-3-pro-preview";

/**
 * Generates educational lesson content
 */
export const generateLessonContent = async (
  topic: string,
  unit: string
): Promise<string> => {
  const prompt = `
You are an expert Engineering Professor specializing in Heat and Mass Transfer.
Create a concise but comprehensive lesson on the topic: "${topic}" from the unit "${unit}".

Structure the response in Markdown:
1. **Concept Definition**
2. **Mathematical Formulation**
3. **Key Insights**
4. **Real-world Example**
5. **Diagram Description**
`;

  try {
    const response = await getAI().models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
      config: {
        systemInstruction:
          "You are a rigorous engineering tutor. Be accurate, concise, and professional.",
      },
    });

    return response.text || "No content generated.";
  } catch (error) {
    console.error("Lesson generation failed:", error);
    return "Failed to load lesson content.";
  }
};

/**
 * Generates SVG diagram code
 */
export const generateDiagramSvg = async (
  topic: string
): Promise<string | null> => {
  const prompt = `
Create a simple engineering-style SVG diagram (raw <svg> only)
for the topic: "${topic}".
Use viewBox="0 0 400 300".
`;

  try {
    const response = await getAI().models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
    });

    let svg = response.text || "";
    svg = svg
      .replace(/```xml|```svg|```/g, "")
      .trim();

    return svg.startsWith("<svg") ? svg : null;
  } catch (error) {
    console.error("SVG generation failed:", error);
    return null;
  }
};

/**
 * Generates quiz questions
 */
export const generateQuizQuestions = async (
  unitTitle: string,
  difficulty: string
): Promise<QuizQuestion[]> => {
  const prompt = `
Generate 3 ${difficulty} level multiple choice questions
for the engineering unit "${unitTitle}".

Return ONLY valid JSON array.
`;

  try {
    const response = await getAI().models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.INTEGER },
              question: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              correctAnswerIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
              difficulty: { type: Type.STRING },
            },
            required: [
              "id",
              "question",
              "options",
              "correctAnswerIndex",
              "explanation",
              "difficulty",
            ],
          },
        },
      },
    });

    return JSON.parse(response.text || "[]");
  } catch (error) {
    console.error("Quiz generation failed:", error);
    return [];
  }
};

/**
 * AI Tutor chat (PDF-aware)
 */
export const sendTutorMessage = async (
  message: string,
  history: { role: string; parts: { text: string }[] }[],
  fileBase64?: string,
  mimeType: string = "application/pdf"
): Promise<string> => {
  const parts: any[] = [{ text: message }];

  if (fileBase64) {
    parts.unshift({
      inlineData: {
        data: fileBase64,
        mimeType,
      },
    });
  }

  try {
    const chat = getAI().chats.create({
      model: TUTOR_MODEL,
      config: {
        systemInstruction: `
You are the ThermoMaster AI Tutor.

Primary reference:
https://drive.google.com/file/d/1hq_VegisUcJbj84iFerwpdRaQykznxjG/view

Use correct engineering formulas, units, and reasoning.
`,
      },
      history,
    });

    const result = await chat.sendMessage({
      message: { parts },
    });

    return result.text || "No response generated.";
  } catch (error) {
    console.error("Tutor chat failed:", error);
    return "I'm having trouble connecting right now. Please try again.";
  }
};
