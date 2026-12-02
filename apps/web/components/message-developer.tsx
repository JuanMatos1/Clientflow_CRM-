"use client";
import { useId, useRef } from "react";
import { InquiryForm } from "../app/change-requests/inquiry-form";
import "./message-developer.css";

export function MessageDeveloper({ businessId, businessName, label }: { businessId: string; businessName: string; label?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  return <>
    <button type="button" className={`message-developer-trigger${label ? " message-developer-labeled" : ""}`} title={label ?? "Message developer"} aria-label={label ?? "Message developer"} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-4 3V11.5A7.5 7.5 0 0 1 9.5 4h3a7.5 7.5 0 0 1 7.5 7.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/><path d="M7 10h8M7 14h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
      {label && <span>{label}</span>}
    </button>
    <dialog ref={dialog} aria-labelledby={heading} className="message-developer-dialog" onClick={event => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.current?.close();
    }}>
      <header className="message-developer-heading"><div><h2 id={heading}>Message developer</h2><p>{businessName}</p></div><button type="button" aria-label="Close message" onClick={() => dialog.current?.close()}>×</button></header>
      <InquiryForm businessId={businessId} onSent={() => dialog.current?.close()} />
    </dialog>
  </>;
}
