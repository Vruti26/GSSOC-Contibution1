
import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Upload, 
  Sparkles, 
  CheckCircle, 
  XCircle, 
  AlertTriangle, 
  Copy, 
  Check, 
  Settings, 
  RefreshCw, 
  Info,
  FileCheck
} from 'lucide-react';

// Gemini model name
const GEMINI_MODEL = "gemini-1.5-flash-latest";
// Standard API key placeholder (environment overrides this at runtime)
const apiKey = "";


export default function ATSOptimizer() {
  // Application State
  const [resumeText, setResumeText] = useState('');
  const [customKey, setCustomKey] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [pdfFileName, setPdfFileName] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [isPdfParsing, setIsPdfParsing] = useState(false);

  // ATS Output Results State
  const [analysisResult, setAnalysisResult] = useState(null);

  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.10.377/pdf.min.js';
    script.async = true;
    script.onload = () => {
      if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.10.377/pdf.worker.min.js`;
      }
    };
    document.body.appendChild(script);

    return () => {
      document.body.removeChild(script);
    };
  }, []);

  const parsePdf = async (file) => {
    if (!window.pdfjsLib) {
        setErrorMessage("PDF processing library is not loaded yet. Please try again in a few seconds.");
        return;
    }
    setIsPdfParsing(true);
    setErrorMessage(null);
    try {
        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const pdfData = new Uint8Array(event.target.result);
                const pdf = await window.pdfjsLib.getDocument({ data: pdfData }).promise;
                let text = '';
                for (let i = 1; i <= pdf.numPages; i++) {
                    const page = await pdf.getPage(i);
                    const content = await page.getTextContent();
                    text += content.items.map(item => item.str).join(' ') + '\\n';
                }
                setResumeText(text);
                setPdfFileName(file.name);
            } catch (error) {
                setErrorMessage(`Error parsing PDF: ${error.message}. Please try pasting the resume text manually.`);
            } finally {
                setIsPdfParsing(false);
            }
        };
        reader.onerror = () => {
            setErrorMessage("Failed to read the file.");
            setIsPdfParsing(false);
        };
        reader.readAsArrayBuffer(file);
    } catch (e) {
        setErrorMessage("Error setting up file reader.");
        setIsPdfParsing(false);
    }
}

  // Drag and Drop handlers
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type === "application/pdf" || file.name.endsWith('.pdf')) {
        parsePdf(file);
      } else {
        setErrorMessage("Please upload a valid PDF document.");
      }
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.type === "application/pdf" || file.name.endsWith('.pdf')) {
        parsePdf(file);
      } else {
        setErrorMessage("Please upload a valid PDF document.");
      }
    }
  };

  const fetchWithBackoff = async (url, options, retries = 5, delay = 1000) => {
    try {
      const response = await fetch(url, options);
      if (!response.ok) {
        if (response.status === 429 && retries > 0) {
          await new Promise(resolve => setTimeout(resolve, delay));
          return fetchWithBackoff(url, options, retries - 1, delay * 2);
        }
        throw new Error(`API returned HTTP Status ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      if (retries > 0) {
        await new Promise(resolve => setTimeout(resolve, delay));
        return fetchWithBackoff(url, options, retries - 1, delay * 2);
      }
      throw error;
    }
  };

  const handleGenerateSuggestions = async () => {
    if (!resumeText.trim()) {
      setErrorMessage("Please upload or paste your resume content to get suggestions.");
      return;
    }

    setIsAnalyzing(true);
    setErrorMessage(null);

    const activeKey = customKey.trim() || apiKey;

    if (!activeKey) {
        setErrorMessage("API Key is missing. Please add a key in the settings to use the live analysis.");
        setIsAnalyzing(false);
        return;
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${activeKey}`;

    const systemPrompt = `You are a world-class resume writing expert and career coach. Your task is to analyze the provided resume and transform it into a perfect, top-tier document that would score 100/100 for roles in its field. Identify the professional field, critique the resume, and provide exhaustive suggestions to make it perfect.

Analyze the resume and provide the output in a single valid JSON object, enclosed in a markdown code block like \`\`\`json ... \`\`\`.

The JSON object must contain the following keys:
- "overall_score": An integer score from 0-100 for the original resume.
- "identified_field": A string identifying the professional field (e.g., "Software Engineering").
- "general_critique": A string with a brief overview of the resume's strengths and weaknesses.
- "comprehensive_suggestions": An array of objects, where each object has "category", "issue", "suggestion", and "reason" strings.
- "optimized_keywords": An array of strings with essential keywords for the identified field.
- "rewritten_resume": A single string containing the complete, rewritten, 100% optimized resume.`;

    const requestPayload = {
      contents: [{
        parts: [{ text: `${systemPrompt}\\n\\nRESUME:\\n${resumeText}` }]
      }],
    };

    try {
      const data = await fetchWithBackoff(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestPayload)
      });

      const textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (textResponse) {
        const jsonMatch = textResponse.match(/\\\`\\`\\`json\\n([\\s\\S]*?)\\n\\`\\`\\`/);
        if (jsonMatch && jsonMatch[1]) {
            try {
                const parsedJson = JSON.parse(jsonMatch[1]);
                setAnalysisResult(parsedJson);
            } catch (e) {
                throw new Error("Could not parse JSON from the markdown block in Gemini's response.");
            }
        } else {
            try {
              const parsedJson = JSON.parse(textResponse);
              setAnalysisResult(parsedJson);
            } catch (e) {
              throw new Error("Could not parse a valid JSON analysis from Gemini's response. The response was not in the expected format.");
            }
        }
      } else {
        if (data && data.promptFeedback && data.promptFeedback.blockReason){
             throw new Error(`Request was blocked. Reason: ${data.promptFeedback.blockReason}. This can happen due to safety settings.`);
        }
        throw new Error("Could not extract a valid analysis from Gemini. The response was empty.");
      }
    } catch (err) {
      setErrorMessage(`API Error: ${err.message}. Please verify your API key and ensure the 'generativelanguage.googleapis.com' API is enabled in your Google Cloud project.`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const copyToClipboard = (text, index) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    });
  };

  const resetAll = () => {
    setResumeText('');
    setPdfFileName('');
    setAnalysisResult(null);
    setErrorMessage(null);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between">
      
      <header className="border-b border-slate-900 bg-slate-900/60 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/10 rounded-lg border border-indigo-500/30">
              <FileCheck className="w-6 h-6 text-indigo-400 animate-pulse" />
            </div>
            <h1 className="text-lg font-bold tracking-tight text-white">ATS Maximizer</h1>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 w-full flex-grow flex flex-col gap-6">

        {errorMessage && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 flex items-start gap-3 text-red-400 text-sm">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div><span className="font-semibold">Error:</span> {errorMessage}</div>
          </div>
        )}

        {!analysisResult ? (
          <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-6 max-w-3xl mx-auto w-full">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-white flex items-center gap-2"><FileText className="w-5 h-5 text-indigo-400" /><span>Upload Your Resume</span></h2>
              <span className="text-xs text-slate-500">PDF or Text</span>
            </div>

            <div onDragEnter={handleDrag} onDragOver={handleDrag} onDragLeave={handleDrag} onDrop={handleDrop} className={`border-2 border-dashed rounded-xl p-6 text-center transition mb-4 cursor-pointer relative ${dragActive ? "border-indigo-500 bg-indigo-500/5" : "border-slate-800 hover:border-slate-700 bg-slate-950/40"}`}>
              <input type="file" id="resumeFileInput" className="hidden" accept=".pdf" onChange={handleFileChange} />
              <label htmlFor="resumeFileInput" className="cursor-pointer block">
                <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm text-slate-300 font-medium">{isPdfParsing ? "Parsing PDF..." : pdfFileName ? `Selected: ${pdfFileName}` : "Drag & drop resume PDF or click to browse"}</p>
                <p className="text-xs text-slate-500 mt-1">Your resume will be analyzed to provide suggestions for a 100% ATS score.</p>
              </label>
            </div>

            <textarea 
              className="w-full h-40 bg-slate-950/60 border border-slate-800 rounded-xl p-3 text-sm text-slate-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500 font-mono transition mb-4"
              placeholder="Or paste your resume text here..."
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              disabled={isPdfParsing}
            />
            
            <div className="border-t border-slate-900 pt-4">
                <div className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer mb-2">
                  <Settings className="w-4 h-4 text-slate-500" />
                  <span className="font-semibold">API Key Configuration:</span>
                </div>
                <input 
                  type="password"
                  className="w-full bg-slate-950/40 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-400 placeholder-slate-600 focus:outline-none focus:border-indigo-500 mb-4"
                  placeholder="Enter your Gemini API Key here"
                  value={customKey}
                  onChange={(e) => setCustomKey(e.target.value)}
                />
            </div>

            <button onClick={handleGenerateSuggestions} disabled={isAnalyzing} className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold rounded-xl transition shadow-lg shadow-indigo-950/40 flex items-center justify-center gap-2">
              {isAnalyzing ? <><RefreshCw className="w-5 h-5 animate-spin" /><span>Analyzing...</span></> : <><Sparkles className="w-5 h-5" /><span>Generate 100% ATS Suggestions</span></>}
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row items-center justify-between gap-4 bg-slate-900/40 border border-slate-900 p-6 rounded-2xl">
              <h2 className="text-xl font-extrabold text-white">ATS Maximizer Report for a {analysisResult.identified_field}</h2>
              <button onClick={resetAll} className="px-4 py-2 text-xs font-semibold bg-slate-950 border border-slate-800 hover:bg-slate-900 rounded-xl text-slate-300 transition flex items-center gap-1.5"><RefreshCw className="w-4 h-4" /><span>Analyze New Resume</span></button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <div className="lg:col-span-1 space-y-6">
                <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-6 text-center">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">Current Resume Score</h3>
                  <div className="relative w-40 h-40 mx-auto flex items-center justify-center mb-4">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle cx="80" cy="80" r="70" stroke="rgba(30, 41, 59, 0.5)" strokeWidth="12" fill="transparent" />
                      <circle cx="80" cy="80" r="70" stroke={analysisResult.overall_score >= 85 ? "#10b981" : analysisResult.overall_score >= 60 ? "#f59e0b" : "#ef4444"} strokeWidth="12" fill="transparent" strokeDasharray="440" strokeDashoffset={440 - (440 * analysisResult.overall_score) / 100} className="transition-all duration-1000 ease-out"/>
                    </svg>
                    <div className="absolute flex flex-col items-center">
                      <span className="text-4xl font-extrabold text-white">{analysisResult.overall_score}%</span>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 mt-1">Score</span>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-950 rounded-full border border-slate-800 text-xs">
                     {analysisResult.overall_score >= 85 ? <><CheckCircle className="w-4 h-4 text-emerald-400" /><span className="text-emerald-400 font-semibold">Excellent</span></> : analysisResult.overall_score >= 60 ? <><AlertTriangle className="w-4 h-4 text-amber-400" /><span className="text-amber-400 font-semibold">Needs Improvement</span></> : <><XCircle className="w-4 h-4 text-red-400" /><span className="text-red-400 font-semibold">Major Overhaul Needed</span></>}
                  </div>
                </div>

                <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-6">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">General Critique</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">{analysisResult.general_ critique}</p>
                </div>

                <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-6">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Optimized Keywords</h3>
                    <div className="flex flex-wrap gap-1.5">
                        {analysisResult.optimized_keywords.map((skill, idx) => (
                          <span key={idx} className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 bg-emerald-500/5 border border-emerald-500/20 text-emerald-400 rounded-md"><Sparkles className="w-3 h-3" /><span>{skill}</span></span>
                        ))}
                    </div>
                </div>
              </div>

              <div className="lg:col-span-2 space-y-6">
                <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-6">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">Comprehensive Suggestions to reach 100%</h3>
                    <div className="space-y-4">
                      {analysisResult.comprehensive_suggestions.map((item, index) => (
                        <div key={index} className="bg-slate-950 border border-slate-900 rounded-xl p-4">
                           <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded mb-2 inline-block">{item.category}</span>
                           <p className="text-sm font-semibold text-white mb-1">{item.issue}</p>
                           <p className="text-xs text-slate-300 mb-2">{item.suggestion}</p>
                           <div className="flex items-start gap-2 text-[11px] text-slate-400 italic">
                            <Info className="w-3.5 h-3.5 text-indigo-400 mt-0.5 flex-shrink-0" />
                            <span><strong>Reasoning:</strong> {item.reason}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                </div>
              </div>
            </div>

            <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-bold text-white">Your 100% Optimized Resume</h3>
                    <button onClick={() => copyToClipboard(analysisResult.rewritten_resume, 'rewritten')} className="text-xs p-2 bg-slate-950 border border-slate-800 hover:border-indigo-500 rounded text-slate-400 hover:text-white transition flex items-center gap-1.5">
                        {copiedIndex === 'rewritten' ? <><Check className="w-4 h-4 text-emerald-400" /><span>Copied!</span></> : <><Copy className="w-4 h-4" /><span>Copy Resume</span></>}
                    </button>
                </div>
                <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-300 font-mono whitespace-pre-wrap">{analysisResult.rewritten_resume}</div>
            </div>
          </div>
        )}

      </main>

      <footer className="border-t border-slate-900 py-4 px-6 text-center text-xs text-slate-600 bg-slate-950">
        ATS Maximizer — Built with the Gemini API.
      </footer>

    </div>
  );
}
