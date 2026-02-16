import { GoogleGenAI, Type } from "@google/genai";
import { Product, ImageAnalysis } from "../types";

// Helper to clean JSON string from Markdown code blocks and preamble text
const cleanJsonString = (str: string): string => {
  let cleaned = str.replace(/```json/g, '').replace(/```/g, '');
  const firstOpen = cleaned.indexOf('{');
  const lastClose = cleaned.lastIndexOf('}');
  if (firstOpen !== -1 && lastClose !== -1 && lastClose > firstOpen) {
    cleaned = cleaned.substring(firstOpen, lastClose + 1);
  }
  return cleaned.trim();
};

export const searchProductsText = async (query: string, count: number = 20): Promise<{ products: Product[], groundingUrls: string[] }> => {
  if (!process.env.API_KEY) {
    throw new Error("API Key is missing.");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  // Schema for structured output
  const responseSchema = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        title: { type: Type.STRING },
        price: { type: Type.STRING },
        originalPrice: { type: Type.STRING },
        shopName: { type: Type.STRING },
        salesVolume: { type: Type.STRING },
        description: { type: Type.STRING },
        tags: { type: Type.ARRAY, items: { type: Type.STRING } },
        productUrl: { type: Type.STRING },
      },
      required: ["title", "price", "shopName"],
    },
  };

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Perform a search for "${query}" on Taobao and Tmall.
      
      Act as an expert Taobao shopping assistant.
      1. Use the Google Search tool to find actual, popular listings on Taobao/Tmall matching the query.
      2. You MUST return a list of exactly ${count} distinct products.
      3. For 'title': Use the specific Chinese product title found.
      4. For 'productUrl': 
         - Try to find the direct 'item.taobao.com' or 'detail.tmall.com' link from the search results.
         - If a direct link is not explicitly found, construct a specific search URL: https://s.taobao.com/search?q=[Specific Chinese Title]
      5. 'price': In CNY (¥).
      6. 'shopName': The name of the Taobao store.
      7. 'id': A unique string.
      `,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: responseSchema,
      },
    });

    const jsonText = response.text ? cleanJsonString(response.text) : "[]";
    let parsedProducts = [];
    try {
      parsedProducts = JSON.parse(jsonText);
    } catch (e) {
      console.warn("JSON parse failed, returning empty list", e);
    }

    // Post-process
    const processedProducts = Array.isArray(parsedProducts) ? parsedProducts.map((p: any, index: number) => ({
      ...p,
      imageUrl: `https://picsum.photos/seed/${p.id || index}/400/400`, 
      // Ensure we have a valid URL if the model returned empty or placeholder
      productUrl: (p.productUrl && (p.productUrl.includes('taobao.com') || p.productUrl.includes('tmall.com'))) 
        ? p.productUrl 
        : `https://s.taobao.com/search?q=${encodeURIComponent(p.title || query)}`
    })) : [];

    // Extract grounding URLs
    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const groundingUrls = groundingChunks
      .map((c: any) => c.web?.uri)
      .filter((uri: string | undefined): uri is string => !!uri);

    return { products: processedProducts, groundingUrls };

  } catch (error) {
    console.error("AI Text Search Error:", error);
    throw error;
  }
};

export interface ImageData {
  base64: string;
  mimeType: string;
}

