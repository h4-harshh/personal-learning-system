import { Ionicons } from '@expo/vector-icons';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { useMobileTheme } from '../../../theme/colors';
import { parseInlineMarkdown, parseMarkdownBlocks } from '../../../utils/markdown';

function InlineText({ text }: { text: string }) {
  const { palette } = useMobileTheme();
  const segments = parseInlineMarkdown(text);

  return (
    <Text style={[styles.paragraph, { color: palette.text }]}>
      {segments.map((seg, idx) => {
        if (seg.type === 'bold') {
          return (
            <Text key={idx} style={styles.bold}>
              {seg.text}
            </Text>
          );
        }
        if (seg.type === 'italic') {
          return (
            <Text key={idx} style={styles.italic}>
              {seg.text}
            </Text>
          );
        }
        if (seg.type === 'code') {
          return (
            <Text
              key={idx}
              style={[
                styles.inlineCode,
                { backgroundColor: palette.surfaceMuted, color: palette.primary },
              ]}
            >
              {seg.text}
            </Text>
          );
        }
        if (seg.type === 'link') {
          return (
            <Text
              key={idx}
              onPress={() => void Linking.openURL(seg.url)}
              style={[styles.link, { color: palette.primary }]}
            >
              {seg.label}
            </Text>
          );
        }
        return <Text key={idx}>{seg.text}</Text>;
      })}
    </Text>
  );
}

export function MarkdownPreview({ content }: { content: string }) {
  const { palette } = useMobileTheme();
  const blocks = parseMarkdownBlocks(content);

  if (blocks.length === 0) {
    return (
      <Text style={{ color: palette.textMuted, fontSize: 14 }}>
        Nothing to preview yet. Switch to Edit to write Markdown.
      </Text>
    );
  }

  return (
    <View style={styles.container}>
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          const size = block.level === 1 ? 22 : block.level === 2 ? 18 : 16;
          return (
            <Text
              key={idx}
              style={[styles.heading, { fontSize: size, color: palette.text }]}
            >
              {block.text}
            </Text>
          );
        }
        if (block.type === 'bullet') {
          return (
            <View key={idx} style={styles.listRow}>
              <Text style={[styles.bullet, { color: palette.primary }]}>•</Text>
              <View style={styles.listBody}>
                <InlineText text={block.text} />
              </View>
            </View>
          );
        }
        if (block.type === 'numbered') {
          return (
            <View key={idx} style={styles.listRow}>
              <Text style={[styles.bullet, { color: palette.primary }]}>{block.index}.</Text>
              <View style={styles.listBody}>
                <InlineText text={block.text} />
              </View>
            </View>
          );
        }
        if (block.type === 'checklist') {
          return (
            <View key={idx} style={styles.listRow}>
              <Ionicons
                name={block.checked ? 'checkbox' : 'square-outline'}
                size={16}
                color={block.checked ? '#10b981' : palette.textMuted}
                style={styles.checkIcon}
              />
              <View style={styles.listBody}>
                <InlineText text={block.text} />
              </View>
            </View>
          );
        }
        if (block.type === 'code') {
          return (
            <View
              key={idx}
              style={[
                styles.codeBlock,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              {block.language ? (
                <Text style={[styles.codeLang, { color: palette.textMuted }]}>
                  {block.language}
                </Text>
              ) : null}
              <Text style={[styles.codeText, { color: palette.text }]}>{block.code}</Text>
            </View>
          );
        }
        return <InlineText key={idx} text={block.text} />;
      })}
    </View>
  );
}

const monoFont = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

const styles = StyleSheet.create({
  container: { gap: 10 },
  heading: { fontWeight: '700', marginTop: 4 },
  paragraph: { fontSize: 15, lineHeight: 22 },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  inlineCode: { fontFamily: monoFont, fontSize: 13 },
  link: { textDecorationLine: 'underline' },
  listRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingLeft: 4 },
  bullet: { fontSize: 15, fontWeight: '700', lineHeight: 22 },
  checkIcon: { marginTop: 3 },
  listBody: { flex: 1 },
  codeBlock: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  codeLang: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase' },
  codeText: { fontFamily: monoFont, fontSize: 13, lineHeight: 19 },
});
