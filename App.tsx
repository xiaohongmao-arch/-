import React, { useState, useEffect } from 'react';
import { 
  SourceType, 
  Transaction, 
  ReconciliationRecord, 
  AuditStats,
  MatchStatus,
  Currency
} from './types';
import { reconcileTransactions, parseDate, detectCurrency } from './services/auditLogic';
import { generateAuditReport, parseRawDataWithAI } from './services/geminiService';
import FileUploader from './components/FileUploader';
import DiscrepancyTable from './components/DiscrepancyTable';
import AnalysisView from './components/AnalysisView';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Cell
} from 'recharts';
import { ShieldCheck, BrainCircuit, Activity, AlertOctagon, ArrowRight, FileCheck, FileText, Layers } from 'lucide-react';

const App: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  
  // State for parsed transactions
  const [internalTx, setInternalTx] = useState<Transaction[]>([]);
  const [externalTx, setExternalTx] = useState<Transaction[]>([]);

  // State for results
  const [results, setResults] = useState<ReconciliationRecord[]>([]);
  const [stats, setStats] = useState<AuditStats | null>(null);
  
  // State for AI Report
  const [aiReport, setAiReport] = useState<string>('');
  const [isReportLoading, setIsReportLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'table' | 'report'>('dashboard');

  const handleFileSelect = async (selectedFile: File) => {
    setFile(selectedFile);
    setIsParsing(true);
    setResults([]);
    setStats(null);
    setAiReport('');
    
    try {
      const text = await selectedFile.text();
      // Step 1: Use AI to parse raw text into structured JSON
      const parsedData = await parseRawDataWithAI(text);
      
      if (parsedData) {
        // Convert JSON to Transaction objects
        const iTx: Transaction[] = parsedData.internal.map((t, idx) => ({
          id: `INT-${idx}`,
          date: parseDate(t.date) || new Date(),
          description: t.description,
          amount: t.amount,
          currency: detectCurrency(t.currency) === Currency.UNKNOWN && t.currency.includes('JPY') ? Currency.JPY : detectCurrency(t.currency), // Fallback
          sourceType: SourceType.INTERNAL_DOMESTIC // Generic internal
        }));

        const eTx: Transaction[] = parsedData.external.map((t, idx) => ({
          id: `EXT-${idx}`,
          date: parseDate(t.date) || new Date(),
          description: t.description,
          amount: t.amount,
          currency: detectCurrency(t.currency) === Currency.UNKNOWN && t.currency.includes('JPY') ? Currency.JPY : detectCurrency(t.currency),
          sourceType: SourceType.EXTERNAL_BANK
        }));

        setInternalTx(iTx);
        setExternalTx(eTx);
      } else {
        alert("解析失败，AI 未能识别有效的数据结构。请确保文件包含清晰的财务流水记录。");
      }
    } catch (e) {
      console.error("Processing failed", e);
      alert("文件读取失败。");
    } finally {
      setIsParsing(false);
    }
  };

  // Run reconciliation when data changes
  useEffect(() => {
    if (internalTx.length > 0 || externalTx.length > 0) {
      const { records, stats } = reconcileTransactions(internalTx, externalTx);
      setResults(records);
      setStats(stats);
    }
  }, [internalTx, externalTx]);

  // Trigger AI Report
  const handleGenerateReport = async () => {
    setActiveTab('report');
    if (results.length === 0) return;
    
    setIsReportLoading(true);
    const startDate = results[0]?.date.toLocaleDateString() || 'N/A';
    const endDate = results[results.length - 1]?.date.toLocaleDateString() || 'N/A';
    
    const report = await generateAuditReport(results, startDate, endDate);
    setAiReport(report);
    setIsReportLoading(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-20">
      {/* Header */}
      <header className="bg-slate-900 text-white pt-8 pb-20 px-6 shadow-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 p-4 opacity-10">
          <BrainCircuit className="w-64 h-64" />
        </div>
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start relative z-10">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <ShieldCheck className="w-8 h-8 text-emerald-400" />
              跨境电商高级审计智能体
            </h1>
            <p className="mt-2 text-slate-400 max-w-xl text-sm leading-relaxed">
              Based on Python Logic Core. 
              支持 Excel/CSV 数据导入，精准执行双向资金复核。自动识别高风险未达账、手续费差异及<b>拆单/合并</b>交易。
            </p>
          </div>
          <div className="mt-4 md:mt-0 text-right">
             <div className="inline-block bg-slate-800/50 backdrop-blur rounded-lg px-4 py-2 border border-slate-700">
                <span className="text-xs text-slate-400 uppercase tracking-wider block">审计模式</span>
                <span className="font-mono text-emerald-400 font-bold">高级复核 (Adv. Audit)</span>
             </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 -mt-12 relative z-20">
        {/* Upload Section */}
        <div className="bg-white rounded-xl shadow-xl p-8 mb-8 border border-slate-100">
          <div className="flex flex-col md:flex-row gap-8 items-stretch">
            <div className="flex-1">
              <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                1. 智能数据读取 (Smart Import)
              </h2>
              <FileUploader 
                onFileSelect={handleFileSelect} 
                currentFile={file}
                isLoading={isParsing}
              />
            </div>
            
            <div className="md:w-px bg-slate-100 mx-2"></div>

            <div className="flex-1 flex flex-col justify-between">
               <div>
                  <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                    2. 账目提取概况 (Extraction)
                  </h2>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center p-3 bg-slate-50 rounded-lg border border-slate-100">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-indigo-500" />
                        <span className="text-sm text-slate-500">内部账 (Internal)</span>
                      </div>
                      <span className="font-mono font-bold text-slate-800">{internalTx.length} 笔</span>
                    </div>
                    <div className="flex justify-between items-center p-3 bg-slate-50 rounded-lg border border-slate-100">
                      <div className="flex items-center gap-2">
                        <FileCheck className="w-4 h-4 text-emerald-500" />
                        <span className="text-sm text-slate-500">外部流水 (External)</span>
                      </div>
                      <span className="font-mono font-bold text-slate-800">{externalTx.length} 笔</span>
                    </div>
                  </div>
               </div>
               
               {stats && stats.totalRecords > 0 && (
                 <div className="mt-6 pt-6 border-t border-slate-100">
                   <button 
                     onClick={handleGenerateReport}
                     className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold shadow-lg shadow-indigo-200 transition-all flex items-center justify-center gap-2"
                   >
                     <BrainCircuit className="w-5 h-5" />
                     生成风险分级审计报告
                   </button>
                 </div>
               )}
            </div>
          </div>
        </div>

        {/* Results Area */}
        {stats && stats.totalRecords > 0 ? (
          <div>
            {/* Tabs */}
            <div className="flex space-x-1 mb-6 bg-white p-1 rounded-lg shadow-sm border border-slate-200 w-fit">
              <button 
                onClick={() => setActiveTab('dashboard')}
                className={`py-2 px-6 text-sm font-medium rounded-md transition-all ${activeTab === 'dashboard' ? 'bg-slate-100 text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                概览仪表盘
              </button>
              <button 
                onClick={() => setActiveTab('table')}
                className={`py-2 px-6 text-sm font-medium rounded-md transition-all ${activeTab === 'table' ? 'bg-slate-100 text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                异常明细表
              </button>
              <button 
                onClick={() => { setActiveTab('report'); if(!aiReport) handleGenerateReport(); }}
                className={`py-2 px-6 text-sm font-medium rounded-md transition-all ${activeTab === 'report' ? 'bg-indigo-50 text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                AI 审计报告
              </button>
            </div>

            {/* Dashboard Content */}
            {activeTab === 'dashboard' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {/* Stats Cards */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 relative overflow-hidden">
                  <div className="relative z-10">
                    <div className="text-sm font-medium text-slate-500 mb-1">审计总笔数</div>
                    <div className="text-3xl font-bold text-slate-900">{stats.totalRecords}</div>
                    <div className="mt-4 text-xs text-slate-400">复核区间: 全量数据</div>
                  </div>
                  <div className="absolute -right-4 -bottom-4 text-slate-50 opacity-50">
                    <Activity className="w-24 h-24" />
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border border-emerald-100 relative overflow-hidden">
                  <div className="relative z-10">
                    <div className="text-sm font-medium text-emerald-600 mb-1">匹配成功 (含自动合并)</div>
                    <div className="text-3xl font-bold text-emerald-700">{stats.matchedCount}</div>
                    <div className="w-full bg-emerald-100 h-1.5 mt-4 rounded-full overflow-hidden">
                       <div className="h-full bg-emerald-500" style={{ width: `${(stats.matchedCount / stats.totalRecords) * 100}%` }}></div>
                    </div>
                  </div>
                  <div className="absolute -right-4 -bottom-4 text-emerald-50 opacity-50">
                    <Layers className="w-24 h-24" />
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border border-red-100 relative overflow-hidden group cursor-pointer hover:shadow-md transition-all" onClick={() => setActiveTab('table')}>
                  <div className="relative z-10">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="text-sm font-medium text-red-600 mb-1">高风险 / 需确认</div>
                        <div className="text-3xl font-bold text-red-700">{stats.discrepancyCount}</div>
                      </div>
                      <div className="bg-red-50 p-2 rounded-lg">
                        <AlertOctagon className="w-6 h-6 text-red-500" />
                      </div>
                    </div>
                    <div className="mt-4 flex items-center text-xs font-semibold text-red-600 group-hover:translate-x-1 transition-transform">
                       查看风险详情 <ArrowRight className="w-3 h-3 ml-1" />
                    </div>
                  </div>
                </div>

                {/* Chart */}
                <div className="lg:col-span-3 bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                  <h3 className="text-base font-bold text-slate-700 mb-6">复核结果分布 (Distribution)</h3>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={[
                          { name: '完全匹配 (Matched)', value: results.filter(r => r.status === MatchStatus.MATCHED).length, color: '#10b981' },
                          { name: '自动合并 (Auto-Merge)', value: results.filter(r => r.status === MatchStatus.MANY_TO_ONE || r.status === MatchStatus.ONE_TO_MANY).length, color: '#34d399' },
                          { name: '疑似手续费/汇差', value: results.filter(r => r.status === MatchStatus.EXPLAINABLE_DIFF).length, color: '#3b82f6' },
                          { name: '外部未达/漏记', value: results.filter(r => r.status === MatchStatus.MISSING_INTERNAL).length, color: '#8b5cf6' },
                          { name: '内部未达/漏扣', value: results.filter(r => r.status === MatchStatus.MISSING_EXTERNAL).length, color: '#f59e0b' },
                          { name: '金额严重不符', value: results.filter(r => r.status === MatchStatus.AMOUNT_MISMATCH).length, color: '#ef4444' },
                        ]}
                        layout="vertical"
                        margin={{ top: 5, right: 30, left: 140, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                        <XAxis type="number" tick={{fontSize: 12}} />
                        <YAxis dataKey="name" type="category" width={140} tick={{fontSize: 12, fill: '#64748b'}} />
                        <Tooltip 
                          cursor={{fill: '#f1f5f9'}}
                          contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                        />
                        <Bar dataKey="value" barSize={24} radius={[0, 4, 4, 0]}>
                          {
                             [
                                { color: '#10b981' },
                                { color: '#34d399' },
                                { color: '#3b82f6' },
                                { color: '#8b5cf6' },
                                { color: '#f59e0b' },
                                { color: '#ef4444' },
                              ].map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))
                          }
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'table' && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                <DiscrepancyTable data={results} />
              </div>
            )}

            {activeTab === 'report' && (
               <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                 <AnalysisView content={aiReport} isLoading={isReportLoading} />
               </div>
            )}
          </div>
        ) : (
           // Empty State hint when no file parsed yet
           !isParsing && (
             <div className="text-center py-20 opacity-50">
               <div className="inline-block p-4 rounded-full bg-slate-100 mb-4">
                 <ShieldCheck className="w-12 h-12 text-slate-300" />
               </div>
               <p className="text-slate-500">支持 .csv, .txt 或 Excel 复制内容</p>
               <p className="text-xs text-slate-400 mt-2">智能体将自动执行全量复核</p>
             </div>
           )
        )}
      </main>
    </div>
  );
};

export default App;