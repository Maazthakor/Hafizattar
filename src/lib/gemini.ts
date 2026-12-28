import { GoogleGenAI, Type, type GenerateContentResponse } from '@google/genai';
import type { AISuggestedProduct } from '../types/store.ts';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export async function transcribeShopkeeperVoice(params: {
  audioBase64: string;
  mimeType: string;
}): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not set on the server. Add it to your .env file (or hosting secrets), then restart the server.');
  }

  const audioPart = {
    inlineData: {
      mimeType: params.mimeType || 'audio/webm',
      data: params.audioBase64,
    },
  };

  const response: GenerateContentResponse = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        audioPart,
        {
          text: 'Transcribe this shopkeeper product description accurately. The speaker may speak in Gujarati, Hindi, Hinglish, or English about an Arabic attar or perfume oil, including price, ml sizes, scent notes, or stock.',
        },
      ],
    },
  });

  return (response.text ?? '').trim();
}

export async function suggestAttarFromPhotoAndNotes(params: {
  imageBase64?: string;
  mimeType?: string;
  voiceOrTextNotes?: string;
  categoriesList: string[];
}): Promise<AISuggestedProduct> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not set on the server. Add it to your .env file (or hosting secrets), then restart the server.');
  }

  const parts: Array<
    | { inlineData: { mimeType: string; data: string } }
    | { text: string }
  > = [];

  if (params.imageBase64 && params.mimeType) {
    parts.push({
      inlineData: {
        mimeType: params.mimeType,
        data: params.imageBase64,
      },
    });
  }

  const categoriesContext = params.categoriesList.length
    ? params.categoriesList.join(', ')
    : 'Oud, White Musk, Black Musk, Rose, Amber, Floral, Woody, Fresh, Premium Collection, Gift Sets';

  parts.push({
    text: `You are an expert Arabic perfumer and luxury attar merchandiser helping an Indian artisanal attar shopkeeper list a product quickly.
Analyze the provided bottle/product image (if any) and the shopkeeper's notes (which may be in Gujarati, Hindi, or English):
"${params.voiceOrTextNotes || 'Luxury Arabic attar perfume oil flacon.'}"

Available store categories: ${categoriesContext}

Return a refined, accurate JSON suggestion in English for the product listing. All prices should be realistic Indian Rupee (INR) integers for pure attar oils if not explicitly stated in the shopkeeper's notes (if the shopkeeper mentions prices, respect them).`,
  });

  const response: GenerateContentResponse = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      systemInstruction:
        'Provide luxury, truthful, concise attar merchandising copy suitable for a boutique Arabic fragrance house. Avoid clichés or exaggerated claims.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          suggestedName: {
            type: Type.STRING,
            description: 'Elegant luxury product name (3-6 words).',
          },
          suggestedCategory: {
            type: Type.STRING,
            description: 'Best matching category name from the available store categories.',
          },
          fragranceFamily: {
            type: Type.STRING,
            description: 'One of: Oud, White Musk, Black Musk, Rose, Amber, Floral, Woody, Fresh.',
          },
          intensity: {
            type: Type.STRING,
            description: 'One of: Mild, Balanced, Intense.',
          },
          topNotes: {
            type: Type.STRING,
            description: 'Comma-separated top notes.',
          },
          middleNotes: {
            type: Type.STRING,
            description: 'Comma-separated heart/middle notes.',
          },
          baseNotes: {
            type: Type.STRING,
            description: 'Comma-separated base notes.',
          },
          suggestedDescription: {
            type: Type.STRING,
            description: '2-3 evocative sentences describing scent profile, maturation, and wear.',
          },
          suggestedPrice3ml: {
            type: Type.INTEGER,
            description: 'Suggested INR price for 3ml.',
          },
          suggestedPrice6ml: {
            type: Type.INTEGER,
            description: 'Suggested INR price for 6ml.',
          },
          suggestedPrice12ml: {
            type: Type.INTEGER,
            description: 'Suggested INR price for 12ml.',
          },
          suggestedPrice24ml: {
            type: Type.INTEGER,
            description: 'Suggested INR price for 24ml.',
          },
        },
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as Partial<AISuggestedProduct>;

  return {
    suggestedName: parsed.suggestedName || 'Royal Artisanal Attar',
    suggestedCategory: parsed.suggestedCategory || 'Oud',
    fragranceFamily: parsed.fragranceFamily || 'Oud',
    intensity:
      parsed.intensity === 'Mild' || parsed.intensity === 'Intense'
        ? parsed.intensity
        : 'Balanced',
    topNotes: parsed.topNotes || 'Saffron, Bergamot',
    middleNotes: parsed.middleNotes || 'Damask Rose, Cardamom',
    baseNotes: parsed.baseNotes || 'Aged Oud, Mysore Sandalwood',
    suggestedDescription:
      parsed.suggestedDescription ||
      'A concentrated alcohol-free attar oil crafted in small batches for enduring warmth and graceful sillage.',
    suggestedPrice3ml: Number(parsed.suggestedPrice3ml) || 690,
    suggestedPrice6ml: Number(parsed.suggestedPrice6ml) || 1250,
    suggestedPrice12ml: Number(parsed.suggestedPrice12ml) || 2290,
    suggestedPrice24ml: Number(parsed.suggestedPrice24ml) || 4200,
  };
}

export async function draftCommunityReply(params: {
  title: string;
  body: string;
  shopName?: string;
}): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not set on the server. Add it to your .env file (or hosting secrets), then restart the server.');
  }

  const response: GenerateContentResponse = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          text: `You are the master perfumer at ${params.shopName || 'Al-Hafiz Perfume'}, a boutique Indian artisanal Arabic attar house.
Write a warm, helpful, concise reply (2-3 sentences max) to this customer question:
Title: ${params.title}
Question: ${params.body}

Focus on practical attar advice (application, layering, alcohol-free longevity, or gifting). Do not invent discounts or fake order policies.`,
        },
      ],
    },
  });

  return (response.text ?? '').trim();
}

export async function translateProductCopy(params: {
  name: string;
  description: string;
  notes?: string;
}): Promise<{ english: string; hindi: string; gujarati: string }> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not set on the server. Add it to your .env file (or hosting secrets), then restart the server.');
  }

  const response: GenerateContentResponse = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          text: `Create refined, concise luxury attar marketing descriptions (2 sentences each) in English, Hindi (Devanagari script), and Gujarati (Gujarati script) for:
Name: ${params.name}
Current description: ${params.description}
Notes: ${params.notes || ''}`,
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          english: { type: Type.STRING },
          hindi: { type: Type.STRING },
          gujarati: { type: Type.STRING },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    english?: string;
    hindi?: string;
    gujarati?: string;
  };
  return {
    english: parsed.english || params.description,
    hindi: parsed.hindi || '',
    gujarati: parsed.gujarati || '',
  };
}

