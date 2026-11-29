// Chat answers are plain text with light Markdown (docs/api.md): short paragraphs, "-" bullet lists and
// **bold**. This splits one into blocks that the chat screen renders as React elements, so nothing the model
// wrote is ever used as HTML. Pure.

export type ChatSpan = { text: string; bold: boolean };
export type ChatBlock = { kind: "paragraph"; spans: ChatSpan[] } | { kind: "list"; items: ChatSpan[][] };

const BULLET = /^\s*[-*•]\s+/;

// A "**" without its partner (an answer still streaming in) stays as typed.
export function chatSpans(text: string): ChatSpan[] {
  return text
    .split(/(\*\*[^*\n]+\*\*)/)
    .filter((part) => part !== "")
    .map((part) =>
      part.length > 4 && part.startsWith("**") && part.endsWith("**") ? { text: part.slice(2, -2), bold: true } : { text: part, bold: false },
    );
}

export function chatBlocks(text: string): ChatBlock[] {
  const blocks: ChatBlock[] = [];
  let paragraph: string[] = [];
  let items: string[] = [];
  const flush = () => {
    if (paragraph.length > 0) blocks.push({ kind: "paragraph", spans: chatSpans(paragraph.join("\n")) });
    if (items.length > 0) blocks.push({ kind: "list", items: items.map(chatSpans) });
    paragraph = [];
    items = [];
  };
  for (const line of text.split("\n")) {
    if (line.trim() === "") {
      flush();
    } else if (BULLET.test(line)) {
      if (paragraph.length > 0) flush();
      items.push(line.replace(BULLET, ""));
    } else {
      if (items.length > 0) flush();
      paragraph.push(line.trim());
    }
  }
  flush();
  return blocks;
}
