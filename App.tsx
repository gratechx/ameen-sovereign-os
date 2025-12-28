
import React, { useState, useEffect, useRef, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import { 
  Send, Brain, MessageSquare, Shield, 
  Menu, Zap, Lock, Radio, Volume2, X, SlidersHorizontal, HelpCircle, Paperclip, ChevronRight, Mic, MicOff, Trash2, Waves
} from 'lucide-react';
import { Message, SystemState } from './types';
import { 
  sendMessageToGemini, 
  initializeGemini, 
  connectLive, 
  createAudioBlob, 
  decode, 
  decodeAudioData 
} from './services/geminiService';
import BrainVisualizer from './components/BrainVisualizer';
import TypewriterText from './components/TypewriterText';
import { SYSTEM_NAME, TESTING_GUIDE, PRIVACY_POLICY } from './constants';

const App: React.FC = () => {
  const [systemState, setSystemState] = useState<SystemState>(SystemState.IDLE);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth >= 1024);
  const [phase, setPhase] = useState<'idle' | 'receiving' | 'thinking' | 'responding'>('idle');
  
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  
  const [memorySession, setMemorySession] = useState(true);
  const [memoryPrefs, setMemoryPrefs] = useState(true);
  const [memoryPath, setMemoryPath] = useState(false);

  const [liveTranscript, setLiveTranscript] = useState<{user: string, ai: string}>({user: '', ai: ''});
  const [vadSensitivity, setVadSensitivity] = useState(75); 
  const [callDuration, setCallDuration] = useState(0);
  const [isConnected, setIsConnected] = useState(false);

  // Audio Refs
  const audioContextInRef = useRef<AudioContext | null>(null);
  const audioContextOutRef = useRef<AudioContext | null>(null);
  const liveSessionRef = useRef<any>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const micStreamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const currentInputTransRef = useRef('');
  const currentOutputTransRef = useRef('');

  useEffect(() => {
    initializeGemini();
    const welcomeMsg: Message = {
      id: 'welcome',
      role: 'model',
      content: `حياك الله.. أنا البروفيسور **أمين**، مستشارك النفسي ورفيقك الرقمي. 👋\n\nتعتبر هذه المساحة عيادتك الخاصة والآمنة. خذ راحتك، فضفض لي باللي في خاطرك، أو اسألني عن أي شيء يشغل بالك. أنا هنا لأسمعك بقلب مفتوح وعقل خبير.\n\nوش اللي يدور في بالك اليوم؟`,
      timestamp: new Date()
    };
    
    const savedMessages = localStorage.getItem('ameen_messages');
    if (savedMessages) {
      try {
        const parsed = JSON.parse(savedMessages);
        setMessages(parsed.map((m: any) => ({ ...m, timestamp: new Date(m.timestamp) })));
      } catch (e) {
        setMessages([welcomeMsg]);
      }
    } else {
      setMessages([welcomeMsg]);
    }

    const handleResize = () => {
      if (window.innerWidth < 1024) setIsSidebarOpen(false);
      else setIsSidebarOpen(true);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (messages.length > 0) {
      localStorage.setItem('ameen_messages', JSON.stringify(messages));
    }
  }, [messages]);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: 'smooth'
      });
    }
  }, [messages, phase, isLiveMode]);

  const stopLiveSession = useCallback(() => {
    if (liveSessionRef.current) {
      liveSessionRef.current.then((session: any) => session.close());
      liveSessionRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach(track => track.stop());
      micStreamRef.current = null;
    }
    if (audioContextInRef.current) { audioContextInRef.current.close().catch(() => {}); audioContextInRef.current = null; }
    if (audioContextOutRef.current) { audioContextOutRef.current.close().catch(() => {}); audioContextOutRef.current = null; }
    
    sourcesRef.current.forEach(source => { try { source.stop(); } catch(e) {} });
    sourcesRef.current.clear();
    
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    
    setIsConnected(false);
    setPhase('idle');
    setSystemState(SystemState.IDLE);
    setCallDuration(0);
    setLiveTranscript({user: '', ai: ''});
    currentInputTransRef.current = '';
    currentOutputTransRef.current = '';
    nextStartTimeRef.current = 0;
  }, []);

  const startLiveSession = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      
      const audioCtxIn = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const audioCtxOut = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      
      audioContextInRef.current = audioCtxIn;
      audioContextOutRef.current = audioCtxOut;
      
      timerRef.current = window.setInterval(() => setCallDuration(prev => prev + 1), 1000);

      const sessionPromise = connectLive({
        onopen: () => {
          setIsConnected(true);
          const source = audioCtxIn.createMediaStreamSource(stream);
          const scriptProcessor = audioCtxIn.createScriptProcessor(4096, 1, 1);
          
          scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
            if (isMuted) return;
            const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
            const pcmBlob = createAudioBlob(inputData);
            
            sessionPromise.then(session => {
              session.sendRealtimeInput({ media: pcmBlob });
            });
          };
          
          source.connect(scriptProcessor);
          scriptProcessor.connect(audioCtxIn.destination);
        },
        onmessage: async (msg) => {
          // 1. Handle Audio Output (The AI Speaking)
          const base64Audio = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
          if (base64Audio) {
            const ctx = audioContextOutRef.current;
            if (!ctx) return;
            
            // Sync current scheduling time with context time
            nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
            
            const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, 24000, 1);
            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(ctx.destination);
            
            source.addEventListener('ended', () => {
              sourcesRef.current.delete(source);
              if (sourcesRef.current.size === 0) setPhase('idle');
            });

            source.start(nextStartTimeRef.current);
            nextStartTimeRef.current += audioBuffer.duration;
            sourcesRef.current.add(source);
            setPhase('responding');
          }

          // 2. Handle Interruption
          if (msg.serverContent?.interrupted) {
            sourcesRef.current.forEach(s => { try { s.stop(); } catch(e) {} });
            sourcesRef.current.clear();
            nextStartTimeRef.current = 0;
            setPhase('idle');
            setLiveTranscript(prev => ({ ...prev, ai: '...أسمعك، تفضل فضفض...' }));
          }

          // 3. Handle Transcriptions
          if (msg.serverContent?.inputAudioTranscription) {
            currentInputTransRef.current += msg.serverContent.inputAudioTranscription.text;
            setLiveTranscript(prev => ({ ...prev, user: currentInputTransRef.current }));
          }

          if (msg.serverContent?.outputAudioTranscription) {
            currentOutputTransRef.current += msg.serverContent.outputAudioTranscription.text;
            setLiveTranscript(prev => ({ ...prev, ai: currentOutputTransRef.current }));
          }

          // 4. Handle Turn Completion (Commit to Chat History)
          if (msg.serverContent?.turnComplete) {
            if (currentInputTransRef.current || currentOutputTransRef.current) {
               setMessages(prev => [...prev, 
                 { id: Date.now().toString(), role: 'user', content: currentInputTransRef.current, timestamp: new Date() },
                 { id: (Date.now()+1).toString(), role: 'model', content: currentOutputTransRef.current, timestamp: new Date() }
               ].filter(m => m.content.trim()));
            }
            currentInputTransRef.current = '';
            currentOutputTransRef.current = '';
          }
        },
        onerror: (e) => {
          console.error("Live Mode Error:", e);
          setIsLiveMode(false);
        },
        onclose: () => {
          setIsLiveMode(false);
        }
      });
      liveSessionRef.current = sessionPromise;
    } catch (err) {
      console.error("Mic access denied or error:", err);
      setIsLiveMode(false);
    }
  };

  useEffect(() => {
    if (isLiveMode) startLiveSession();
    else stopLiveSession();
    return () => stopLiveSession();
  }, [isLiveMode]);

  const handleSendText = async () => {
    if (!inputText.trim() || phase !== 'idle') return;
    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: inputText, timestamp: new Date() };
    setMessages(prev => [...prev, userMsg]);
    const input = inputText;
    setInputText('');
    setPhase('receiving');
    setSystemState(SystemState.ANALYZING);
    try {
      const response = await sendMessageToGemini(input);
      setPhase('responding');
      setMessages(prev => [...prev, { id: Date.now().toString(), role: 'model', content: response, timestamp: new Date() }]);
    } catch (err) {
      console.error(err);
    } finally {
      setPhase('idle');
      setSystemState(SystemState.IDLE);
    }
  };

  const clearChat = () => {
    if (confirm("هل تريد مسح سجل الجلسة؟ (سيتم حذف البيانات نهائياً حفاظاً على خصوصيتك)")) {
      setMessages([]);
      localStorage.removeItem('ameen_messages');
    }
  };

  return (
    <div className="flex h-full w-full bg-sov-dark text-gray-200 overflow-hidden font-sans rtl selection:bg-sov-accent/30">
      
      {isSidebarOpen && window.innerWidth < 1024 && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-[45] lg:hidden" onClick={() => setIsSidebarOpen(false)}></div>
      )}

      <aside className={`transition-all duration-500 fixed lg:relative inset-y-0 right-0 z-50 flex flex-col glass-panel shadow-2xl ${isSidebarOpen ? 'w-[280px] translate-x-0' : 'w-0 translate-x-full lg:translate-x-0 lg:w-0 overflow-hidden opacity-0'}`}>
        <div className="p-5 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-sov-accent to-sov-glow rounded-xl flex items-center justify-center text-white shadow-lg">
              <Brain size={22} />
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-base tracking-tight text-white leading-none">البروفيسور أمين</span>
              <span className="text-[9px] text-sov-accent font-black tracking-widest uppercase opacity-60 mt-1">Sovereign AI</span>
            </div>
          </div>
          <button onClick={() => setIsSidebarOpen(false)} className="p-2 hover:bg-white/5 rounded-full transition-all"><ChevronRight size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-6 space-y-10 scrollbar-hide">
          <BrainVisualizer state={systemState} phase={phase} />

          <div className="space-y-4">
            <h5 className="text-[10px] font-black text-gray-500 tracking-[0.2em] uppercase px-1">الذاكرة الاستشارية</h5>
            {[
              { id: 'session', label: 'سياق الجلسة', active: memorySession },
              { id: 'prefs', label: 'السمات الشخصية', active: memoryPrefs },
              { id: 'path', label: 'المسار العلاجي', active: memoryPath }
            ].map(m => (
              <div key={m.id} className="group flex items-center justify-between p-3.5 rounded-xl bg-white/[0.02] border border-white/5 transition-all hover:bg-white/[0.05]">
                <span className="text-xs text-gray-400 group-hover:text-white">{m.label}</span>
                <button 
                  onClick={() => {
                    if (m.id === 'session') setMemorySession(!memorySession);
                    if (m.id === 'prefs') setMemoryPrefs(!memoryPrefs);
                    if (m.id === 'path') setMemoryPath(!memoryPath);
                  }}
                  className={`w-9 h-4.5 rounded-full transition-all relative ${m.active ? 'bg-sov-accent' : 'bg-gray-800'}`}
                >
                  <div className={`absolute top-0.5 w-3.5 h-3.5 bg-white rounded-full transition-all ${m.active ? 'left-5' : 'left-0.5'}`}></div>
                </button>
              </div>
            ))}
          </div>

          <nav className="space-y-2">
            <h5 className="text-[10px] font-black text-gray-500 tracking-[0.2em] uppercase px-1">القنوات</h5>
            <button onClick={() => setIsLiveMode(false)} className={`w-full p-3.5 rounded-xl flex items-center gap-3 text-sm transition-all ${!isLiveMode ? 'bg-sov-accent/10 text-sov-accent border border-sov-accent/20' : 'text-gray-500 hover:bg-white/5'}`}>
              <MessageSquare size={16} /> العيادة النصية
            </button>
            <button onClick={() => setIsLiveMode(true)} className={`w-full p-3.5 rounded-xl flex items-center gap-3 text-sm transition-all ${isLiveMode ? 'bg-sov-glow/10 text-sov-glow border border-sov-glow/20' : 'text-gray-500 hover:bg-white/5'}`}>
              <Volume2 size={16} /> الجلسة الصوتية
            </button>
          </nav>
        </div>

        <div className="p-6 border-t border-white/5 bg-black/20 text-center">
          <button onClick={clearChat} className="w-full py-3 rounded-xl bg-sov-surface border border-white/10 text-[10px] font-black text-gray-500 hover:text-red-400 transition-all uppercase flex items-center justify-center gap-2">
            <Trash2 size={12} /> مسح السجل
          </button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col h-full relative overflow-hidden">
        <header className="h-16 md:h-20 border-b border-white/5 flex items-center justify-between px-6 md:px-10 shrink-0 glass-panel z-40">
          <div className="flex items-center gap-4">
            {!isSidebarOpen && (
              <button onClick={() => setIsSidebarOpen(true)} className="p-2 hover:bg-white/10 rounded-xl border border-white/10 transition-all">
                <Menu size={20} />
              </button>
            )}
            <div className="flex flex-col">
              <span className="text-lg font-black text-white leading-none">{SYSTEM_NAME}</span>
              <div className="flex items-center gap-2 mt-1">
                <div className={`w-1.5 h-1.5 rounded-full ${isConnected || phase !== 'idle' ? 'bg-green-500 animate-pulse' : 'bg-gray-700'}`}></div>
                <span className="text-[9px] text-gray-500 font-mono tracking-widest uppercase">اتصال سيادي آمن</span>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <button onClick={() => setIsGuideOpen(true)} className="p-2 text-gray-500 hover:text-white transition-all"><HelpCircle size={20} /></button>
            <button 
              onClick={() => setIsPrivacyOpen(true)} 
              className="p-2 text-gray-500 hover:text-sov-accent transition-all"
            >
              <Shield size={20} />
            </button>
          </div>
        </header>

        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-4 md:px-0 py-6 md:py-10 space-y-6 md:space-y-8 scrollbar-hide relative z-10">
          <div className="max-w-4xl mx-auto w-full space-y-6 md:space-y-8">
            {isLiveMode && (
               <div className="absolute inset-0 z-[100] flex flex-col items-center justify-center bg-sov-dark/95 backdrop-blur-xl p-6 text-center animate-in fade-in duration-500">
                  <div className="w-full max-w-lg space-y-12">
                    <div className="space-y-4">
                      <div className="text-sov-glow font-black text-xs uppercase tracking-[0.3em]">جلسة استماع حية</div>
                      <div className="text-5xl md:text-7xl font-mono text-white font-black">{formatDuration(callDuration)}</div>
                    </div>

                    <div className="relative flex items-center justify-center">
                        <div className={`absolute inset-0 rounded-full bg-sov-glow/20 blur-2xl transition-all duration-1000 ${phase === 'responding' ? 'scale-150 opacity-40' : 'scale-100 opacity-0'}`}></div>
                        <div className={`w-40 h-40 md:w-56 md:h-56 mx-auto rounded-full bg-gradient-to-br from-sov-glow to-sov-accent flex items-center justify-center shadow-[0_0_50px_rgba(138,43,226,0.2)] border border-white/10 transition-transform duration-700 z-10 ${phase === 'responding' ? 'scale-110' : 'scale-100'}`}>
                          {isMuted ? <MicOff size={40} className="text-white/40" /> : <Radio size={40} className={`text-white ${phase === 'responding' ? 'animate-pulse' : ''}`} />}
                        </div>
                        {phase === 'responding' && (
                            <div className="absolute -bottom-10 flex gap-1 items-center animate-pulse">
                                {[...Array(5)].map((_, i) => (
                                    <div key={i} className="w-1 bg-sov-accent rounded-full animate-grow" style={{ height: `${Math.random() * 40 + 10}px`, animationDelay: `${i * 0.1}s` }}></div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="space-y-6 text-right">
                      {liveTranscript.user && (
                        <div className="p-4 bg-white/[0.03] border border-white/5 rounded-2xl text-gray-300 text-sm italic">
                          {liveTranscript.user}
                        </div>
                      )}
                      <div className="p-5 bg-sov-glow/5 border border-sov-glow/10 rounded-2xl text-white text-lg min-h-[80px] flex items-center justify-center text-center leading-relaxed">
                        {liveTranscript.ai || (phase === 'responding' ? 'أسمعك بوضوح، لحظة أحاول فهم مشاعرك...' : 'تفضل يا عزيزي، أنا كلي آذان صاغية لما في خاطرك...')}
                      </div>
                    </div>

                    <div className="flex items-center justify-center gap-6">
                      <button onClick={() => setIsMuted(!isMuted)} className={`p-5 rounded-full transition-all shadow-xl ${isMuted ? 'bg-red-500' : 'bg-white/5 hover:bg-white/10 border border-white/10'}`}>
                        {isMuted ? <MicOff size={24} /> : <Mic size={24} />}
                      </button>
                      <button onClick={() => setIsLiveMode(false)} className="px-12 py-5 bg-red-600 hover:bg-red-700 text-white rounded-full font-black uppercase text-xs tracking-widest transition-all shadow-2xl hover:scale-105 active:scale-95">
                        إنهاء الجلسة
                      </button>
                      <button onClick={() => setIsSettingsOpen(true)} className="p-5 bg-white/5 hover:bg-white/10 rounded-full border border-white/10 shadow-xl">
                        <SlidersHorizontal size={24} />
                      </button>
                    </div>
                  </div>
               </div>
            )}

            {!isLiveMode && messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-4 duration-500`}>
                <div className={`p-5 md:p-7 rounded-2xl md:rounded-3xl shadow-xl relative max-w-[90%] md:max-w-[80%] ${m.role === 'user' ? 'chat-bubble-user text-white rounded-tr-none' : 'chat-bubble-model text-gray-200 rounded-tl-none'}`}>
                  <div className="text-base md:text-lg leading-relaxed text-right">
                    {m.role === 'user' ? <p className="m-0 whitespace-pre-wrap">{m.content}</p> : <TypewriterText content={m.content} />}
                  </div>
                  <div className={`text-[8px] mt-3 opacity-30 font-mono tracking-widest ${m.role === 'user' ? 'text-right' : 'text-left'}`}>
                    {m.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </div>
            ))}

            {!isLiveMode && phase !== 'idle' && phase !== 'responding' && (
              <div className="flex justify-start">
                <div className="bg-sov-surface/60 border border-white/10 p-4 rounded-2xl flex items-center gap-4 shadow-lg backdrop-blur-xl">
                  <div className="flex gap-1.5">
                    <div className="w-2 h-2 bg-sov-accent rounded-full animate-bounce"></div>
                    <div className="w-2 h-2 bg-sov-glow rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                    <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                  </div>
                  <span className="text-[10px] font-black text-sov-accent tracking-widest uppercase italic">أتدبر فيما قلته...</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {!isLiveMode && (
          <div className="p-4 md:p-8 shrink-0 bg-gradient-to-t from-sov-dark to-transparent z-40">
            <div className="max-w-4xl mx-auto relative group">
              <div className="relative flex items-end gap-2 p-3 bg-sov-surface/90 backdrop-blur-2xl rounded-2xl md:rounded-[2rem] border border-white/10 focus-within:border-sov-accent/40 transition-all shadow-2xl">
                
                <div className="flex items-center gap-1 px-1">
                  <input type="file" ref={fileInputRef} className="hidden" multiple />
                  <button onClick={() => fileInputRef.current?.click()} className="p-2.5 text-gray-500 hover:text-sov-accent transition-all" title="إرفاق">
                    <Paperclip size={20} />
                  </button>
                </div>

                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="فضفض لي، أنا أسمعك..."
                  rows={1}
                  className="flex-1 bg-transparent px-3 py-2.5 outline-none resize-none text-base md:text-lg text-white placeholder:text-gray-700 max-h-40 overflow-y-auto scrollbar-hide font-light"
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendText(); } }}
                />

                <div className="flex items-center gap-2 p-1">
                   <button 
                    onClick={handleSendText} 
                    disabled={!inputText.trim() || phase !== 'idle'} 
                    className="p-3.5 bg-sov-accent text-white rounded-xl hover:scale-105 active:scale-95 transition-all shadow-lg disabled:opacity-20 group"
                  >
                    <Send size={20} className="group-hover:-translate-x-0.5 transition-transform" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {isSettingsOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-sov-dark/90 backdrop-blur-xl animate-in fade-in duration-300">
             <div className="max-w-md w-full bg-sov-surface border border-white/10 rounded-3xl p-8 shadow-2xl space-y-8 animate-in zoom-in-95">
                <div className="flex items-center justify-between">
                   <h3 className="text-xl font-bold flex items-center gap-3"><SlidersHorizontal size={20} /> إعدادات الجلسة</h3>
                   <button onClick={() => setIsSettingsOpen(false)} className="p-2 hover:bg-white/5 rounded-full"><X size={22} /></button>
                </div>
                <div className="space-y-8">
                   <div className="space-y-4">
                      <div className="flex justify-between text-[11px] font-black uppercase text-gray-500">
                        <span>حساسية الميكروفون</span>
                        <span className="text-sov-accent">{vadSensitivity}%</span>
                      </div>
                      <input type="range" min="0" max="100" value={vadSensitivity} onChange={(e) => setVadSensitivity(parseInt(e.target.value))} className="w-full h-2 bg-white/10 rounded-full appearance-none cursor-pointer accent-sov-accent" />
                   </div>
                </div>
                <button onClick={() => setIsSettingsOpen(false)} className="w-full py-4 bg-sov-accent text-white rounded-xl font-bold uppercase text-xs">تأكيد</button>
             </div>
          </div>
        )}

        {isPrivacyOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-sov-dark/90 backdrop-blur-xl animate-in fade-in">
             <div className="max-w-2xl w-full bg-sov-surface border border-white/10 rounded-3xl p-8 shadow-2xl space-y-8 max-h-[85vh] overflow-y-auto scrollbar-hide">
                <div className="flex items-center justify-between border-b border-white/5 pb-6">
                   <h3 className="text-xl font-bold flex items-center gap-4 text-sov-accent"><Shield size={24} /> الخصوصية والسرية</h3>
                   <button onClick={() => setIsPrivacyOpen(false)} className="p-2 hover:bg-white/5 rounded-full"><X size={24} /></button>
                </div>
                <div className="prose prose-invert prose-sm text-right leading-relaxed text-gray-300">
                   <ReactMarkdown>{PRIVACY_POLICY}</ReactMarkdown>
                </div>
             </div>
          </div>
        )}

        {isGuideOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-sov-dark/90 backdrop-blur-xl animate-in fade-in">
             <div className="max-w-xl w-full bg-sov-surface border border-white/10 rounded-3xl p-8 shadow-2xl space-y-8">
                <div className="flex items-center justify-between border-b border-white/5 pb-6">
                   <h3 className="text-xl font-bold flex items-center gap-4 text-sov-glow"><HelpCircle size={24} /> كيف يعمل "أمين"؟</h3>
                   <button onClick={() => setIsGuideOpen(false)} className="p-2 hover:bg-white/5 rounded-full"><X size={24} /></button>
                </div>
                <div className="prose prose-invert prose-sm text-right leading-relaxed">
                   <ReactMarkdown>{TESTING_GUIDE}</ReactMarkdown>
                </div>
                <button onClick={() => setIsGuideOpen(false)} className="w-full py-4 bg-sov-glow text-white rounded-xl font-bold uppercase text-xs">أنا مستعد</button>
             </div>
          </div>
        )}
      </main>

      <style>{`
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
        @keyframes grow {
            0%, 100% { transform: scaleY(0.5); }
            50% { transform: scaleY(1); }
        }
        .animate-grow {
            animation: grow 0.8s ease-in-out infinite;
            transform-origin: bottom;
        }
      `}</style>
    </div>
  );
};

const formatDuration = (s: number) => {
  const m = Math.floor(s / 60);
  const rs = s % 60;
  return `${m.toString().padStart(2, '0')}:${rs.toString().padStart(2, '0')}`;
};

export default App;
