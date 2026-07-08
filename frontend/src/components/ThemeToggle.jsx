import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react'; // Assuming you are using lucide-react for icons

const ThemeToggle = () => {
  const [isDark, setIsDark] = useState(false);

  // Human Comment: On mount, check if the user previously chose a theme, 
  // or default to their operating system's preference.
  useEffect(() => {
    const isDarkMode = 
      localStorage.getItem('theme') === 'dark' || 
      (!('theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches);
    
    setIsDark(isDarkMode);
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    }
  }, []);

  const toggleTheme = () => {
    setIsDark(!isDark);
    if (!isDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  };

  return (
    <button
      onClick={toggleTheme}
      className="p-2 rounded-xl bg-surface border border-outline text-muted hover:text-foreground transition-all duration-300"
      aria-label="Toggle Dark Mode"
    >
      {/* Human Comment: Simple, smooth conditional rendering for the icon */}
      {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
    </button>
  );
};

export default ThemeToggle;