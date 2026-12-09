import React, { useEffect, useState } from 'react';
import { Calendar } from 'lucide-react';

interface EventImageProps {
  src: string;
  alt: string;
  className?: string;
  aspectClass?: string;
}

export function EventImage({ src, alt, className = '', aspectClass = 'aspect-video' }: EventImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`${aspectClass} w-full bg-gradient-to-br from-indigo-600 via-violet-600 to-teal-500 flex flex-col items-center justify-center p-4 text-white ${className}`}
      >
        <Calendar className="w-8 h-8 opacity-85 mb-2" />
        <span className="text-xs font-semibold text-center line-clamp-2 opacity-90">{alt}</span>
      </div>
    );
  }

  return (
    <div className={`${aspectClass} w-full overflow-hidden bg-slate-200 dark:bg-slate-800 ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300"
      />
    </div>
  );
}
