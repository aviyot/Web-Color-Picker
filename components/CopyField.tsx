"use client";

import { useEffect, useRef, useState } from "react";
import { Button, InputGroup, Form } from "react-bootstrap";

export default function CopyField({ label, value }: { label: string; value: string }) {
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
    <InputGroup size="sm">
      <InputGroup.Text className="format-label">{label}</InputGroup.Text>
      <Form.Control readOnly value={value} className="font-monospace" aria-label={label} />
      <Button
        variant={copied ? "success" : "outline-secondary"}
        onClick={copy}
        className="copy-btn"
        aria-label={copied ? `${label} copied` : `Copy ${label}`}
      >
        {copied ? "Copied" : "Copy"}
      </Button>
      <span className="visually-hidden" role="status" aria-live="polite">
        {copied ? `${label} copied to clipboard` : ""}
      </span>
    </InputGroup>
  );
}
