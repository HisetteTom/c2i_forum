import { useEffect, useEffectEvent, useState } from "react";

interface DecryptedTextProps {
  text: string;
  speed?: number;
  maxIterations?: number;
  className?: string;
  encryptedClassName?: string;
  onComplete?: () => void;
}

const HUD_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&$*@!<>{}[]";

export default function DecryptedText({
  text,
  speed = 35,
  maxIterations = 10,
  className = "",
  encryptedClassName = "text-primary/60",
  onComplete,
}: DecryptedTextProps) {
  const [displayText, setDisplayText] = useState<Array<{ char: string; isDecrypted: boolean }>>([]);
  const handleComplete = useEffectEvent(() => onComplete?.());

  useEffect(() => {
    let currentIteration = 0;
    const totalChars = text.length;

    // Initialize with randomized characters
    setDisplayText(
      text.split("").map((char) => ({
        char: char === " " ? " " : HUD_CHARS[Math.floor(Math.random() * HUD_CHARS.length)],
        isDecrypted: char === " ",
      })),
    );

    const interval = setInterval(() => {
      currentIteration++;

      setDisplayText(() => {
        const revealedCount = Math.floor((currentIteration / maxIterations) * totalChars);

        return text.split("").map((targetChar, index) => {
          if (targetChar === " ") {
            return { char: " ", isDecrypted: true };
          }
          if (index < revealedCount) {
            return { char: targetChar, isDecrypted: true };
          }
          return {
            char: HUD_CHARS[Math.floor(Math.random() * HUD_CHARS.length)],
            isDecrypted: false,
          };
        });
      });

      if (currentIteration >= maxIterations) {
        clearInterval(interval);
        setDisplayText(text.split("").map((char) => ({ char, isDecrypted: true })));
        handleComplete();
      }
    }, speed);

    return () => clearInterval(interval);
  }, [text, speed, maxIterations]);

  return (
    <span className={`inline-block font-mono ${className}`}>
      {displayText.map((item, idx) => (
        <span key={idx} className={item.isDecrypted ? "" : encryptedClassName}>
          {item.char}
        </span>
      ))}
    </span>
  );
}
