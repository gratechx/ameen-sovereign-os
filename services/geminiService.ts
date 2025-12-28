
import { GoogleGenAI, Chat, LiveServerMessage, Modality, Blob, Type, FunctionDeclaration } from "@google/genai";
import { SYSTEM_PROMPT } from '../constants';

const vertexSearchTool: FunctionDeclaration = {
  name: 'vertex_search',
  parameters: {
    type: Type.OBJECT,
    description: 'Call Google Vertex AI Search (Discovery Engine) to get analytical insights from clinical knowledge bases.',
    properties: {
      query: {
        type: Type.STRING,
        description: 'The search query for psychiatry or clinical analysis.',
      },
    },
    required: ['query'],
  },
};

let chatSession: Chat | null = null;

export const initializeGemini = () => {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const model = "gemini-3-pro-preview"; 
    
    chatSession = ai.chats.create({
      model: model,
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.7,
        tools: [{ functionDeclarations: [vertexSearchTool] }],
      },
    });
  } catch (err) {
    console.error("Initialization Error:", err);
  }
};

export const sendMessageToGemini = async (message: string): Promise<string> => {
  if (!chatSession) initializeGemini();
  if (!chatSession) return "خطأ في تهيئة النظام السيادي. يرجى مراجعة مفتاح الـ API.";

  try {
    const response = await chatSession.sendMessage({ message });
    return response.text || "لا توجد استجابة من النواة.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "عذراً، يبدو أن هناك ضغطاً على النواة المعرفية حالياً. سأحاول استعادة الاتصال في أجزاء من الثانية.";
  }
};

// PCM Encoding: Converts Float32Array from browser mic to Int16 PCM bytes
export function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// PCM Decoding: Converts base64 PCM string to Uint8Array
export function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

export function createAudioBlob(data: Float32Array): Blob {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  return {
    data: encode(new Uint8Array(int16.buffer)),
    mimeType: 'audio/pcm;rate=16000',
  };
}

export const connectLive = (callbacks: {
  onopen: () => void;
  onmessage: (message: LiveServerMessage) => void;
  onerror: (e: any) => void;
  onclose: (e: any) => void;
}) => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  return ai.live.connect({
    model: 'gemini-2.5-flash-native-audio-preview-09-2025',
    callbacks,
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: { 
        voiceConfig: { 
          prebuiltVoiceConfig: { voiceName: 'Zephyr' } 
        } 
      },
      systemInstruction: SYSTEM_PROMPT,
      inputAudioTranscription: {},
      outputAudioTranscription: {},
    },
  });
};
