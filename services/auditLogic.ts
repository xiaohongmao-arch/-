import { Transaction, MatchStatus, ReconciliationRecord, AuditStats, SourceType, Currency } from '../types';

// Helper to parse currency from string
export const detectCurrency = (str: string): Currency => {
  const upper = str.toUpperCase();
  if (upper.includes('JPY') || upper.includes('日元') || upper.includes('円')) return Currency.JPY;
  if (upper.includes('CNY') || upper.includes('RMB') || upper.includes('元')) return Currency.CNY;
  return Currency.UNKNOWN;
};

// Helper to parse date strictly
export const parseDate = (dateStr: string): Date | null => {
  const date = new Date(dateStr);
  return isNaN(date.getTime()) ? null : date;
};

export const reconcileTransactions = (
  internal: Transaction[], 
  external: Transaction[]
): { records: ReconciliationRecord[], stats: AuditStats } => {
  
  // 1. Data Cleaning & Filter Last 2 Weeks
  const allDates = [...internal, ...external].map(t => t.date.getTime());
  if (allDates.length === 0) {
    return { 
      records: [], 
      stats: { totalRecords: 0, matchedCount: 0, discrepancyCount: 0, totalDiffValueCNY: 0 } 
    };
  }
  
  const maxDate = new Date(Math.max(...allDates));
  const minDate = new Date(maxDate);
  minDate.setDate(minDate.getDate() - 14);

  const filterTime = (t: Transaction) => t.date >= minDate && t.date <= maxDate;
  
  const relevantInternal = internal.filter(filterTime);
  const relevantExternal = external.filter(filterTime); 

  const results: ReconciliationRecord[] = [];
  
  // Pools of unmatched transactions
  let unmatchedInternal = [...relevantInternal];
  let unmatchedExternal = [...relevantExternal]; 

  // --- PASS 1: Exact Match (Rule A) ---
  // Criteria: Same Currency, Date +/- 1 Day, Amount Exact
  unmatchedInternal = unmatchedInternal.filter(intTx => {
    const matchIndex = unmatchedExternal.findIndex(extTx => 
      intTx.currency === extTx.currency &&
      Math.abs(intTx.amount - extTx.amount) < 0.01 &&
      Math.abs((intTx.date.getTime() - extTx.date.getTime()) / (1000 * 3600 * 24)) <= 1
    );

    if (matchIndex !== -1) {
      const extTx = unmatchedExternal[matchIndex];
      results.push({
        id: intTx.id,
        date: intTx.date,
        internalTx: intTx,
        externalTx: extTx,
        status: MatchStatus.MATCHED,
        diffAmount: 0
      });
      unmatchedExternal.splice(matchIndex, 1);
      return false; // Removed from unmatchedInternal
    }
    return true; // Keep in unmatchedInternal
  });

  // --- PASS 2: Tolerance Match (Rule B - Fee/FX) ---
  // Criteria: Same Currency, Date +/- 3 Days, Diff < 5%
  unmatchedInternal = unmatchedInternal.filter(intTx => {
    let bestMatchIndex = -1;
    let bestMatchDiff = Infinity;

    for (let i = 0; i < unmatchedExternal.length; i++) {
      const extTx = unmatchedExternal[i];
      if (intTx.currency !== extTx.currency) continue;

      const dayDiff = Math.abs((intTx.date.getTime() - extTx.date.getTime()) / (1000 * 3600 * 24));
      if (dayDiff > 3) continue;

      const diff = Math.abs(intTx.amount - extTx.amount);
      const ratio = diff / (Math.abs(intTx.amount) || 1);

      if (ratio < 0.05 && diff < bestMatchDiff) {
        bestMatchDiff = diff;
        bestMatchIndex = i;
      }
    }

    if (bestMatchIndex !== -1) {
      const extTx = unmatchedExternal[bestMatchIndex];
      const diff = intTx.amount - extTx.amount;
      results.push({
        id: intTx.id,
        date: intTx.date,
        internalTx: intTx,
        externalTx: extTx,
        status: MatchStatus.EXPLAINABLE_DIFF,
        diffAmount: diff
      });
      unmatchedExternal.splice(bestMatchIndex, 1);
      return false;
    }
    return true;
  });

  // --- PASS 3: One-to-Many (Rule C - Split/Merge) ---
  // Logic: 1 Internal = Sum of 2 External (within 2 days)
  // Simplified complexity: Only check combinations of 2 for now.
  unmatchedInternal = unmatchedInternal.filter(intTx => {
    // Find candidates in external
    const candidates = unmatchedExternal.map((tx, idx) => ({ tx, idx })).filter(item => 
      item.tx.currency === intTx.currency &&
      Math.abs((intTx.date.getTime() - item.tx.date.getTime()) / (1000 * 3600 * 24)) <= 2
    );

    for (let i = 0; i < candidates.length; i++) {
      for (let j = i + 1; j < candidates.length; j++) {
        const sum = candidates[i].tx.amount + candidates[j].tx.amount;
        if (Math.abs(sum - intTx.amount) < 1.0) { // Allow tiny float diff
          // Found match
          const ext1 = candidates[i].tx;
          const ext2 = candidates[j].tx;
          
          // Create a virtual combined transaction for display
          const virtualExt: Transaction = {
            id: `COMB-${ext1.id}-${ext2.id}`,
            date: ext1.date, // Use first date
            description: `[合并] ${ext1.description} + ${ext2.description}`,
            amount: sum,
            currency: ext1.currency,
            sourceType: SourceType.EXTERNAL_BANK
          };

          results.push({
            id: intTx.id,
            date: intTx.date,
            internalTx: intTx,
            externalTx: virtualExt,
            status: MatchStatus.ONE_TO_MANY,
            diffAmount: intTx.amount - sum
          });

          // Remove both from unmatchedExternal (Careful with indices)
          // We filter by ID to remove
          unmatchedExternal = unmatchedExternal.filter(t => t.id !== ext1.id && t.id !== ext2.id);
          return false; // Removed from unmatchedInternal
        }
      }
    }
    return true;
  });

  // --- PASS 4: Many-to-One ---
  // Logic: Sum of 2 Internal = 1 External
  unmatchedExternal = unmatchedExternal.filter(extTx => {
     const candidates = unmatchedInternal.map((tx, idx) => ({ tx, idx })).filter(item => 
      item.tx.currency === extTx.currency &&
      Math.abs((extTx.date.getTime() - item.tx.date.getTime()) / (1000 * 3600 * 24)) <= 2
    );

    for (let i = 0; i < candidates.length; i++) {
      for (let j = i + 1; j < candidates.length; j++) {
        const sum = candidates[i].tx.amount + candidates[j].tx.amount;
        if (Math.abs(sum - extTx.amount) < 1.0) {
          const int1 = candidates[i].tx;
          const int2 = candidates[j].tx;

           const virtualInt: Transaction = {
            id: `COMB-${int1.id}-${int2.id}`,
            date: int1.date,
            description: `[合并] ${int1.description} + ${int2.description}`,
            amount: sum,
            currency: int1.currency,
            sourceType: SourceType.INTERNAL_DOMESTIC
          };

          results.push({
            id: extTx.id, // Use External ID as main
            date: extTx.date,
            internalTx: virtualInt,
            externalTx: extTx,
            status: MatchStatus.MANY_TO_ONE,
            diffAmount: sum - extTx.amount
          });

          unmatchedInternal = unmatchedInternal.filter(t => t.id !== int1.id && t.id !== int2.id);
          return false;
        }
      }
    }
    return true;
  });

  // --- Remaining Discrepancies ---
  
  // Missing External (Internal exists, Ext missing)
  unmatchedInternal.forEach(intTx => {
    results.push({
      id: intTx.id,
      date: intTx.date,
      internalTx: intTx,
      status: MatchStatus.MISSING_EXTERNAL,
      diffAmount: intTx.amount 
    });
  });

  // Missing Internal (External exists, Int missing)
  unmatchedExternal.forEach(extTx => {
    results.push({
      id: extTx.id,
      date: extTx.date,
      externalTx: extTx,
      status: MatchStatus.MISSING_INTERNAL,
      diffAmount: extTx.amount // Diff is relative to Internal (0 - Ext) = -Ext usually, but for display we want the Amount value
    });
  });

  // Sort by date
  results.sort((a, b) => a.date.getTime() - b.date.getTime());

  // Stats
  const validMatches = [MatchStatus.MATCHED, MatchStatus.EXPLAINABLE_DIFF, MatchStatus.MANY_TO_ONE, MatchStatus.ONE_TO_MANY];
  const matchedCount = results.filter(r => validMatches.includes(r.status)).length;
  const discrepancyCount = results.length - matchedCount;
  const totalDiff = results.reduce((acc, curr) => acc + Math.abs(curr.diffAmount), 0);

  return {
    records: results,
    stats: {
      totalRecords: results.length,
      matchedCount,
      discrepancyCount,
      totalDiffValueCNY: totalDiff 
    }
  };
};