import { GoogleGenAI, GenerateContentResponse, Modality } from "@google/genai";

const getAI = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set");
  }
  return new GoogleGenAI({ apiKey });
};

export const performOCR = async (fileData: string, mimeType: string, prompt: string = "Extract all text from this image. If it's handwritten, transcribe it accurately. Maintain the layout as much as possible."): Promise<string> => {
  const ai = getAI();
  const model = "gemini-3-flash-preview";

  const imagePart = {
    inlineData: {
      data: fileData.split(",")[1], // Remove the data:image/png;base64, part
      mimeType,
    },
  };

  const response: GenerateContentResponse = await ai.models.generateContent({
    model,
    contents: { parts: [imagePart, { text: prompt }] },
  });

  return response.text || "No text detected.";
};

export const analyzeImage = async (fileData: string, mimeType: string): Promise<string> => {
  const ai = getAI();
  const model = "gemini-3-flash-preview";

  const imagePart = {
    inlineData: {
      data: fileData.split(",")[1],
      mimeType,
    },
  };

  const response: GenerateContentResponse = await ai.models.generateContent({
    model,
    contents: { parts: [imagePart, { text: "Analyze this image and identify the objects, scene, and any interesting details. Provide a concise summary." }] },
  });

  return response.text || "Could not analyze image.";
};

export const getEducationalExplanation = async (text: string): Promise<string> => {
  const ai = getAI();
  const model = "gemini-3-flash-preview";

  const response: GenerateContentResponse = await ai.models.generateContent({
    model,
    contents: [{ text: `The following text was extracted from an image or handwriting: "${text}". Please provide a brief, educational explanation of this content. If it's a math problem, explain the concept. If it's a historical note, give context. If it's just a sentence, explain its meaning or grammar. Keep it helpful for a student.` }],
  });

  return response.text || "No further explanation available.";
};

export const generateSpeech = async (text: string): Promise<string> => {
  const ai = getAI();
  const model = "gemini-2.5-flash-preview-tts";

  const response = await ai.models.generateContent({
    model,
    contents: [{ parts: [{ text: `Read this text clearly: ${text}` }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error("Failed to generate audio");
  }
  return base64Audio;
};