export const searchProductsImage = async (images: ImageData[], count: number = 20): Promise<{ products: Product[], groundingUrls: string[], analysis: ImageAnalysis }> => {
  if (!process.env.API_KEY) {
    throw new Error("API Key is missing.");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  // STEP 1: Analyze Image using Vision Model (gemini-2.5-flash-image)
  let analysis: ImageAnalysis = { description: "", keywords: [] };
  
  try {
    const imageParts = images.map(img => ({
      inlineData: {
        mimeType: img.mimeType,
        data: img.base64,
      },
    }));

    const visionResponse = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: {
        parts: [
          ...imageParts,
          {
            text: `Analyze these images for a Taobao shopping search. 
            If multiple images are provided, treat them as different angles or details of the same product or a collection of related items.
            
            1. Detailed visual description in Chinese (Style, Material, Color, Type).
            2. Extract 5-8 specific Chinese search keywords (Taobao SEO terms) that are most likely to find this item.
            
            Return JSON:
            {
              "description": "...",
              "keywords": ["...", "..."]
            }`
          }
        ]
      }
    });

    const jsonText = visionResponse.text ? cleanJsonString(visionResponse.text) : "{}";
    try {
        const parsed = JSON.parse(jsonText);
        analysis = {
            description: parsed.description || "Identified product",
            keywords: Array.isArray(parsed.keywords) ? parsed.keywords : []
        };
    } catch (e) {
        console.warn("Analysis parse error", e);
        analysis = {
            description: visionResponse.text || "Image analysis",
            keywords: [visionResponse.text?.slice(0, 20) || "product"]
        };
    }
  } catch (error) {
      console.error("Vision model error", error);
      throw error;
  }

  // STEP 2: Search using the extracted keywords with Text Model
  const keywordsStr = analysis.keywords.join(' ');
  const descriptionStr = analysis.description;
  
  // Re-use the schema definition
  const responseSchema = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        title: { type: Type.STRING },
        price: { type: Type.STRING },
        originalPrice: { type: Type.STRING },
        shopName: { type: Type.STRING },
        salesVolume: { type: Type.STRING },
        description: { type: Type.STRING },
        tags: { type: Type.ARRAY, items: { type: Type.STRING } },
        productUrl: { type: Type.STRING },
      },
      required: ["title", "price", "shopName"],
    },
  };

  try {
      const searchResponse = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: `Act as a Taobao Shopping Assistant.
          
          User Intent: Find exactly ${count} specific products on Taobao/Tmall that match the following keywords derived from visual analysis.
          
          Target Keywords: ${keywordsStr}
          Visual Context: ${descriptionStr}
          
          Task:
          1. Use 'googleSearch' to find products using the query: "site:taobao.com ${keywordsStr}" or "site:tmall.com ${keywordsStr}".
          2. The products MUST match the visual characteristics described by the keywords.
          3. Compile a list of exactly ${count} DISTINCT products.
          4. For 'title': Use the full Chinese product title from the listing.
          5. For 'productUrl': 
             - PREFER direct 'item.taobao.com' or 'detail.tmall.com' links.
             - IF a direct link is not found, generate a search link using the specific keywords: https://s.taobao.com/search?q=[Title]
          6. 'price': In CNY (¥).
          
          Return strictly a JSON array.
          `,
          config: {
              tools: [{ googleSearch: {} }],
              responseMimeType: "application/json",
              responseSchema: responseSchema
          }
      });

      const jsonText = searchResponse.text ? cleanJsonString(searchResponse.text) : "[]";
      let parsedProducts = [];
      try {
          parsedProducts = JSON.parse(jsonText);
      } catch (e) {
          console.warn("Search JSON parse error", e);
      }

      const processedProducts = Array.isArray(parsedProducts) ? parsedProducts.map((p: any, index: number) => ({
        ...p,
        imageUrl: `https://picsum.photos/seed/${p.id || index + 500}/400/400`,
        // Fallback to search URL if the model didn't provide a valid taobao/tmall link
        productUrl: (p.productUrl && (p.productUrl.includes('taobao.com') || p.productUrl.includes('tmall.com'))) 
        ? p.productUrl 
        : `https://s.taobao.com/search?q=${encodeURIComponent(p.title || keywordsStr)}`
      })) : [];

      const groundingChunks = searchResponse.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const groundingUrls = groundingChunks
        .map((c: any) => c.web?.uri)
        .filter((uri: string | undefined): uri is string => !!uri);

      return { products: processedProducts, groundingUrls, analysis };

  } catch (error) {
      console.error("Search model error", error);
      throw error;
  }
};