import React, { useCallback, useState } from 'react';
import { Icons } from '../constants';

interface ImageUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpload: (images: { base64: string; mimeType: string }[]) => void;
}

interface UploadedFile {
  base64: string;
  mimeType: string;
  preview: string;
  id: string;
}

export const ImageUploadModal: React.FC<ImageUploadModalProps> = ({ isOpen, onClose, onUpload }) => {
  const [dragActive, setDragActive] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const MAX_FILES = 15;

  const processFiles = (fileList: FileList) => {
    const newFiles: Promise<UploadedFile>[] = Array.from(fileList)
      .filter(f => f.type.startsWith('image/'))
      .map(file => new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64Str = reader.result as string;
          resolve({
            base64: base64Str.split(',')[1],
            mimeType: file.type,
            preview: base64Str,
            id: Math.random().toString(36).substring(7)
          });
        };
        reader.readAsDataURL(file);
      }));

    Promise.all(newFiles).then(results => {
      setUploadedFiles(prev => {
        const combined = [...prev, ...results];
        if (combined.length > MAX_FILES) {
          alert(`Maximum ${MAX_FILES} images allowed. Showing first ${MAX_FILES}.`);
          return combined.slice(0, MAX_FILES);
        }
        return combined;
      });
    });
  };

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files.length > 0) {
      processFiles(e.target.files);
    }
  };

  const removeFile = (id: string) => {
    setUploadedFiles(prev => prev.filter(f => f.id !== id));
  };

  const handleSearch = () => {
    if (uploadedFiles.length > 0) {
      const payload = uploadedFiles.map(f => ({ base64: f.base64, mimeType: f.mimeType }));
      onUpload(payload);
      setUploadedFiles([]); // Reset after upload
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl w-full max-w-lg p-6 relative shadow-2xl flex flex-col max-h-[90vh]">
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 z-10">
          <Icons.X />
        </button>
        
        <h2 className="text-xl font-bold mb-4 text-gray-800">Visual Search</h2>
        
        <div 
          className={`relative border-2 border-dashed rounded-xl p-6 text-center transition-colors shrink-0 ${dragActive ? 'border-taobao-orange bg-orange-50' : 'border-gray-300 hover:border-taobao-orange/50'}`}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          <input 
            type="file" 
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
            onChange={handleChange}
            accept="image/*"
            multiple
          />
          
          <div className="flex flex-col items-center gap-2">
            <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center text-taobao-orange">
              <Icons.Camera className="w-6 h-6" />
            </div>
            <p className="text-gray-600 font-medium text-sm">Drag photos or tap to upload</p>
            <p className="text-xs text-gray-400">Up to 15 images (JPG, PNG, WEBP)</p>
          </div>
        </div>

        {/* Preview Grid */}
        {uploadedFiles.length > 0 && (
          <div className="mt-4 flex-1 overflow-y-auto min-h-[100px] scrollbar-hide">
            <div className="flex justify-between items-center mb-2">
              <p className="text-xs text-gray-500 font-medium">{uploadedFiles.length} / {MAX_FILES} images selected</p>
              <button onClick={() => setUploadedFiles([])} className="text-xs text-red-500 hover:underline">Clear all</button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {uploadedFiles.map((file) => (
                <div key={file.id} className="relative aspect-square rounded-lg overflow-hidden border border-gray-200 group bg-gray-50">
                   <img src={file.preview} alt="Preview" className="w-full h-full object-cover" />
                   <button 
                     onClick={() => removeFile(file.id)}
                     className="absolute top-0.5 right-0.5 bg-black/50 hover:bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-all"
                   >
                     <Icons.X className="w-3 h-3" />
                   </button>
                </div>
              ))}
              {/* Placeholder for remaining slots visually if needed, or just leave as is */}
            </div>
          </div>
        )}

        {/* Action Button */}
        <div className="mt-6 pt-4 border-t border-gray-100">
          <button 
            onClick={handleSearch}
            disabled={uploadedFiles.length === 0}
            className="w-full py-3 bg-gradient-to-r from-taobao-orange to-taobao-red text-white font-bold rounded-xl shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all transform active:scale-95"
          >
            {uploadedFiles.length > 0 ? `Search with ${uploadedFiles.length} Image${uploadedFiles.length > 1 ? 's' : ''}` : 'Select Images to Search'}
          </button>
        </div>

      </div>
    </div>
  );
};