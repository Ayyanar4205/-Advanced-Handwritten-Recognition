import React, { useState, useRef, useCallback, useEffect } from 'react';
import { 
  Upload, 
  Camera, 
  Pencil, 
  FileText, 
  Download, 
  Trash2, 
  Loader2, 
  Image as ImageIcon,
  Scan,
  CheckCircle2,
  Copy,
  Share2,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useDropzone } from 'react-dropzone';
import Webcam from 'react-webcam';
import confetti from 'canvas-confetti';
import { performOCR, analyzeImage, generateSpeech, getEducationalExplanation } from './services/geminiService';
import { downloadAsTxt, downloadAsPdf, downloadAsPpt } from './services/exportService';

type Tab = 'upload' | 'draw' | 'camera';

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('upload');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [educationalExplanation, setEducationalExplanation] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Drawing Canvas Refs
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  // Camera Refs
  const webcamRef = useRef<Webcam>(null);

  const handleReset = () => {
    setResult(null);
    setAnalysis(null);
    setEducationalExplanation(null);
    setPreview(null);
    setError(null);
    stopSpeaking();
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
  };

  const stopSpeaking = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setIsSpeaking(false);
  };

  const speakText = async (text: string) => {
    stopSpeaking();
    setIsSpeaking(true);
    try {
      const base64Audio = await generateSpeech(text);
      const audioUrl = `data:audio/mp3;base64,${base64Audio}`;
      const audio = new Audio(audioUrl);
      audioRef.current = audio;
      audio.onended = () => setIsSpeaking(false);
      audio.play();
    } catch (err: any) {
      console.error("Speech generation failed", err);
      setIsSpeaking(false);
    }
  };

  const handleVoiceExplanation = async () => {
    if (!result) return;
    if (isSpeaking) {
      stopSpeaking();
      return;
    }

    setIsGeneratingAudio(true);
    try {
      // Get educational explanation if not already generated
      let explanationToSpeak = educationalExplanation;
      if (!explanationToSpeak) {
        explanationToSpeak = await getEducationalExplanation(result);
        setEducationalExplanation(explanationToSpeak);
      }

      const fullText = `The detected text is: ${result}. Here is an explanation: ${explanationToSpeak}`;
      await speakText(fullText);
    } catch (err: any) {
      console.error("Speech generation failed", err);
      setError("Failed to generate audio explanation.");
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const processImage = async (base64Data: string, mimeType: string) => {
    setIsProcessing(true);
    setError(null);
    stopSpeaking();
    try {
      const [ocrResult, analysisResult] = await Promise.all([
        performOCR(base64Data, mimeType),
        analyzeImage(base64Data, mimeType)
      ]);
      setResult(ocrResult);
      setAnalysis(analysisResult);
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 }
      });

      // Automatically announce that processing is complete
      const autoAnnouncement = `Recognition complete. The extracted text is: ${ocrResult}. Click the mic button for a detailed explanation.`;
      await speakText(autoAnnouncement);
    } catch (err: any) {
      setError(err.message || "Failed to process image");
    } finally {
      setIsProcessing(false);
    }
  };

  // Dropzone setup
  const onDrop = useCallback((acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result as string;
        setPreview(base64);
        processImage(base64, file.type);
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/*': ['.jpeg', '.jpg', '.png', '.webp'],
      'application/pdf': ['.pdf']
    },
    multiple: false
  } as any);

  // Drawing Canvas Logic
  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = ('touches' in e) ? e.touches[0].clientX - rect.left : (e as React.MouseEvent).clientX - rect.left;
    const y = ('touches' in e) ? e.touches[0].clientY - rect.top : (e as React.MouseEvent).clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = ('touches' in e) ? e.touches[0].clientX - rect.left : (e as React.MouseEvent).clientX - rect.left;
    const y = ('touches' in e) ? e.touches[0].clientY - rect.top : (e as React.MouseEvent).clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const handleCanvasRecognize = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const base64 = canvas.toDataURL('image/png');
    setPreview(base64);
    processImage(base64, 'image/png');
  };

  // Camera Logic
  const capture = useCallback(() => {
    const imageSrc = webcamRef.current?.getScreenshot();
    if (imageSrc) {
      setPreview(imageSrc);
      processImage(imageSrc, 'image/jpeg');
    }
  }, [webcamRef]);

  const copyToClipboard = () => {
    if (result) {
      navigator.clipboard.writeText(result);
      // Could add a toast here
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1A1A] font-sans selection:bg-indigo-100">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-100 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600 p-2 rounded-xl shadow-lg shadow-indigo-200">
              <Scan className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-gray-900">
                INTELLIGENT <span className="text-indigo-600">OCR</span>
              </h1>
              <p className="text-[10px] uppercase tracking-[0.2em] font-semibold text-gray-400">
                Advanced Handwritten Recognition
              </p>
            </div>
          </div>
          
          <nav className="hidden md:flex items-center gap-1 bg-gray-100/50 p-1 rounded-full">
            {(['upload', 'draw', 'camera'] as Tab[]).map((tab) => (
              <button
                key={tab}
                onClick={() => { setActiveTab(tab); handleReset(); }}
                className={`px-6 py-2 rounded-full text-sm font-medium transition-all duration-200 ${
                  activeTab === tab 
                    ? 'bg-white text-indigo-600 shadow-sm' 
                    : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button 
              onClick={handleReset}
              className="p-2 text-gray-400 hover:text-red-500 transition-colors rounded-lg hover:bg-red-50"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-12">
        <div className="grid lg:grid-cols-2 gap-12 items-start">
          
          {/* Input Section */}
          <section className="space-y-8">
            <div className="space-y-2">
              <h2 className="text-3xl font-bold text-gray-900">
                {activeTab === 'upload' && 'Upload Document'}
                {activeTab === 'draw' && 'Handwritten Input'}
                {activeTab === 'camera' && 'Live Scanner'}
              </h2>
              <p className="text-gray-500 max-w-md">
                {activeTab === 'upload' && 'Upload images or PDFs to extract text and analyze content instantly.'}
                {activeTab === 'draw' && 'Draw characters or write notes on the canvas for AI recognition.'}
                {activeTab === 'camera' && 'Scan documents or handwritten notes directly using your webcam.'}
              </p>
            </div>

            <div className="bg-white rounded-3xl shadow-xl shadow-gray-200/50 border border-gray-100 overflow-hidden">
              <AnimatePresence mode="wait">
                {activeTab === 'upload' && (
                  <motion.div
                    key="upload"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className="p-8"
                  >
                    <div 
                      {...getRootProps()} 
                      className={`border-2 border-dashed rounded-2xl p-12 flex flex-col items-center justify-center gap-4 transition-all duration-300 cursor-pointer ${
                        isDragActive ? 'border-indigo-500 bg-indigo-50/50' : 'border-gray-200 hover:border-indigo-300 hover:bg-gray-50'
                      }`}
                    >
                      <input {...getInputProps()} />
                      <div className="bg-indigo-50 p-4 rounded-full">
                        <Upload className="w-8 h-8 text-indigo-600" />
                      </div>
                      <div className="text-center">
                        <p className="text-lg font-semibold text-gray-900">
                          {isDragActive ? 'Drop it here' : 'Click or drag file'}
                        </p>
                        <p className="text-sm text-gray-400 mt-1">
                          Supports JPG, PNG, WEBP, PDF
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'draw' && (
                  <motion.div
                    key="draw"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className="p-8 space-y-6"
                  >
                    <div className="relative bg-gray-50 rounded-2xl border border-gray-200 overflow-hidden aspect-video">
                      <canvas
                        ref={canvasRef}
                        width={800}
                        height={450}
                        onMouseDown={startDrawing}
                        onMouseMove={draw}
                        onMouseUp={stopDrawing}
                        onMouseLeave={stopDrawing}
                        onTouchStart={startDrawing}
                        onTouchMove={draw}
                        onTouchEnd={stopDrawing}
                        className="w-full h-full cursor-crosshair touch-none"
                      />
                      <div className="absolute bottom-4 right-4 flex gap-2">
                        <button 
                          onClick={() => {
                            const ctx = canvasRef.current?.getContext('2d');
                            ctx?.clearRect(0, 0, 800, 450);
                          }}
                          className="bg-white/90 backdrop-blur px-4 py-2 rounded-xl text-sm font-medium text-gray-600 shadow-sm hover:bg-white transition-colors"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    <button
                      onClick={handleCanvasRecognize}
                      disabled={isProcessing}
                      className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Pencil className="w-5 h-5" />}
                      Recognize Drawing
                    </button>
                  </motion.div>
                )}

                {activeTab === 'camera' && (
                  <motion.div
                    key="camera"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className="p-8 space-y-6"
                  >
                    <div className="relative rounded-2xl overflow-hidden aspect-video bg-black border border-gray-200">
                      <Webcam
                        {...({
                          audio: false,
                          ref: webcamRef,
                          screenshotFormat: "image/jpeg",
                          className: "w-full h-full object-cover",
                          videoConstraints: { facingMode: "environment" },
                          mirrored: false,
                          screenshotQuality: 1,
                          imageSmoothing: true,
                          disablePictureInPicture: true,
                          forceScreenshotSourceSize: false,
                          onUserMedia: () => {},
                          onUserMediaError: () => {}
                        } as any)}
                      />
                      <div className="absolute inset-0 border-2 border-white/20 pointer-events-none">
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 border-2 border-indigo-500 rounded-lg opacity-50" />
                      </div>
                    </div>
                    <button
                      onClick={capture}
                      disabled={isProcessing}
                      className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />}
                      Capture & Scan
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {error && (
              <div className="p-4 bg-red-50 border border-red-100 rounded-2xl text-red-600 text-sm font-medium">
                {error}
              </div>
            )}
          </section>

          {/* Result Section */}
          <section className="space-y-8 lg:sticky lg:top-32">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <FileText className="w-6 h-6 text-indigo-600" />
                Processing Results
              </h2>
              {result && (
                <div className="flex items-center gap-2">
                  <button 
                    onClick={handleVoiceExplanation}
                    disabled={isProcessing || isGeneratingAudio}
                    className={`p-2 transition-colors rounded-lg ${
                      isSpeaking 
                        ? 'text-indigo-600 bg-indigo-50 animate-pulse' 
                        : isGeneratingAudio
                        ? 'text-indigo-400'
                        : 'text-gray-400 hover:text-indigo-600 hover:bg-indigo-50'
                    }`}
                    title={isSpeaking ? "Stop Voice" : isGeneratingAudio ? "Generating..." : "Listen to Text"}
                  >
                    {isGeneratingAudio ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : isSpeaking ? (
                      <VolumeX className="w-5 h-5" />
                    ) : (
                      <Volume2 className="w-5 h-5" />
                    )}
                  </button>
                  <button 
                    onClick={copyToClipboard}
                    className="p-2 text-gray-400 hover:text-indigo-600 transition-colors rounded-lg hover:bg-indigo-50"
                    title="Copy to clipboard"
                  >
                    <Copy className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>

            <div className="bg-white rounded-3xl shadow-xl shadow-gray-200/50 border border-gray-100 min-h-[500px] flex flex-col">
              {!result && !isProcessing ? (
                <div className="flex-1 flex flex-col items-center justify-center p-12 text-center opacity-40 grayscale">
                  <div className="bg-gray-100 p-6 rounded-full mb-4">
                    <Loader2 className="w-12 h-12 text-gray-400" />
                  </div>
                  <p className="text-lg font-medium text-gray-500">Waiting for input...</p>
                  <p className="text-sm text-gray-400">Upload, draw, or scan to see results</p>
                </div>
              ) : (
                <div className="flex-1 flex flex-col p-6 space-y-6">
                  {/* Preview Thumbnail */}
                  {preview && (
                    <div className="relative w-24 h-24 rounded-xl overflow-hidden border border-gray-100 shadow-sm">
                      <img src={preview} alt="Preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      {isProcessing && (
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                          <Loader2 className="w-6 h-6 text-white animate-spin" />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Extracted Text */}
                  <div className="flex-1 space-y-4">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase tracking-widest font-bold text-gray-400">Extracted Text</label>
                      <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100 min-h-[150px] whitespace-pre-wrap text-gray-700 leading-relaxed font-mono text-sm">
                        {isProcessing ? (
                          <div className="flex items-center gap-2 text-indigo-600 animate-pulse">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            AI is reading...
                          </div>
                        ) : result}
                      </div>
                    </div>

                    {/* Image Analysis */}
                    {analysis && (
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase tracking-widest font-bold text-gray-400">Image Analysis</label>
                        <div className="p-4 bg-indigo-50/50 rounded-2xl border border-indigo-100 text-indigo-900 text-sm italic">
                          {analysis}
                        </div>
                      </div>
                    )}

                    {/* Educational Explanation */}
                    {educationalExplanation && (
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase tracking-widest font-bold text-gray-400">Educational Context</label>
                        <div className="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-100 text-emerald-900 text-sm">
                          {educationalExplanation}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Export Options */}
                  {result && !isProcessing && (
                    <div className="pt-6 border-t border-gray-100">
                      <div className="flex flex-wrap gap-3">
                        <button 
                          onClick={() => downloadAsTxt(result)}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-black transition-all"
                        >
                          <Download className="w-4 h-4" />
                          TXT
                        </button>
                        <button 
                          onClick={() => downloadAsPdf(result)}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-red-600 text-white rounded-xl text-sm font-bold hover:bg-red-700 transition-all"
                        >
                          <FileText className="w-4 h-4" />
                          PDF
                        </button>
                        <button 
                          onClick={() => downloadAsPpt(result)}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-orange-500 text-white rounded-xl text-sm font-bold hover:bg-orange-600 transition-all"
                        >
                          <ImageIcon className="w-4 h-4" />
                          PPT
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-6 py-12 border-t border-gray-100">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2 text-gray-400 text-sm">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            Powered by Gemini 3.1 AI Vision
          </div>
          <div className="flex items-center gap-6 text-sm font-medium text-gray-500">
            <a href="#" className="hover:text-indigo-600 transition-colors">Documentation</a>
            <a href="#" className="hover:text-indigo-600 transition-colors">Privacy Policy</a>
            <a href="#" className="hover:text-indigo-600 transition-colors">Support</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
