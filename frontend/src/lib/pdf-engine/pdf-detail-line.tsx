/**
 * The small print under an entry's title: issuer and description of a certificate, awarder and
 * link of an award. In a wide column the two share one line, in a side column the second goes below.
 */

import React from 'react';
import { Text, View } from '@formepdf/react';
import { splitBreakableChunks, splitLongWords } from './contact-items';
import type { PdfFontCategory } from './forme-client';
import { pdfFieldKeys, tagPdfField } from './page-map';

interface DetailPart {
  field: string;
  value: string | undefined;
}

export interface DetailLineInput {
  sectionKey: string;
  itemId: string;
  first: DetailPart;
  second: DetailPart;
  /** True in a side column, which is too narrow for two texts next to each other. */
  isNarrow: boolean;
  fontSize: number;
  ink: string;
  bgColor: string;
  fontCategory: PdfFontCategory;
}

/** Tagged like every other field, so a press on either text opens its editor. */
export function buildDetailLine(input: DetailLineInput): React.ReactElement | null {
  const { sectionKey, itemId, first, second, isNarrow, fontSize, ink, bgColor, fontCategory } = input;
  if (!first.value && !second.value) return null;

  const textStyle = { fontSize, fontStyle: 'italic' as const, color: ink };
  const tag = (field: string, element: React.ReactElement, textAlign?: 'right') =>
    tagPdfField(
      pdfFieldKeys.itemField(sectionKey, itemId, field),
      { fontCategory, fontSizePt: fontSize, fontStyle: 'italic', color: ink, bgColor, ...(textAlign ? { textAlign } : {}), editorKind: 'inline' },
      element
    );

  // The engine widens a column to its longest word, which would push the main column off the paper.
  const breakable = (value: string) => {
    const lines = splitLongWords(value);
    if (!lines.some((line) => line.isLongWord)) return <Text style={textStyle}>{value}</Text>;
    return (
      <View>
        {lines.map((line, lineIndex) => (
          <View key={lineIndex} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {(line.isLongWord ? splitBreakableChunks(line.text) : [line.text]).map((piece, index) => (
              <Text key={index} style={textStyle}>
                {piece}
              </Text>
            ))}
          </View>
        ))}
      </View>
    );
  };

  if (isNarrow && first.value && second.value) {
    return (
      <View style={{ marginTop: 1 }}>
        {tag(first.field, breakable(first.value))}
        {tag(second.field, breakable(second.value))}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}>
      {tag(first.field, <Text style={textStyle}>{first.value}</Text>)}
      {second.value ? tag(second.field, isNarrow ? breakable(second.value) : <Text style={textStyle}>{second.value}</Text>, 'right') : null}
    </View>
  );
}
