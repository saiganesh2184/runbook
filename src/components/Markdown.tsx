import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';

// Kept in its own module so the markdown + highlight.js bundle only loads with the notes page.
export default function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-rb text-[14px]">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
