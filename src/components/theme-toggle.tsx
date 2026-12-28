import { Moon, Sun } from "lucide-react";
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";

type Theme = "dark" | "light";
type ThemeContextValue = { theme: Theme; toggleTheme: () => void };
const ThemeContext = createContext<ThemeContextValue | null>(null);

function readSavedTheme(): Theme {
  try {
    const localTheme = window.localStorage.getItem("filaPronta:theme");
    if (localTheme === "light" || localTheme === "dark") return localTheme;
  } catch {
    // Cookie fallback below keeps the choice available when local storage is blocked.
  }
  const cookieTheme = document.cookie.match(/(?:^|;\s*)filaProntaTheme=(light|dark)(?:;|$)/)?.[1];
  return cookieTheme === "light" ? "light" : "dark";
}

function saveTheme(theme: Theme) {
  try {
    window.localStorage.setItem("filaPronta:theme", theme);
  } catch {
    // The same preference is also stored in a first-party cookie.
  }
  document.cookie = `filaProntaTheme=${theme}; Max-Age=31536000; Path=/; SameSite=Lax`;
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    const savedTheme = readSavedTheme();
    document.documentElement.dataset["theme"] = savedTheme;
    setTheme(savedTheme);
  }, []);

  const toggleTheme = () => {
    const nextTheme: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset["theme"] = nextTheme;
    saveTheme(nextTheme);
    setTheme(nextTheme);
  };

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function ThemeToggle({
  className = "",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const context = useContext(ThemeContext);
  if (!context) return null;
  const { theme, toggleTheme } = context;
  const nextTheme: Theme = theme === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      className={`fp-theme-toggle ${className}`.trim()}
      onClick={toggleTheme}
      aria-label={`Ativar tema ${nextTheme === "light" ? "claro" : "escuro"}`}
      aria-pressed={theme === "light"}
      title={`Ativar tema ${nextTheme === "light" ? "claro" : "escuro"}`}
    >
      {theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
      <span className={compact ? "sr-only" : undefined}>
        {theme === "dark" ? "Tema claro" : "Tema escuro"}
      </span>
    </button>
  );
}
