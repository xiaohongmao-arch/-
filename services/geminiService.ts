import { GoogleGenAI, Type } from "@google/genai";
import { ReconciliationRecord, MatchStatus, AiParsedData } from '../types';

export const parseRawDataWithAI = async (csvContent: string): Promise<AiParsedData | null> => {
  if (!process.env.API_KEY) {
    console.error("API Key missing");
    return null;
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const prompt = `
    Role: Intelligent Data Processor for Financial Audit.
    Objective: Process the provided raw text (likely from an Excel export or CSV) and extract two distinct datasets: 'internal' and 'external'.

    Input Data Context:
    The user has uploaded a file that contains BOTH Internal Company Ledgers AND External Bank/Payment Statements. They might be in separate sections or mixed.
    
    Processing Rules:
    1. **Identify Sections**: Look for headers like "Internal", "Ledger", "ERP", "日记账" for Internal. Look for "Bank", "Alipay", "Statement", "银行", "流水" for External.
    2. **Normalize Signs**: 
       - If there is a "Direction" column (Income/Expense), convert 'Amount' to signed number (+ for Income, - for Expense).
       - If 'Income' and 'Expense' are separate columns, consolidate into a single signed 'Amount'.
       - **Strictly enforce**: Money leaving the entity is Negative, Money entering is Positive.
    3. **Currency**: Detect 'CNY' or 'JPY'. Default to CNY if unknown.
    4. **Date**: YYYY-MM-DD format.

    Raw Data (first 30k chars):
    ${csvContent.substring(0, 30000)}

    Output JSON Structure:
    {
      "internal": [{ "date": "YYYY-MM-DD", "description": "...", "amount": 100.00, "currency": "CNY" }],
      "external": [{ "date": "YYYY-MM-DD", "description": "...", "amount": 100.00, "currency": "CNY" }]
    }
    
    Only return JSON.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            internal: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING },
                  description: { type: Type.STRING },
                  amount: { type: Type.NUMBER },
                  currency: { type: Type.STRING }
                }
              }
            },
            external: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING },
                  description: { type: Type.STRING },
                  amount: { type: Type.NUMBER },
                  currency: { type: Type.STRING }
                }
              }
            }
          }
        }
      }
    });

    if (response.text) {
      return JSON.parse(response.text) as AiParsedData;
    }
    return null;

  } catch (error) {
    console.error("AI Parsing failed:", error);
    return null;
  }
}

export const generateAuditReport = async (
  records: ReconciliationRecord[], 
  startDate: string,
  endDate: string
): Promise<string> => {
  if (!process.env.API_KEY) {
    return "API Key not found.";
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  // 1. Calculate Stats for the prompt
  const discrepancies = records.filter(r => r.status !== MatchStatus.MATCHED && r.status !== MatchStatus.MANY_TO_ONE && r.status !== MatchStatus.ONE_TO_MANY && r.status !== MatchStatus.EXPLAINABLE_DIFF);
  const explainable = records.filter(r => r.status === MatchStatus.EXPLAINABLE_DIFF);
  const matchedCount = records.length - discrepancies.length - explainable.length; // Pure matches + merged
  
  // Calculate Totals
  const totalCNYOut = records.reduce((acc, r) => {
    const tx = r.internalTx || r.externalTx;
    return (tx?.currency === 'CNY' && tx.amount < 0) ? acc + Math.abs(tx.amount) : acc;
  }, 0);
  const totalJPYOut = records.reduce((acc, r) => {
    const tx = r.internalTx || r.externalTx;
    return (tx?.currency === 'JPY' && tx.amount < 0) ? acc + Math.abs(tx.amount) : acc;
  }, 0);

  // Prepare data samples
  const highRiskData = discrepancies.slice(0, 40).map(r => ({
    date: r.date.toISOString().split('T')[0],
    type: r.status,
    internal: r.internalTx ? `${r.internalTx.description} (${r.internalTx.amount})` : '--',
    external: r.externalTx ? `${r.externalTx.description} (${r.externalTx.amount})` : '--',
    diff: r.diffAmount
  }));

  const explainableData = explainable.slice(0, 20).map(r => ({
    date: r.date.toISOString().split('T')[0],
    intAmt: r.internalTx?.amount,
    extAmt: r.externalTx?.amount,
    diff: r.diffAmount
  }));

  const passedSample = records.filter(r => r.status === MatchStatus.MATCHED).slice(0, 3).map(r => ({
     date: r.date.toISOString().split('T')[0],
     desc: r.internalTx?.description,
     amt: r.internalTx?.amount
  }));

  const prompt = `
    Role: Cross-Border E-commerce Senior Audit Agent (Python Code Interpreter Enabled).
    Objective: Generate a strict "Risk-Graded Audit Report" based on the reconciliation data provided.

    Context:
    The data has been processed using strict algorithmic logic (simulating Python pandas):
    1. Currencies (JPY/CNY) were isolated.
    2. Exact matches (Date +/-1, Amount Exact) are PASSED.
    3. Tolerance matches (Date +/-3, Diff < 5%) are FLAGGED as Explainable (Fees/FX).
    4. One-to-Many logic has been applied.

    Statistics:
    - Period: ${startDate} - ${endDate}
    - Total Outflow: CNY ${totalCNYOut.toFixed(2)} / JPY ${totalJPYOut.toFixed(2)}
    - Match Health: ${(matchedCount / records.length * 100).toFixed(1)}% Matched

    Data for Report:
    - High Risk Discrepancies: ${JSON.stringify(highRiskData)}
    - Needs Confirmation (Fees/FX): ${JSON.stringify(explainableData)}
    - Passed Sample: ${JSON.stringify(passedSample)}

    Output Format (Markdown, STRICT):

    ### 1. 📊 审计概览
    * **核对区间**：YYYY/MM/DD - YYYY/MM/DD
    * **资金池统计**：
        * CNY 总流出: ¥...
        * JPY 总流出: ¥...
    * **匹配进度**：共 ${records.length} 笔交易，其中 ${matchedCount} 笔已自动匹配 (健康度 XX%)

    ### 2. 🔴 高风险异常 (必须人工介入)
    *(Use the High Risk data. Sort by absolute difference descending. If list is empty, write "无高风险项")*
    | 类型 | 日期 | 内部账(摘要/金额) | 外部流水(摘要/金额) | 差额 | AI 建议 |
    | :--- | :--- | :--- | :--- | :--- | :--- |
    | [Type] | [Date] | ... | ... | ... | [Analysis: e.g., "Missing Internal Entry", "Severe Amount Mismatch"] |

    ### 3. 🟡 需确认项目 (手续费或汇率)
    *(Use the Explainable data. If empty, write "无")*
    | 日期 | 内部金额 | 外部金额 | 差额 (差额率%) | 原因推测 |
    | :--- | :--- | :--- | :--- | :--- |
    | [Date] | ... | ... | ... | 疑似平台扣点/汇率波动 |

    ### 4. ✅ 自动通过记录 (抽样 3 条)
    *(List the passed samples to prove logic works)*

    Tone: Professional, Objective, Precise. No fluff.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        temperature: 0.1, // Low temp for precision
      }
    });
    return response.text || "Report generation failed.";
  } catch (error) {
    console.error("Gemini Audit Report Failed", error);
    return "API Error during report generation.";
  }
};