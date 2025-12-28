
import React, { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';

interface TypewriterTextProps {
  content: string;
  onComplete?: () => void;
}

const TypewriterText: React.FC<TypewriterTextProps> = ({ content, onComplete }) => {
  const [displayedContent, setDisplayedContent] = useState('');
  
  useEffect(() => {
    let index = 0;
    const speed = 10; 
    
    if (!content) return;

    const interval = setInterval(() => {
      if (index < content.length) {
        setDisplayedContent(content.substring(0, index + 1));
        index++;
      } else {
        clearInterval(interval);
        if (onComplete) {
          onComplete();
        }
      }
    }, speed);

    return () => clearInterval(interval);
  }, [content, onComplete]);

  return (
    <div className="prose prose-slate prose-sm md:prose-base max-w-none leading-relaxed font-light text-white/90 animate-in fade-in duration-300">
       <ReactMarkdown>{displayedContent}</ReactMarkdown>
    </div>
  );
};

export default TypewriterText;
