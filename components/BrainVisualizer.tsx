
import React, { useRef, useEffect, useState } from 'react';
import { SystemState, IdleSubState } from '../types';
import { Activity, Zap, Database, Sparkles, Loader2 } from 'lucide-react';
import Lottie, { LottieRefCurrentProps } from 'lottie-react';

interface BrainVisualizerProps {
  state: SystemState;
  phase: 'idle' | 'receiving' | 'thinking' | 'responding';
}

const useLottieData = (url: string) => {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    fetch(url)
      .then(res => res.json())
      .then(setData)
      .catch(err => console.error("Failed to load Lottie:", err));
  }, [url]);
  return data;
};

const BrainVisualizer: React.FC<BrainVisualizerProps> = ({ phase }) => {
  const lottieRef = useRef<LottieRefCurrentProps>(null);
  const animationData = useLottieData('./assets/brain_lottie.json');
  const [idleSubState, setIdleSubState] = useState<IdleSubState>('SLEEPING');

  useEffect(() => {
    if (phase === 'idle') {
      const states: IdleSubState[] = ['CONSOLIDATING', 'PRUNING', 'DREAMING', 'SLEEPING'];
      const interval = setInterval(() => {
        setIdleSubState(states[Math.floor(Math.random() * states.length)]);
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [phase]);

  useEffect(() => {
    if (!lottieRef.current) return;
    const segments: Record<string, [number, number]> = {
      idle: [0, 60],
      receiving: [61, 120],
      thinking: [121, 240],
      responding: [241, 359],
    };
    lottieRef.current.playSegments(segments[phase] || segments.idle, true);
  }, [phase]);

  const getStatusConfig = () => {
    switch(phase) {
      case 'receiving': return { text: 'جارٍ استقبال النبضات...', color: 'text-sov-glow', icon: <Activity size={14} className="animate-pulse" /> };
      case 'thinking': return { text: 'جارٍ التحليل السيادي...', color: 'text-sov-accent', icon: <Loader2 size={14} className="animate-spin" /> };
      case 'responding': return { text: 'جارٍ توليد الاستجابة...', color: 'text-white', icon: <Sparkles size={14} className="animate-bounce" /> };
      default: 
        switch(idleSubState) {
          case 'CONSOLIDATING': return { text: 'دمج الذاكرة المعرفية', color: 'text-blue-400', icon: <Database size={12} /> };
          case 'PRUNING': return { text: 'تحسين المسارات العصبية', color: 'text-emerald-400', icon: <Zap size={12} /> };
          case 'DREAMING': return { text: 'محاكاة الأحلام الاصطناعية', color: 'text-sov-glow', icon: <Sparkles size={12} /> };
          default: return { text: 'وضع السكون النشط', color: 'text-gray-500', icon: <Activity size={12} /> };
        }
    }
  };

  const status = getStatusConfig();

  return (
    <div className="flex flex-col items-center justify-center py-8 md:py-12 px-6 w-full bg-white/[0.01] rounded-[2.5rem] border border-white/5 relative overflow-hidden group">
      <div className={`absolute inset-0 transition-all duration-1000 blur-[80px] opacity-20 ${
        phase === 'thinking' ? 'bg-sov-accent' : 
        phase === 'receiving' ? 'bg-sov-glow' : 
        phase === 'responding' ? 'bg-white' : 'bg-transparent'
      }`}></div>
      
      <div className="relative w-32 h-32 md:w-44 md:h-44 z-10 transition-transform duration-700">
        {animationData ? (
          <Lottie 
            lottieRef={lottieRef} 
            animationData={animationData} 
            loop={true} 
            style={{ width: '100%', height: '100%' }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Loader2 className="w-8 h-8 text-sov-accent animate-spin opacity-20" />
          </div>
        )}
      </div>

      <div className="mt-8 text-center z-10 space-y-3">
        <div className="flex items-center justify-center gap-2">
          <div className={`p-1.5 rounded-full bg-white/5 transition-colors duration-500 ${status.color.replace('text-', 'bg-').replace('400', '400/10')}`}>
            {status.icon}
          </div>
          <h4 className="text-[9px] font-black tracking-[0.2em] uppercase text-gray-500 opacity-60">مراقب النشاط العصبي</h4>
        </div>
        
        <div className="h-5 flex items-center justify-center">
          <span className={`text-[11px] font-bold tracking-[0.05em] transition-all transform ${status.color}`}>
            {status.text}
          </span>
        </div>
      </div>
    </div>
  );
};

export default BrainVisualizer;
