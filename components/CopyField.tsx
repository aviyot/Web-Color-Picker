"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { cn } from "@/lib/utils";

export default function CopyField({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return clearTimer;
  }, []);

  useEffect(() => {
    clearTimer();
    setCopied(false);
  }, [value]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Fallback for browsers/contexts where the Clipboard API is unavailable.
      const textarea = document.createElement("textarea");
      textarea.value = value;
      textarea.readOnly = true;
      textarea.setAttribute("aria-hidden", "true");
      textarea.style.position = "fixed";
      textarea.style.top = "0";
      textarea.style.left = "0";
      textarea.style.opacity = "0";
      textarea.style.pointerEvents = "none";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      textarea.remove();
      if (!ok) return;
    }
    clearTimer();
    setCopied(true);
    timerRef.current = setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 1200);
  };

  return (
    <InputGroup className="h-9 bg-background">
      <InputGroupAddon
        align="inline-start"
        className="h-full w-14 justify-center border-r border-input bg-muted/60 px-0 sm:w-16"
      >
        <InputGroupText className="text-[11px] font-semibold tracking-wide text-foreground/80">
          {label}
        </InputGroupText>
      </InputGroupAddon>
      <InputGroupInput
        readOnly
        value={value}
        aria-label={label}
        className="font-mono text-xs tabular-nums sm:text-sm"
      />
      <InputGroupAddon align="inline-end" className="pr-1.5">
        <InputGroupButton
          size="xs"
          variant={copied ? "default" : "outline"}
          onClick={copy}
          className={cn(
            "min-w-[4.5rem] justify-center font-medium",
            copied && "bg-emerald-600 text-white hover:bg-emerald-600/90"
          )}
          aria-label={copied ? `${label} copied` : `Copy ${label}`}
        >
          {copied ? (
            <>
              <Check className="size-3.5" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3.5" />
              <span>Copy</span>
            </>
          )}
        </InputGroupButton>
      </InputGroupAddon>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? `${label} copied to clipboard` : ""}
      </span>
    </InputGroup>
  );
}
