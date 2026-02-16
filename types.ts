export interface Product {
  id: string;
  title: string;
  price: string;
  originalPrice?: string;
  shopName: string;
  salesVolume?: string;
  imageUrl: string;
  productUrl: string;
  description: string;
  tags: string[];
}

export interface ImageAnalysis {
  description: string;
  keywords: string[];
}

export interface PerImageResult {
  id: string;
  sourceImage: string;
  analysis: ImageAnalysis;
  products: Product[];
  groundingUrls: string[];
}

export interface SearchState {
  query: string;
  results: Product[];
  isLoading: boolean;
  error: string | null;
  searchType: 'text' | 'image';
  groundingUrls: string[];
  analysis?: ImageAnalysis | null;
  uploadedImages?: string[];
  resultsByImage?: PerImageResult[];
}

export enum ViewMode {
  GRID = 'GRID',
  LIST = 'LIST'
}