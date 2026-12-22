"use client";

import { isValidElement, memo, useRef, type ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { CopyButton } from "./ui";

function CodeBlock({ children }: { children?: ReactNode }) {
  const ref = useRef<HTMLPreElement>(null);
  const className = isValidElement<{ className?: string }>(children) ? children.props.className ?? "" : "";
  const language = /language-([\w+#-]+)/.exec(className)?.[1] ?? "teks";
  return (
    <div className="ai-code">
      <div className="ai-code-bar">
        <span>{language}</span>
        <CopyButton label="Salin Kode" getText={() => ref.current?.textContent ?? ""} className="hover:bg-white/10" />
      </div>
      <pre ref={ref} tabIndex={0} className="ai-scroll">
        {children}
      </pre>
    </div>
  );
}

const components: Components = {
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  table: ({ children }) => (
    <div className="ai-table ai-scroll" tabIndex={0} role="region" aria-label="Tabel">
      <table>{children}</table>
    </div>
  ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
  // Gambar jarak jauh dari jawaban model bisa membocorkan data lewat URL, jadi tampil sebagai teks saja.
  img: ({ alt }) => <span>[Gambar: {alt || "tanpa keterangan"}]</span>,
};

export const AiMarkdown = memo(function AiMarkdown({ text }: { text: string }) {
  return (
    <div className="ai-md">
      <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={components}>
        {text}
      </Markdown>
    </div>
  );
});
