import { Text, type TextProps } from '@react-pdf/renderer';
import { splitScriptRuns } from '../data.js';
import { FONT_DEVANAGARI, FONT_LATIN } from '../fonts.js';

interface BiTextProps {
  children: string;
  style?: TextProps['style'];
}

/**
 * Renders text that may contain mixed Latin/Devanagari scripts, automatically
 * selecting NotoSansDevanagari for Hindi runs and NunitoSans for Latin/digits/₹.
 */
export function BiText({ children, style }: BiTextProps) {
  const runs = splitScriptRuns(children);

  if (runs.length === 0) {
    return <Text style={style} />;
  }

  return (
    <Text style={style}>
      {runs.map((run, idx) => (
        <Text
          key={idx}
          style={{ fontFamily: run.script === 'devanagari' ? FONT_DEVANAGARI : FONT_LATIN }}
        >
          {run.text}
        </Text>
      ))}
    </Text>
  );
}
