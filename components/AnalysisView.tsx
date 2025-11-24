import React from 'react';
import ReactMarkdown from 'react-markdown';
import { Bot } from 'lucide-react';

interface Props {
  content: string;
  isLoading: boolean;
}

const AnalysisView: React.FC<Props> = ({ content, isLoading }) => {
  return (
    <div className="bg-white p-8 rounded-lg shadow-sm border border-slate-200 min-h-[400px]">
      <div className="flex items-center gap-3 mb-6 border-b border-slate-100 pb-4">
        <div className="p-2 bg-indigo-100 rounded-lg">
          <Bot className="w-6 h-6 text-indigo-600" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-800">审计复核报告 (Audit Report)</h2>
          <p className="text-sm text-slate-500">由高级财务审计智能体生成 • Google Gemini</p>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-4 bg-slate-200 rounded w-3/4"></div>
          <div className="h-4 bg-slate-200 rounded w-full"></div>
          <div className="h-4 bg-slate-200 rounded w-5/6"></div>
          <div className="h-32 bg-slate-100 rounded w-full mt-6"></div>
          <div className="flex items-center justify-center pt-8 text-slate-400 text-sm">
             AI 正在分析差异原因并撰写处理建议...
          </div>
        </div>
      ) : (
        <div className="prose prose-slate prose-sm max-w-none">
          <ReactMarkdown
            components={{
               table: ({node, ...props}) => <div className="overflow-x-auto my-4"><table className="min-w-full divide-y divide-gray-200 border" {...props} /></div>,
               th: ({node, ...props}) => <th className="bg-gray-50 px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider border-b" {...props} />,
               td: ({node, ...props}) => <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-700 border-b" {...props} />
            }}
          >
            {content}
          </ReactMarkdown>
        </div>
      )}
    </div>
  );
};

export default AnalysisView;