import Markdown from 'markdown-to-jsx/react'

const markdownOptions = {
  disableParsingRawHTML: true,
  overrides: {
    h1: {
      props: {
        className: 'mt-5 mb-2 text-xl font-semibold text-foreground first:mt-0',
      },
    },
    h2: {
      props: {
        className: 'mt-4 mb-2 text-lg font-semibold text-foreground first:mt-0',
      },
    },
    h3: {
      props: {
        className:
          'mt-3 mb-1.5 text-base font-semibold text-foreground first:mt-0',
      },
    },
    h4: {
      props: {
        className: 'mt-3 mb-1 text-sm font-semibold text-foreground first:mt-0',
      },
    },
    p: {
      props: {
        className: 'mb-3 text-sm leading-relaxed text-foreground last:mb-0',
      },
    },
    ul: {
      props: {
        className: 'mb-3 list-disc space-y-1 pl-5 text-sm text-foreground',
      },
    },
    ol: {
      props: {
        className: 'mb-3 list-decimal space-y-1 pl-5 text-sm text-foreground',
      },
    },
    a: {
      props: {
        className:
          'font-medium text-[#2460E5] underline underline-offset-2 hover:text-[#1d4ed8]',
        target: '_blank',
        rel: 'noopener noreferrer',
      },
    },
    strong: {
      props: {
        className: 'font-semibold text-foreground',
      },
    },
  },
}

export function LegalMarkdown({ content }: { content: string }) {
  return <Markdown options={markdownOptions}>{content}</Markdown>
}
