import React, { useState, useEffect } from 'react';
import { SearchBar } from './components/SearchBar';
import { ProductCard } from './components/ProductCard';
import { ImageUploadModal } from './components/ImageUploadModal';
import { Loader } from './components/Loader';
import { Icons } from './constants';
import { searchProductsText, searchProductsImage } from './services/geminiService';
import { Product, SearchState, ViewMode, PerImageResult } from './types';

export default function App() {
  const [state, setState] = useState<SearchState>({
    query: '',
    results: [],
    isLoading: false,
    error: null,
    searchType: 'text',
    groundingUrls: [],
    analysis: null,
    uploadedImages: undefined,
    resultsByImage: []
  });

  const [viewMode, setViewMode] = useState<ViewMode>(ViewMode.GRID);
  const [isUploadModalOpen, setUploadModalOpen] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  
  // Track selected columns in multi-image mode
  const [selectedColumnIds, setSelectedColumnIds] = useState<Set<string>>(new Set());

  const handleTextSearch = async (query: string) => {
    setState(prev => ({ 
      ...prev, 
      isLoading: true, 
      error: null, 
      query, 
      searchType: 'text', 
      results: [],
      analysis: null, 
      uploadedImages: undefined,
      resultsByImage: [] 
    }));
    setSelectedColumnIds(new Set()); // Reset selection
    setShowIntro(false);
    
    try {
      const { products, groundingUrls } = await searchProductsText(query);
      setState(prev => ({
        ...prev,
        isLoading: false,
        results: products,
        groundingUrls
      }));
    } catch (error) {
      console.error(error);
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: "Failed to fetch results. Please try again or check your API key."
      }));
    }
  };

  const handleImageSearch = async (newImages: { base64: string; mimeType: string }[]) => {
    setUploadModalOpen(false);
    setShowIntro(false);
    // Note: We preserve selectedColumnIds when adding new images
    
    const newPreviewUrls = newImages.map(img => `data:${img.mimeType};base64,${img.base64}`);

    // Determine previous results to preserve
    // We always want to maintain the list structure for images now, to allow consistent "append" behavior
    let previousResults: PerImageResult[] = [];
    
    if (state.searchType === 'image') {
        if (state.resultsByImage && state.resultsByImage.length > 0) {
            previousResults = state.resultsByImage;
        } else if (state.results.length > 0 && state.analysis && state.uploadedImages?.[0]) {
            // Robustness: If we are transitioning from a legacy state (single view), capture it
            previousResults = [{
                id: Math.random().toString(36).substring(7),
                sourceImage: state.uploadedImages[0],
                analysis: state.analysis,
                products: state.results,
                groundingUrls: state.groundingUrls
            }];
        }
    }
    
    // Optimistic update: Show loader, ensure we are in 'image' mode with the column structure
    setState(prev => ({ 
      ...prev, 
      isLoading: true, 
      error: null, 
      query: 'Visual Search', 
      searchType: 'image', 
      
      // Preserve existing columns while loading
      resultsByImage: previousResults,
      
      // Clear legacy single-view fields to prevent UI conflicts
      results: [], 
      analysis: null,
      
      // Sync uploadedImages for consistency (all images including new ones)
      uploadedImages: [...previousResults.map(r => r.sourceImage), ...newPreviewUrls],
    }));

    try {
        const promises = newImages.map(async (img) => {
            const result = await searchProductsImage([img], 10); 
            return {
                id: Math.random().toString(36).substring(7),
                sourceImage: `data:${img.mimeType};base64,${img.base64}`,
                analysis: result.analysis,
                products: result.products,
                groundingUrls: result.groundingUrls
            };
        });

        const newResults = await Promise.all(promises);
        
        setState(prev => {
          const combinedResults = [...previousResults, ...newResults];

          return {
            ...prev,
            isLoading: false,
            // Always use resultsByImage for image search (List Mode)
            resultsByImage: combinedResults,
            
            // Ensure Single View fields are empty
            results: [],
            analysis: null,
            uploadedImages: combinedResults.map(r => r.sourceImage),
          };
        });
    } catch (error) {
      console.error(error);
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: "Failed to analyze images. Please try again."
      }));
    }
  };

  const toggleColumnSelection = (id: string) => {
    setSelectedColumnIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const handleExport = () => {
    let dataToExport: any[] = [];
    
    if (state.resultsByImage && state.resultsByImage.length > 0) {
      const sourcesToExport = selectedColumnIds.size > 0 
        ? state.resultsByImage.filter(r => selectedColumnIds.has(r.id))
        : state.resultsByImage;

      dataToExport = sourcesToExport.flatMap(source => 
        source.products.map(p => ({
          ...p,
          sourceContext: source.analysis.description 
        }))
      );
    } else {
      dataToExport = state.results.map(p => ({
        ...p,
        sourceContext: state.query || state.analysis?.description || 'Search'
      }));
    }

    if (dataToExport.length === 0) return;

    const headers = ['Source Context', 'Title', 'Price (CNY)', 'Shop Name', 'Product URL', 'Sales Volume'];
    const csvContent = [
      headers.join(','),
      ...dataToExport.map(p => {
        const context = `"${(p.sourceContext || '').replace(/"/g, '""')}"`;
        const title = `"${p.title.replace(/"/g, '""')}"`;
        const shop = `"${p.shopName.replace(/"/g, '""')}"`;
        const url = `"${p.productUrl}"`;
        const price = `"${p.price}"`;
        const volume = `"${p.salesVolume || ''}"`;
        return [context, title, price, shop, url, volume].join(',');
      })
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `taobao_results_${new Date().toISOString().slice(0,19).replace(/[:]/g, '-')}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const getTaobaoSearchUrl = (overrideQuery?: string) => {
    const searchQuery = overrideQuery || (state.searchType === 'text' 
      ? state.query 
      : state.analysis?.keywords.join(' ') || 'taobao');
    return `https://s.taobao.com/search?q=${encodeURIComponent(searchQuery)}`;
  };

  // Logic update: Image search always uses MultiImageMode (Column View) even for 1 item
  const isMultiImageMode = state.searchType === 'image' && state.resultsByImage && state.resultsByImage.length > 0;
  
  // Show results if we have them, even if loading more (append mode)
  const showResults = !state.error && !showIntro && (state.results.length > 0 || (state.resultsByImage && state.resultsByImage.length > 0) || state.analysis);

  return (
    <div className="min-h-screen bg-gray-50 font-sans text-gray-900">
      {/* Header / Nav */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setShowIntro(true)}>
            <div className="w-8 h-8 bg-gradient-to-br from-taobao-orange to-taobao-red rounded-lg flex items-center justify-center text-white font-bold text-lg">
              淘
            </div>
            <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-gray-900 to-gray-600">
              Taobao Lens
            </span>
          </div>
          
          <div className="hidden md:flex items-center gap-4 text-sm font-medium text-gray-600">
             <a href="#" className="hover:text-taobao-orange">Discover</a>
             <a href="#" className="hover:text-taobao-orange">Shops</a>
             <div className="h-4 w-px bg-gray-300"></div>
             <a href="#" className="text-taobao-orange">Download App</a>
          </div>
        </div>
      </header>

      <main className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 ${isMultiImageMode ? 'max-w-none' : ''}`}>
        {/* Search Area */}
        <div className={`transition-all duration-500 ease-in-out ${showIntro ? 'mt-20 mb-20' : 'mb-8'}`}>
          {showIntro && (
            <div className="text-center mb-10 space-y-4">
              <h1 className="text-4xl md:text-5xl font-extrabold text-gray-900 tracking-tight">
                Find exactly what you <span className="text-taobao-orange">love</span>.
              </h1>
              <p className="text-lg text-gray-500 max-w-2xl mx-auto">
                Powered by Grok. Search Taobao with text or images, get instant results, translation, and price conversion without barriers.
              </p>
            </div>
          )}
          
          <div className="max-w-4xl mx-auto">
             <SearchBar 
                onSearch={handleTextSearch} 
                onImageUploadClick={() => setUploadModalOpen(true)} 
                isLoading={state.isLoading}
             />
          </div>

          {showIntro && (
            <div className="mt-12 flex justify-center gap-4">
               {['Summer Dress', 'Gaming Keyboard', 'Ceramic Tea Set', 'Minimalist Lamp'].map(term => (
                 <button 
                   key={term}
                   onClick={() => handleTextSearch(term)}
                   className="px-4 py-2 bg-white rounded-full text-sm text-gray-600 shadow-sm hover:shadow-md hover:text-taobao-orange transition-all border border-gray-100"
                 >
                   {term}
                 </button>
               ))}
            </div>
          )}
        </div>

        {/* LOADING STATE - Only show full blocking loader if we have NO results. If we have results, just show top indicator */}
        {state.isLoading && !showResults && <Loader />}
        
        {/* Loading Indicator for Append Mode */}
        {state.isLoading && showResults && (
           <div className="flex items-center justify-center gap-2 mb-6 p-2 bg-orange-50 text-taobao-orange rounded-lg max-w-xs mx-auto animate-pulse">
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
              <span className="text-sm font-medium">Analyzing new images...</span>
           </div>
        )}
        
        {/* ERROR STATE */}
        {state.error && !state.isLoading && (
              <div className="max-w-2xl mx-auto p-6 bg-red-50 border border-red-100 rounded-xl text-center text-red-600 mb-8">
                <p>{state.error}</p>
                <button 
                  onClick={() => handleTextSearch(state.query)}
                  className="mt-4 px-4 py-2 bg-white border border-red-200 rounded-lg text-sm font-medium hover:bg-red-50"
                >
                  Try Again
                </button>
              </div>
        )}

        {/* RESULTS SECTION */}
        {showResults && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                
                {/* ---------- MULTI IMAGE COLUMN VIEW ---------- */}
                {/* Always use this view for Image Search to maintain consistency and checkboxes */}
                {isMultiImageMode && state.resultsByImage && (
                    <div className="space-y-4">
                        <div className="flex items-center justify-between mb-2 px-4 md:px-0">
                             <h2 className="text-xl font-semibold text-gray-800">
                               Visual Search Results 
                               {selectedColumnIds.size > 0 && <span className="text-sm font-normal text-taobao-orange ml-2">({selectedColumnIds.size} selected)</span>}
                             </h2>
                             <button 
                                onClick={handleExport}
                                className={`p-2 rounded-lg flex items-center gap-2 text-sm font-medium transition-colors ${selectedColumnIds.size > 0 ? 'bg-taobao-orange text-white hover:bg-red-600 shadow-md' : 'text-gray-500 hover:bg-gray-100 hover:text-taobao-orange'}`}
                             >
                               <Icons.Download className="w-4 h-4" /> 
                               {selectedColumnIds.size > 0 ? 'Export Selected' : 'Export All'}
                             </button>
                        </div>
                        
                        {/* Horizontal Scroll Container */}
                        <div className="flex overflow-x-auto gap-6 pb-8 snap-x scrollbar-hide px-4 md:px-0 justify-start">
                            {state.resultsByImage.map((result, idx) => {
                                const isSelected = selectedColumnIds.has(result.id);
                                return (
                                  <div 
                                    key={result.id} 
                                    className={`min-w-[340px] max-w-[340px] shrink-0 snap-center bg-white rounded-xl border shadow-sm flex flex-col h-[calc(100vh-250px)] transition-all duration-200 ${isSelected ? 'border-taobao-orange ring-2 ring-taobao-orange ring-opacity-50' : 'border-gray-200'}`}
                                  >
                                    {/* Checkbox Header Overlay */}
                                    <div className="relative">
                                        <div className="absolute top-3 left-3 z-10">
                                            <input 
                                                type="checkbox" 
                                                checked={isSelected}
                                                onChange={() => toggleColumnSelection(result.id)}
                                                className="w-5 h-5 accent-taobao-orange cursor-pointer shadow-sm rounded border-gray-300"
                                            />
                                        </div>
                                    
                                        {/* Column Header: Image & Analysis */}
                                        <div 
                                            className={`p-4 border-b rounded-t-xl shrink-0 cursor-pointer ${isSelected ? 'bg-orange-50 border-orange-100' : 'bg-gray-50/50 border-gray-100'}`}
                                            onClick={() => toggleColumnSelection(result.id)}
                                        >
                                            <div className="flex gap-3 mb-3 ml-6"> {/* ml-6 to make room for checkbox */}
                                                <div className="w-20 h-20 shrink-0 rounded-lg overflow-hidden border border-gray-200 bg-white">
                                                    <img src={result.sourceImage} alt="Source" className="w-full h-full object-contain" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <h3 className="text-xs font-bold text-gray-400 uppercase mb-1">Analysis {idx + 1}</h3>
                                                    <p className="text-sm font-medium text-gray-800 line-clamp-3 leading-snug" title={result.analysis.description}>
                                                        {result.analysis.description}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap gap-1 mb-2 ml-6">
                                                {result.analysis.keywords.slice(0, 3).map((k, i) => (
                                                    <span key={i} className="text-[10px] bg-white text-taobao-orange px-1.5 py-0.5 rounded font-medium border border-orange-100">{k}</span>
                                                ))}
                                            </div>
                                            <div className="ml-6">
                                                <a 
                                                href={getTaobaoSearchUrl(result.analysis.keywords.join(' '))}
                                                target="_blank"
                                                rel="noreferrer"
                                                onClick={(e) => e.stopPropagation()} 
                                                className="flex items-center justify-center w-full py-2 bg-white border border-gray-200 hover:border-taobao-orange hover:text-taobao-orange text-gray-600 text-xs font-semibold rounded-lg transition-colors shadow-sm"
                                                >
                                                    Search on Taobao <Icons.ExternalLink className="w-3 h-3 ml-1" />
                                                </a>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Scrollable Products List */}
                                    <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-gray-50/30">
                                        {result.products.map(product => (
                                            <div key={product.id} className="bg-white p-3 rounded-lg border border-gray-100 hover:shadow-md transition-shadow flex gap-3 group">
                                                <div className="w-20 h-20 shrink-0 bg-gray-100 rounded-md overflow-hidden">
                                                    <img src={product.imageUrl} className="w-full h-full object-cover" alt="" />
                                                </div>
                                                <div className="flex-1 min-w-0 flex flex-col justify-between">
                                                    <h4 className="text-xs font-medium text-gray-800 line-clamp-2 leading-tight group-hover:text-taobao-orange transition-colors">
                                                        {product.title}
                                                    </h4>
                                                    <div>
                                                        <div className="flex items-baseline gap-1 mt-1">
                                                            <span className="text-xs text-taobao-orange font-bold">¥</span>
                                                            <span className="text-sm text-taobao-orange font-bold">{product.price}</span>
                                                        </div>
                                                        <a href={product.productUrl} target="_blank" rel="noreferrer" className="text-[10px] text-gray-400 hover:text-taobao-orange hover:underline block truncate mt-1">
                                                            {product.shopName}
                                                        </a>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                  </div>
                                );
                            })}
                        </div>
                    </div>
                )}


                {/* ---------- SINGLE RESULT VIEW (TEXT ONLY) ---------- */}
                {/* Use this view ONLY for text search */}
                {!isMultiImageMode && (state.results.length > 0 || state.analysis) && (
                  <>
                    {/* Toolbar */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
                      <div>
                        <h2 className="text-xl font-semibold text-gray-800">
                          results for "{state.query}"
                        </h2>
                        <p className="text-sm text-gray-500 mt-1">Found ~{state.results.length} relevant items</p>
                      </div>
                      
                      <div className="flex items-center gap-2">
                         <button 
                           onClick={handleExport}
                           disabled={state.results.length === 0}
                           className="p-2 text-gray-500 hover:bg-gray-100 hover:text-taobao-orange rounded-lg flex items-center gap-2 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                         >
                           <Icons.Download className="w-4 h-4" /> <span className="hidden sm:inline">Export</span>
                         </button>
                         <div className="h-6 w-px bg-gray-300 mx-2"></div>
                         <button 
                           onClick={() => setViewMode(ViewMode.GRID)}
                           className={`p-2 rounded-lg ${viewMode === ViewMode.GRID ? 'bg-orange-50 text-taobao-orange' : 'text-gray-400 hover:text-gray-600'}`}
                         >
                           <Icons.Grid className="w-5 h-5" />
                         </button>
                         <button 
                           onClick={() => setViewMode(ViewMode.LIST)}
                           className={`p-2 rounded-lg ${viewMode === ViewMode.LIST ? 'bg-orange-50 text-taobao-orange' : 'text-gray-400 hover:text-gray-600'}`}
                         >
                           <Icons.List className="w-5 h-5" />
                         </button>
                      </div>
                    </div>

                    {/* Grid */}
                    {state.results.length > 0 && (
                      <div className={`grid gap-6 ${viewMode === ViewMode.GRID ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4' : 'grid-cols-1'}`}>
                        {state.results.map((product) => (
                          <ProductCard key={product.id} product={product} />
                        ))}
                      </div>
                    )}
                    
                    {/* View More Button */}
                    {(state.results.length > 0 || state.analysis) && (
                       <div className="mt-10 flex justify-center pb-8 border-b border-gray-200">
                          <a 
                            href={getTaobaoSearchUrl()}
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-taobao-orange to-taobao-red text-white text-lg font-bold rounded-full shadow-lg hover:shadow-orange-500/30 transform hover:-translate-y-1 transition-all group"
                          >
                            View More Results on Taobao
                            <Icons.ExternalLink className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                          </a>
                       </div>
                    )}

                    {/* Grounding Sources */}
                    {state.groundingUrls.length > 0 && (
                      <div className="mt-8 pt-4">
                         <h4 className="text-sm font-semibold text-gray-500 mb-3 uppercase tracking-wider">Source References</h4>
                         <div className="flex flex-wrap gap-2">
                            {state.groundingUrls.map((url, i) => (
                              <a 
                                key={i} 
                                href={url} 
                                target="_blank" 
                                rel="noreferrer" 
                                className="text-xs text-blue-500 hover:underline truncate max-w-xs bg-blue-50 px-2 py-1 rounded"
                              >
                                {new URL(url).hostname}
                              </a>
                            ))}
                         </div>
                      </div>
                    )}
                  </>
                )}

                {/* Empty State */}
                {!state.results.length && !state.resultsByImage?.length && !state.analysis && (
                   <div className="text-center py-20">
                     <div className="inline-block p-4 rounded-full bg-gray-100 mb-4">
                       <Icons.Search className="w-8 h-8 text-gray-400" />
                     </div>
                     <p className="text-gray-500">No results found. Try a different keyword or upload an image.</p>
                   </div>
                )}

            </div>
        )}
      </main>

      {/* Modals */}
      <ImageUploadModal 
        isOpen={isUploadModalOpen} 
        onClose={() => setUploadModalOpen(false)} 
        onUpload={handleImageSearch} 
      />
      
      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 py-12 mt-12">
         <div className="max-w-7xl mx-auto px-4 text-center text-gray-400 text-sm">
            <p>&copy; 2024 Taobao Lens. A Concept Demo.</p>
            <p className="mt-2">Products shown are AI-generated based on search trends.</p>
         </div>
      </footer>
    </div>
  );
}