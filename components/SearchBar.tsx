import React, { useState } from 'react';
import { Icons } from '../constants';

interface SearchBarProps {
  onSearch: (query: string) => void;
  onImageUploadClick: () => void;
  isLoading: boolean;
}

export const SearchBar: React.FC<SearchBarProps> = ({ onSearch, onImageUploadClick, isLoading }) => {
  const [input, setInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim()) {
      onSearch(input.trim());
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto relative z-20">
      <form onSubmit={handleSubmit} className="relative group">
        <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
          <Icons.Search className="w-5 h-5 text-gray-400 group-focus-within:text-taobao-orange transition-colors" />
        </div>
        
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Search for anything on Taobao..."
          className="w-full h-14 pl-12 pr-28 rounded-full bg-white border-2 border-transparent shadow-lg focus:border-taobao-orange focus:ring-4 focus:ring-orange-100 outline-none text-gray-700 text-lg transition-all placeholder:text-gray-400"
          disabled={isLoading}
        />

        <div className="absolute inset-y-0 right-2 flex items-center gap-1">
          <button
            type="button"
            onClick={onImageUploadClick}
            className="p-2 text-gray-400 hover:text-taobao-orange hover:bg-orange-50 rounded-full transition-all"
            title="Search by Image"
            disabled={isLoading}
          >
            <Icons.Camera className="w-6 h-6" />
          </button>
          
          <button
            type="submit"
            disabled={isLoading}
            className="h-10 px-6 bg-gradient-to-r from-taobao-orange to-taobao-red text-white font-medium rounded-full shadow-md hover:shadow-lg transform hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? '...' : 'Search'}
          </button>
        </div>
      </form>
    </div>
  );
};