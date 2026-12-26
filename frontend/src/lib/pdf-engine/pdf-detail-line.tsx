/**
 * The small print under an entry's title: issuer and description of a certificate, awarder and
 * link of an award. In a wide column the two share one line, in a side column the second goes below.
 */

import React from 'react';
import { Text, View } from '@formepdf/react';
import { hasWideText, lineRoom } from './contact-layout';
import type { PdfFontCategory } from './forme-client';
import { breakableText, linkTo } from './pdf-address';
import { pdfFieldKeys, tagPdfField } from './page-map';

interface DetailPart {
  field: string;
  value: string | undefined;
  href?: string;
}

export interface DetailLineInput {
  sectionKey: string;
  itemId: string;
  first: DetailPart;
  second: DetailPart;
  /** Room in the column. */
  widthPt: number;
  /** True in a side column, which is too narrow for two texts next to each other. */
  isNarrow: boolean;
  fontSize: number;
  ink: string;
  bgColor: string;
  fontCategory: PdfFontCategory;
}

/** Tagged like every other field, so a press on either text opens its editor. */
export function buildDetailLine(input: DetailLineInput): React.ReactElement | null {
  const { sectionKey, itemId, first, second, widthPt, isNarrow, fontSize, ink, bgColor, fontCategory } = input;
  if (!first.value && !second.value) return null;

  const textStyle = { fontSize, fontStyle: 'italic' as const, color: ink };
  const tag = (field: string, element: React.ReactElement, textAlign?: 'right') =>
    tagPdfField(
      pdfFieldKeys.itemField(sectionKey, itemId, field),
      { fontCategory, fontSizePt: fontSize, fontStyle: 'italic', color: ink, bgColor, ...(textAlign ? { textAlign } : {}), editorKind: 'inline' },
      element
    );

  const room = lineRoom(widthPt, fontSize, fontCategory);
  // Two long texts in Chinese, Japanese or Korean do not shrink in a row, but run off the paper.
  const both = `${first.value ?? ''}  ${second.value ?? ''}`;
  if (!isNarrow && !(hasWideText(both) && room.widthOf(both) > room.maxWidthPt)) {
    return (
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 1 }}>
        {tag(first.field, <Text style={textStyle}>{first.value}</Text>)}
        {second.value ? tag(second.field, <Text style={textStyle} {...linkTo(second.href)}>{second.value}</Text>, 'right') : null}
      </View>
    );
  }

  const breakable = (value: string, href?: string) => breakableText(value, room, textStyle, href);
  if (!second.value) return <View style={{ marginTop: 1 }}>{tag(first.field, breakable(first.value ?? ''))}</View>;
  if (!first.value) {
    // The empty first text takes no room, but keeps its tag.
    return (
      <View style={{ flexDirection: 'row', marginTop: 1 }}>
        {tag(first.field, <Text style={textStyle}>{first.value}</Text>)}
        {tag(second.field, <View style={{ flex: 1 }}>{breakable(second.value, second.href)}</View>)}
      </View>
    );
  }
  return (
    <View style={{ marginTop: 1 }}>
      {tag(first.field, breakable(first.value))}
      {tag(second.field, breakable(second.value, second.href))}
    </View>
  );
}
