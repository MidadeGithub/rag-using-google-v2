import React from 'react';

interface SpinnerProps {
    className?: string;
}

const Spinner: React.FC<SpinnerProps> = ({ className }) => {
    return (
        <div className={`flex gap-1.5 justify-center items-center ${className || ''}`}>
            <div className="w-3 h-3 rounded-full bg-google-blue animate-bounce [animation-delay:-0.3s]" />
            <div className="w-3 h-3 rounded-full bg-google-red animate-bounce [animation-delay:-0.15s]" />
            <div className="w-3 h-3 rounded-full bg-google-yellow animate-bounce" />
            <div className="w-3 h-3 rounded-full bg-google-green animate-bounce [animation-delay:0.15s]" />
        </div>
    );
};

export default Spinner;
