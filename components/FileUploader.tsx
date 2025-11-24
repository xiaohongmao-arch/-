import React from 'react';
import { Upload, FileText, CheckCircle, RefreshCw } from 'lucide-react';

interface FileUploaderProps {
  onFileSelect: (file: File) => void;
  currentFile: File | null;
  isLoading?: boolean;
}

const FileUploader: React.FC<FileUploaderProps> = ({ onFileSelect, currentFile, isLoading }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onFileSelect(e.target.files[0]);
    }
  };

  return (
    <div className="w-full">
      <label className={`
        relative flex flex-col items-center justify-center w-full h-48 
        border-2 border-dashed rounded-xl cursor-pointer 
        transition-all duration-300
        ${isLoading 
          ? 'border-indigo-300 bg-indigo-50 animate-pulse cursor-wait' 
          : currentFile 
            ? 'border-emerald-400 bg-emerald-50 hover:bg-emerald-100' 
            : 'border-slate-300 bg-white hover:bg-slate-50 hover:border-slate-400'}
      `}>
        <div className="flex flex-col items-center justify-center pt-5 pb-6 text-center px-4">
          {isLoading ? (
            <>
              <RefreshCw className="w-10 h-10 mb-3 text-indigo-500 animate-spin" />
              <p className="text-sm font-semibold text-indigo-700">AI 正在智能审计中...</p>
              <p className="text-xs text-indigo-500 mt-1">识别内部账 vs 银行流水 | 双向交叉复核</p>
            </>
          ) : currentFile ? (
            <>
              <CheckCircle className="w-10 h-10 mb-3 text-emerald-500" />
              <p className="text-base font-semibold text-emerald-700 mb-1">{currentFile.name}</p>
              <p className="text-sm text-emerald-600">{(currentFile.size / 1024).toFixed(1)} KB</p>
              <p className="text-xs text-emerald-500 mt-2">点击更换文件重新审计</p>
            </>
          ) : (
            <>
              <Upload className="w-10 h-10 mb-3 text-slate-400" />
              <p className="mb-2 text-sm text-slate-700 font-medium">点击上传资金流水文件</p>
              <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                支持 Excel 内容 (CSV/TXT)。<br/>
                系统将自动区分<b>内部经营流水</b>与<b>外部银行流水</b>并进行复核。
              </p>
            </>
          )}
        </div>
        <input 
          type="file" 
          className="hidden" 
          accept=".csv,.txt,.json"
          onChange={handleChange} 
          disabled={isLoading}
        />
      </label>
    </div>
  );
};

export default FileUploader;