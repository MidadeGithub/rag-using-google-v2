import React from 'react';
import { motion } from 'motion/react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
    isLoading?: boolean;
}

const Button: React.FC<ButtonProps> = ({ 
    children, 
    variant = 'primary', 
    isLoading, 
    className = '', 
    ...props 
}) => {
    const variants = {
        primary: 'bg-google-blue text-white hover:bg-blue-600 google-shadow',
        secondary: 'bg-google-green text-white hover:bg-green-600 google-shadow',
        outline: 'border-2 border-slate-200 text-slate-600 hover:bg-slate-50',
        danger: 'bg-google-red text-white hover:bg-red-600 google-shadow',
        ghost: 'text-slate-500 hover:bg-slate-100'
    };

    // Destructure to avoid passing non-DOM props to motion.button if necessary, 
    // or cast to any for the spread if the collision is purely at the type level.
    const buttonProps = props as any;

    return (
        <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className={`px-4 py-2 rounded-full font-medium transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${className}`}
            disabled={isLoading || props.disabled}
            {...buttonProps}
        >
            {isLoading && (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            )}
            {children}
        </motion.button>
    );
};

export default Button;
