import React from 'react';
import { Product } from '../types';
import { Icons } from '../constants';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  return (
    <div className="group bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 border border-gray-100 flex flex-col h-full relative">
      {/* Image Container */}
      <div className="relative aspect-square overflow-hidden bg-gray-100">
        <img 
          src={product.imageUrl} 
          alt={product.title} 
          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
        />
        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
           <button className="bg-white/90 p-2 rounded-full shadow-lg hover:bg-taobao-orange hover:text-white transition-colors">
              <Icons.ExternalLink className="w-4 h-4" />
           </button>
        </div>
        {product.salesVolume && (
           <div className="absolute bottom-2 left-2 bg-black/60 text-white text-xs px-2 py-1 rounded-md backdrop-blur-sm">
             {product.salesVolume} sold
           </div>
        )}
      </div>

      {/* Content */}
      <div className="p-4 flex flex-col flex-grow">
        <div className="flex items-start justify-between gap-2 mb-2">
           <h3 className="text-sm font-medium text-gray-900 line-clamp-2 leading-snug group-hover:text-taobao-orange transition-colors">
             {product.title}
           </h3>
        </div>

        <div className="mt-auto space-y-2">
           <div className="flex items-baseline gap-2">
             <span className="text-taobao-orange text-xs font-bold">¥</span>
             <span className="text-taobao-orange text-xl font-bold">{product.price}</span>
             {product.originalPrice && (
               <span className="text-gray-400 text-xs line-through">¥{product.originalPrice}</span>
             )}
           </div>
           
           <div className="flex items-center gap-1 text-xs text-gray-500">
             <span className="inline-block w-4 h-4 bg-orange-100 text-taobao-orange rounded flex items-center justify-center font-bold text-[10px]">店</span>
             <span className="truncate max-w-[120px]">{product.shopName}</span>
           </div>

           <div className="flex flex-wrap gap-1 mt-2">
              {product.tags.slice(0, 2).map(tag => (
                <span key={tag} className="px-1.5 py-0.5 bg-gray-50 text-gray-500 text-[10px] rounded border border-gray-100">
                  {tag}
                </span>
              ))}
           </div>
           
           <a 
             href={product.productUrl} 
             target="_blank" 
             rel="noopener noreferrer"
             className="block w-full text-center mt-3 py-2 bg-taobao-orange text-white text-sm font-medium rounded-lg opacity-0 group-hover:opacity-100 transition-opacity transform translate-y-2 group-hover:translate-y-0"
           >
             View on Taobao
           </a>
        </div>
      </div>
    </div>
  );
};