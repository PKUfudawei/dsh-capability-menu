import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactElement } from 'react'
import type { CapabilityKey } from './capability-ui.ts'

/** Reuse dsh's safe Markdown renderer in tool descriptions and skill files. */
export function MarkdownPreview(props: {
  text: string
  t(key: CapabilityKey, params?: Record<string, unknown>): string
}): ReactElement {
  const { text, t } = props
  return (
    <MarkdownText
      text={text}
      labels={{
        code: {
          copyLabel: t('markdownCopy'),
          copiedLabel: t('markdownCopied'),
          toolbarLabels: {
            codeLabel: t('markdownCode'),
            wrapLabel: t('markdownWrap'),
            unwrapLabel: t('markdownUnwrap'),
          },
        },
        footnotes: t('markdownFootnotes'),
      }}
    />
  )
}

interface FrontmatterProperty {
  readonly name: string
  readonly value: string
}

/** Parse the simple property lines shown by GitHub above a Markdown document. */
function parseFrontmatterProperties(source: string): FrontmatterProperty[] {
  const properties: Array<{ name: string; value: string }> = []
  for (const line of source.split(/\r?\n/)) {
    const field = /^([A-Za-z0-9_.-]+):(?:[ \t]*(.*))?$/.exec(line)
    if (field !== null) {
      properties.push({ name: field[1]!, value: field[2] ?? '' })
      continue
    }
    const continuation = /^\s+(.+)$/.exec(line)
    if (continuation !== null && properties.length > 0) {
      const last = properties[properties.length - 1]!
      last.value = last.value.length === 0 ? continuation[1]! : `${last.value}\n${continuation[1]}`
    }
  }
  return properties.map(property => ({ ...property, value: property.value.trimEnd() }))
}

/** Split YAML properties from the Markdown body. */
function splitMarkdownFrontmatter(text: string): { frontmatter?: FrontmatterProperty[]; body: string } {
  const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  if (match === null) return { body: text }
  return {
    frontmatter: parseFrontmatterProperties(match[1] ?? ''),
    body: text.slice(match[0].length),
  }
}

export function MarkdownFilePreview(props: {
  text: string
  t(key: CapabilityKey, params?: Record<string, unknown>): string
}): ReactElement {
  const { frontmatter, body } = splitMarkdownFrontmatter(props.text)
  return (
    <>
      {frontmatter !== undefined && frontmatter.length > 0 && (
        <table className="mc-frontmatter">
          <tbody>
            {frontmatter.map(property => (
              <tr key={property.name}>
                <th scope="row">{property.name}</th>
                <td>{property.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <MarkdownPreview text={body} t={props.t} />
    </>
  )
}
