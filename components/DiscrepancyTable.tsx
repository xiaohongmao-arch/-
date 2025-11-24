import React from 'react';
import { ReconciliationRecord, MatchStatus, Currency } from '../types';
import { AlertTriangle, Check, Layers } from 'lucide-react';

interface Props {
  data: ReconciliationRecord[];
}

const DiscrepancyTable: React.FC<Props> = ({ data }) => {
  // Show non-matches OR explainable differences OR merged
  // Actually, let's show everything that is NOT a simple 1-to-1 exact match, 
  // or maybe filter out "MATCHED" but keep "MANY_TO_ONE" to show the user the smart merging?
  // The user prompt asks for "Discrepancy Table". Usually implies errors.
  // But "Explainable Diff" is listed.
  // "Many to One" is technically a match, but interesting to see. Let's include it if it's not standard.
  // However, usually "Discrepancy" means ACTION REQUIRED.
  // "Many to One" is Auto-Resolved.
  // Let's filter strictly for things that need attention + Explainable.
  // We will hide "MANY_TO_ONE" and "ONE_TO_MANY" from the "Discrepancy" table unless specifically requested, 
  // but the prompt implies listing "High Risk" and "Needs Confirmation". Merged items are usually "Green".
  // Let's stick to showing: Missing, Amount Mismatch, Explainable.
  
  const discrepancies = data.filter(d => 
    d.status === MatchStatus.MISSING_EXTERNAL || 
    d.status === MatchStatus.MISSING_INTERNAL || 
    d.status === MatchStatus.AMOUNT_MISMATCH || 
    d.status === MatchStatus.EXPLAINABLE_DIFF
  );

  const getStatusBadge = (status: MatchStatus) => {
    switch(status) {
      case MatchStatus.MISSING_EXTERNAL:
        return <span className="px-2 py-1 text-xs font-semibold rounded bg-amber-100 text-amber-800 border border-amber-200">内部未达/漏扣</span>;
      case MatchStatus.MISSING_INTERNAL:
        return <span className="px-2 py-1 text-xs font-semibold rounded bg-purple-100 text-purple-800 border border-purple-200">外部未达/漏记</span>;
      case MatchStatus.AMOUNT_MISMATCH:
        return <span className="px-2 py-1 text-xs font-semibold rounded bg-red-100 text-red-800 border border-red-200">金额严重不符</span>;
      case MatchStatus.EXPLAINABLE_DIFF:
        return <span className="px-2 py-1 text-xs font-semibold rounded bg-blue-100 text-blue-800 border border-blue-200">疑似手续费/汇差</span>;
      case MatchStatus.MANY_TO_ONE:
      case MatchStatus.ONE_TO_MANY:
        return <span className="px-2 py-1 text-xs font-semibold rounded bg-emerald-100 text-emerald-800 border border-emerald-200">自动合并匹配</span>;
      default:
        return <span className="px-2 py-1 text-xs font-semibold rounded bg-gray-100 text-gray-600">未知</span>;
    }
  };

  const formatMoney = (amount: number, currency?: Currency) => {
    if (amount === undefined || amount === null) return '-';
    const code = currency === Currency.JPY ? 'JPY' : 'CNY';
    const symbol = currency === Currency.JPY ? '¥' : '¥';
    return `${symbol} ${Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${code}`;
  };

  if (discrepancies.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 bg-white rounded-lg border border-slate-200 shadow-sm">
        <div className="bg-emerald-100 p-4 rounded-full mb-4">
          <Check className="w-8 h-8 text-emerald-600" />
        </div>
        <h3 className="text-lg font-medium text-slate-800">未发现高风险差异</h3>
        <p className="text-slate-500">所有交易均已通过精确匹配或自动合并算法验证。</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden bg-white rounded-lg shadow-sm border border-slate-200">
       <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
         <h3 className="font-bold text-slate-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            差异/需确认项目 (Discrepancies)
         </h3>
         <span className="text-xs text-slate-500">仅显示未匹配或有差额的记录</span>
       </div>
       <div className="overflow-x-auto">
        <table className="w-full text-sm text-left text-slate-600">
          <thead className="text-xs text-slate-700 uppercase bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="px-6 py-3 whitespace-nowrap">序号</th>
              <th className="px-6 py-3 whitespace-nowrap">日期</th>
              <th className="px-6 py-3 whitespace-nowrap">风险类型</th>
              <th className="px-6 py-3">内部记录</th>
              <th className="px-6 py-3">外部流水</th>
              <th className="px-6 py-3 text-right whitespace-nowrap">差额</th>
            </tr>
          </thead>
          <tbody>
            {discrepancies.map((record, index) => (
              <tr key={record.id} className="bg-white border-b border-slate-100 hover:bg-slate-50 transition-colors">
                <td className="px-6 py-4 font-mono text-slate-400">
                  #{index + 1}
                </td>
                <td className="px-6 py-4 font-medium whitespace-nowrap">
                  {record.date.toLocaleDateString()}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  {getStatusBadge(record.status)}
                </td>
                <td className="px-6 py-4">
                  {record.internalTx ? (
                    <div className="flex flex-col">
                       <span className="font-semibold text-slate-800">{formatMoney(record.internalTx.amount, record.internalTx.currency)}</span>
                       <span className="text-xs text-slate-500 mt-0.5 max-w-[200px] truncate" title={record.internalTx.description}>{record.internalTx.description}</span>
                    </div>
                  ) : (
                    <span className="text-slate-300 italic">--</span>
                  )}
                </td>
                <td className="px-6 py-4">
                  {record.externalTx ? (
                    <div className="flex flex-col">
                       <span className="font-semibold text-slate-800">{formatMoney(record.externalTx.amount, record.externalTx.currency)}</span>
                       <span className="text-xs text-slate-500 mt-0.5 max-w-[200px] truncate" title={record.externalTx.description}>{record.externalTx.description}</span>
                    </div>
                  ) : (
                    <span className="text-slate-300 italic">--</span>
                  )}
                </td>
                <td className={`px-6 py-4 text-right font-mono font-medium whitespace-nowrap ${record.diffAmount === 0 ? 'text-slate-400' : 'text-red-600'}`}>
                  {record.diffAmount > 0 ? '+' : ''}{formatMoney(record.diffAmount, record.internalTx?.currency || record.externalTx?.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DiscrepancyTable;