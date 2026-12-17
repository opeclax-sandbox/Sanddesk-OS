import { ArrowRight, Pencil, Repeat2 } from "lucide-react";
import type { ReactNode } from "react";
import { parseGenUISpec, type GenUIElement, type GenUISpec } from "@shared/genuiSpec";

type Props = { content: string; onSubmitQuery: (query: string) => void };

const gaps: Record<string, string> = { xs: "gap-1", sm: "gap-2", md: "gap-3", lg: "gap-4" };
const variants: Record<string, string> = {
  default: "bg-white text-black border-white",
  secondary: "bg-[#242424] text-white border-[#444]",
  outline: "bg-transparent text-white border-[#555]",
  ghost: "bg-transparent text-[#bbb] border-transparent",
  link: "bg-transparent text-[#bbb] border-transparent underline underline-offset-4",
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function safeWebUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch { return null; }
}
function icon(name: unknown) {
  if (name === "related") return <Repeat2 size={14} aria-hidden="true" />;
  if (name === "edit") return <Pencil size={14} aria-hidden="true" />;
  if (name === "arrow-right") return <ArrowRight size={14} aria-hidden="true" />;
  return null;
}

function renderElement(
  spec: GenUISpec,
  id: string,
  onSubmitQuery: (query: string) => void,
  ancestors: Set<string> = new Set(),
  depth = 0,
): ReactNode {
  if (depth > 12 || ancestors.has(id)) return null;
  const element: GenUIElement | undefined = spec.elements[id];
  if (!element) return null;
  const nextAncestors = new Set(ancestors);
  nextAncestors.add(id);
  const props = record(element.props);
  const children = (element.children ?? []).map((child) => renderElement(spec, child, onSubmitQuery, nextAncestors, depth + 1));
  const childNodes = children.map((child, index) => <span className="contents" key={element.children?.[index] ?? index}>{child}</span>);

  switch (element.type) {
    case "Heading":
      return <div className="flex items-center gap-2 text-base font-semibold text-white">{icon(props.icon)}<span>{typeof props.title === "string" ? props.title.slice(0, 180) : "Section"}</span></div>;
    case "Stack": {
      const direction = props.direction === "horizontal" ? "flex-row flex-wrap" : "flex-col";
      const gap = typeof props.gap === "string" && gaps[props.gap] ? gaps[props.gap] : gaps.md;
      return <div className={"flex " + direction + " " + gap}>{childNodes}</div>;
    }
    case "Grid": {
      const columns = Number(props.columns);
      const columnClass = ({ 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" } as Record<number, string>)[columns] ?? "grid-cols-1";
      const gap = typeof props.gap === "string" && gaps[props.gap] ? gaps[props.gap] : gaps.sm;
      const responsive = props.responsive === true && columns > 1;
      return <div className={"grid " + (responsive ? "grid-cols-1 sm:" + columnClass : columnClass) + " " + gap}>{childNodes}</div>;
    }
    case "Card": {
      const href = safeWebUrl(props.href);
      return href
        ? <a href={href} target="_blank" rel="noopener noreferrer" className="flex min-w-0 flex-col gap-2 border border-[#343434] p-3 text-inherit hover:border-[#666]">{childNodes}<span className="truncate text-[11px] text-[#888]">{new URL(href).hostname}</span></a>
        : <div className="flex min-w-0 flex-col gap-2 border border-[#343434] p-3">{childNodes}</div>;
    }
    case "Button": {
      const text = typeof props.text === "string" ? props.text.slice(0, 240) : "Continue";
      const variant = typeof props.variant === "string" && variants[props.variant] ? variants[props.variant] : variants.outline;
      const press = record(element.on).press;
      const action = record(press);
      const params = record(action.params);
      const query = typeof params.query === "string" ? params.query.slice(0, 1000) : "";
      const enabled = action.action === "submitQuery" && !!query;
      return <button type="button" disabled={!enabled} onClick={() => enabled && onSubmitQuery(query)} className={"inline-flex w-fit items-center gap-2 border px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-50 " + variant}>{icon(props.icon)}{text}</button>;
    }
    case "Text": {
      const text = typeof props.text === "string" ? props.text.slice(0, 1200) : "";
      const muted = props.tone === "muted";
      const weight = props.weight === "semibold" ? "font-semibold" : "font-normal";
      return <span className={"text-sm leading-relaxed " + weight + " " + (muted ? "text-[#888]" : "text-[#ddd]")}>{text}</span>;
    }
    case "Badge":
      return <span className="inline-flex w-fit border border-[#444] px-2 py-1 text-[10px] uppercase tracking-wide text-[#bbb]">{typeof props.text === "string" ? props.text.slice(0, 120) : ""}</span>;
    case "Image": {
      const src = safeWebUrl(props.src);
      if (!src) return null;
      const ratio = props.aspectRatio === "1:1" ? "aspect-square" : props.aspectRatio === "16:9" ? "aspect-video" : "aspect-[4/3]";
      const title = typeof props.title === "string" ? props.title.slice(0, 240) : "";
      const description = typeof props.description === "string" ? props.description.slice(0, 400) : "";
      return <figure className="min-w-0"><img src={src} alt={title || description || "Preview"} loading="lazy" referrerPolicy="no-referrer" className={"w-full border border-[#333] object-cover " + ratio} />{(title || description) && <figcaption className="mt-1 text-xs text-[#888]">{title || description}</figcaption>}</figure>;
    }
    default:
      return null;
  }
}

function renderMessage(content: string, onSubmitQuery: (query: string) => void) {
  const matcher = /\`\`\`spec\s*\r?\n([\s\S]*?)\r?\n\`\`\`/g;
  const parts: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = matcher.exec(content)) !== null) {
    if (match.index > cursor) parts.push(<pre key={"text-" + index} className="whitespace-pre-wrap break-words">{content.slice(cursor, match.index).trim()}</pre>);
    const spec = parseGenUISpec(match[1]);
    parts.push(spec
      ? <GenUISpecView key={"spec-" + index} spec={spec} onSubmitQuery={onSubmitQuery} />
      : <pre key={"invalid-" + index} className="whitespace-pre-wrap break-words text-[#888]">Interactive preview omitted because its specification is invalid.</pre>);
    cursor = matcher.lastIndex;
    index += 1;
  }
  if (cursor < content.length) parts.push(<pre key={"tail"} className="whitespace-pre-wrap break-words">{content.slice(cursor).trim()}</pre>);
  return parts.length ? parts : <pre className="whitespace-pre-wrap break-words">{content}</pre>;
}

function GenUISpecView({ spec, onSubmitQuery }: { spec: GenUISpec; onSubmitQuery: (query: string) => void }) {
  return <div className="my-3 flex min-w-0 flex-col gap-3 border border-[#353535] bg-[#101010] p-3">{renderElement(spec, spec.root, onSubmitQuery)}</div>;
}

export default function GenUIMessage({ content, onSubmitQuery }: Props) {
  return <div className="min-w-0 space-y-2">{renderMessage(content, onSubmitQuery)}</div>;
}
