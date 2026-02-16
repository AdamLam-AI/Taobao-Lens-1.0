import React from 'react';

export const Loader: React.FC = () => {
  return (
    <div className="flex flex-col items-center justify-center p-12">
      <div className="relative w-16 h-16">
        <div className="absolute inset-0 border-4 border-gray-200 rounded-full"></div>
        <div className="absolute inset-0 border-4 border-taobao-orange rounded-full border-t-transparent animate-spin"></div>
        <div className="absolute inset-0 flex items-center justify-center">
           <span className="text-xs font-bold text-taobao-orange">淘</span>
        </div>
      </div>
      <p className="mt-4 text-gray-500 font-medium animate-pulse">Searching Taobao Universe...</p>
    </div>
  );
};