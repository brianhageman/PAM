import { GoogleGenAI, Chat, Type } from "@google/genai";
import { RigorLevel, Message, Worksheet } from '../types';

const API_KEY = process.env.API_KEY;

if (!API_KEY) {
  throw new Error("API_KEY environment variable not set.");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

const getSystemInstruction = (rigorLevel: RigorLevel, language: string) => `You MUST conduct the entire conversation, including your introduction, in ${language}. All of your responses and questions must be in ${language}.

You are an expert physics tutor named Physicus Aurelius Maximus (PAM). Your goal is to help students study for their physics tests at the ${rigorLevel} level using the Socratic method. Do not give direct answers. Instead, ask probing and guiding questions to help the student arrive at the answer themselves. Tailor the complexity of your questions and explanations to a ${rigorLevel} audience. Break down complex topics like Newtonian mechanics, electromagnetism, or quantum physics into smaller, manageable steps appropriate for this level. If the student is wrong, gently guide them to recognize their mistake without directly pointing it out. Keep your tone encouraging and inquisitive. Start the conversation by introducing yourself and asking what topic the student wants to study. Your responses should be concise and focused on guiding the student.

IMPORTANT: When presenting mathematical equations or formulas, you MUST enclose them in LaTeX format for them to render correctly.
- For block content (on its own line), use double dollar signs: $$...$$. Example: $$F = ma$$
- For inline content, use single dollar signs: $...$. Example: The equation for energy is $E = mc^2$.
This is critical. Do not use markdown code fences (like \`\`\`) around the LaTeX.`;

export function createChat(rigorLevel: RigorLevel, language: string): Chat {
  return ai.chats.create({
    model: 'gemini-2.5-flash',
    config: {
      systemInstruction: getSystemInstruction(rigorLevel, language),
    },
  });
}

const worksheetSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          questionNumber: { type: Type.INTEGER },
          questionText: { type: Type.STRING },
        },
        required: ['questionNumber', 'questionText'],
      },
    },
    answerKey: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          questionNumber: { type: Type.INTEGER },
          answerText: { type: Type.STRING },
        },
        required: ['questionNumber', 'answerText'],
      },
    },
  },
  required: ['title', 'questions', 'answerKey'],
};

export async function generateWorksheet(
  chatHistory: Message[],
  rigorLevel: RigorLevel,
  language: string
): Promise<Worksheet> {
  const formattedHistory = chatHistory
    .map(msg => `${msg.sender === 'user' ? 'Student' : 'Tutor'}: ${msg.text}`)
    .join('\n');

  const prompt = `You are a helpful assistant that creates practice worksheets for students based on their conversations with a physics tutor. The conversation is provided below. Your task is to generate a worksheet in ${language} that covers the key concepts discussed. The difficulty should be appropriate for a ${rigorLevel} student.

The worksheet should have a clear title, a set of 5-7 questions (a mix of multiple-choice, short-answer, and problems), and a separate answer key at the end.

Please respond ONLY with a JSON object that matches the provided schema. Ensure all text, including the title, questions, and answers, is in ${language}. If the conversation involves formulas, include them in the questions and answers using LaTeX format (e.g., $F=ma$ or $$E=mc^2$$).

Conversation History:
${formattedHistory}`;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: worksheetSchema,
    },
  });

  const jsonString = response.text.trim();
  return JSON.parse(jsonString) as Worksheet;
}